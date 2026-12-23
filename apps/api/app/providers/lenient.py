"""Read the JSON models really send: right in substance, slightly off in form.

Asking the model again costs the candidate time and often returns the same slip, so harmless ones
are put right here: a capitalized enum value, a score of "85/100", one string for a list.
"""

import itertools
import json
import re
import types
import typing
from typing import Any, Literal, TypeVar

from annotated_types import Ge, Le, MaxLen, MinLen
from pydantic import BaseModel, StringConstraints

TModel = TypeVar("TModel", bound=BaseModel)

_MISSING = object()
MAX_JSON_STARTS = 50
_SYNONYMS = {
    "c++": "cpp",
    "golang": "go",
    "js": "javascript",
    "ts": "typescript",
    "python3": "python",
    "beginner": "foundational",
    "easy": "foundational",
    "medium": "intermediate",
    "hard": "advanced",
    "expert": "staff",
    "moderate": "partial",
}


def read_json(raw_text: str) -> Any:
    """Return the first JSON object in a reply, whatever surrounds it."""
    # Some locally served reasoning models put their thinking in front of the answer.
    text = re.sub(r"<think>.*?</think>", "", raw_text, flags=re.DOTALL)
    # Allows raw line breaks inside strings.
    decoder = json.JSONDecoder(strict=False)
    for match in itertools.islice(re.finditer(r"\{", text), MAX_JSON_STARTS):
        rest = text[match.start() :]
        tidy = re.sub(r",(\s*[}\]])", r"\1", rest)
        for candidate in (rest, tidy, _close(tidy)):
            try:
                value, _ = decoder.raw_decode(candidate)
            except (json.JSONDecodeError, RecursionError):
                continue
            if value:
                # Half an emoji, left where the model cut a text, cannot be stored or sent on.
                clean = json.dumps(value, ensure_ascii=False).encode("utf-8", errors="ignore")
                return json.loads(clean)
    raise ValueError("The reply holds no valid JSON object.")


def _close(text: str) -> str:
    """Add the closing brackets a model forgot at the end of a long reply."""
    text = text[: max(text.rfind("}"), text.rfind("]")) + 1]
    closers = []
    for token in re.findall(r'"(?:\\.|[^"\\])*"|[{}\[\]]', text, flags=re.DOTALL):
        if token in "{[":
            closers.append("}" if token == "{" else "]")
        elif token in "}]" and closers:
            closers.pop()
    return text + "".join(reversed(closers))


def fit(schema: type[TModel], data: Any, *, fill_missing: bool = False) -> TModel:
    """Validate `data`, correcting its form first. `fill_missing` leaves absent texts empty."""
    if isinstance(data, dict) and not schema.model_fields.keys() & data.keys():
        inner = [value for value in data.values() if isinstance(value, dict)]
        if len(inner) == 1:
            data = inner[0]
    if fill_missing:
        # Too little left means the reply was cut off or is about something else.
        required = {n for n, f in schema.model_fields.items() if f.is_required()}
        fill_missing = isinstance(data, dict) and 2 * len(required & data.keys()) >= len(required)
    return schema.model_validate(_fit_model(schema, data, fill_missing))


def _fit_model(model: type[BaseModel], data: Any, fill_missing: bool) -> Any:
    if isinstance(data, str):
        # "Python" where {"text": "Python"} belongs.
        first = next((n for n, f in model.model_fields.items() if f.is_required()), None)
        data = {first: data} if first else data
    if not isinstance(data, dict):
        return data
    fitted = {}
    for name, field in model.model_fields.items():
        value = data.get(name)
        if value is not None:
            value = _fit_value(field.annotation, field.metadata, value, fill_missing)
        if value is not None and value is not _MISSING:
            fitted[name] = value
        elif fill_missing and field.is_required():
            empty = {str: "", list: []}.get(typing.get_origin(field.annotation) or field.annotation)
            if empty is not None:
                fitted[name] = empty
    return fitted


def _fit_value(kind: Any, rules: list[Any], value: Any, fill_missing: bool) -> Any:
    """Return `value` as the annotated type, or `_MISSING` if nothing sensible can be made of it."""
    origin = typing.get_origin(kind)
    arguments = typing.get_args(kind)
    if origin is typing.Annotated:
        return _fit_value(arguments[0], [*rules, *arguments[1:]], value, fill_missing)
    if origin in (typing.Union, types.UnionType):
        inner = next(a for a in arguments if a is not type(None))
        return _fit_value(inner, rules, value, fill_missing)
    if origin is Literal:
        return _fit_choice(arguments, value)
    if origin is list:
        return _fit_list(arguments[0], rules, value, fill_missing)
    if origin is dict:
        if not isinstance(value, dict):
            return _MISSING
        return {str(k): _as_text(v) for k, v in value.items() if v is not None}
    if kind is bool:
        return value.strip().lower() in ("true", "yes") if isinstance(value, str) else value
    if kind in (int, float):
        return _fit_number(kind, rules, value)
    if kind is str:
        return _fit_text(rules, value)
    if isinstance(kind, type) and issubclass(kind, BaseModel):
        return _fit_model(kind, value, fill_missing)
    return value


def _fit_choice(choices: tuple[Any, ...], value: Any) -> Any:
    if value in choices:
        return value
    if all(isinstance(choice, int) for choice in choices):
        return _fit_number(int, [Ge(min(choices)), Le(max(choices))], value)
    if not isinstance(value, str):
        return _MISSING
    word = value.strip().lower()
    word = _SYNONYMS.get(word, word)
    plain = re.sub(r"[^a-z0-9]+", "", word)
    known = {re.sub(r"[^a-z0-9]+", "", choice.lower()): choice for choice in choices}
    if plain in known:
        return known[plain]
    # "Skills" for "Technical Skills", or "Work Experience" for "Experience".
    close = [c for name, c in known.items() if len(plain) > 3 and (plain in name or name in plain)]
    return close[0] if len(close) == 1 else known.get("other", _MISSING)


def _fit_list(item_kind: Any, rules: list[Any], value: Any, fill_missing: bool) -> list[Any]:
    if isinstance(value, str):
        lines = [re.sub(r"^\s*(?:[-*•]|\d+[.)])\s+", "", line) for line in value.splitlines()]
        value = [line for line in lines if line.strip()]
    elif not isinstance(value, list):
        value = [value]
    items = [_fit_value(item_kind, [], v, fill_missing) for v in value if v not in (None, "")]
    items = [item for item in items if item is not _MISSING]
    return items[: _limit(rules, MaxLen, "max_length")]


def _fit_number(kind: type, rules: list[Any], value: Any) -> Any:
    if isinstance(value, str):
        # Covers "85", "85%" and "85/100".
        found = re.search(r"-?\d+(?:\.\d+)?", value)
        if not found:
            return _MISSING
        value = float(found.group())
    if not isinstance(value, int | float):
        return _MISSING
    for rule in rules:
        if isinstance(rule, Ge):
            value = max(value, rule.ge)
        elif isinstance(rule, Le):
            value = min(value, rule.le)
    return round(value) if kind is int else value


def _fit_text(rules: list[Any], value: Any) -> str:
    text = _as_text(value)
    limit = _limit(rules, MaxLen, "max_length")
    return text if limit is None or len(text) <= limit else f"{text[: limit - 1].rstrip()}…"


def _as_text(value: Any) -> str:
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        return "\n".join(_as_text(item) for item in value)
    if isinstance(value, dict):
        # {"name": "API design", "level": 3} where "API design" belongs.
        return next((v for v in value.values() if isinstance(v, str)), json.dumps(value))
    return str(value)


def _limit(rules: list[Any], rule_type: type[MaxLen] | type[MinLen], name: str) -> int | None:
    for rule in rules:
        if isinstance(rule, rule_type | StringConstraints):
            limit = getattr(rule, name)
            if limit is not None:
                return limit
    return None
