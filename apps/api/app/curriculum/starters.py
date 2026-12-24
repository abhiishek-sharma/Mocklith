"""Starter programs for the practice problems.

A problem is solved by filling in one function. Each starter reads the arguments from standard
input, one after the other, calls that function and prints what it returns:

- int, bool and string: one line
- int[], list (linked list) and tree (level order, with null for a gap): one line, spaces between
- string[]: a line with the count, then one line each
- int[][]: a line with the number of rows, then one int[] line each
"""

import re
from typing import Any

LANGUAGES = ("python", "javascript", "typescript", "java", "cpp", "go")
TYPES = ("int", "bool", "string", "int[]", "string[]", "int[][]", "list", "tree")
SIGNATURE = re.compile(r"(?P<name>[a-z_]+)\((?P<params>.*)\) -> (?P<returns>\S+)")
NOTE = "Reads the input and prints your answer. You do not need to change anything below."


class Signature:
    def __init__(self, text: str) -> None:
        match = SIGNATURE.fullmatch(text)
        if not match:
            raise ValueError(f"“{text}” is not a function signature.")
        self.name = match["name"]
        self.params = [tuple(part.split(": ")) for part in match["params"].split(", ")]
        self.returns = match["returns"]
        unknown = {kind for _, kind in self.params} | {self.returns}
        if unknown - set(TYPES):
            raise ValueError(f"“{text}” uses an unknown type.")

    @property
    def nodes(self) -> set[str]:
        return ({kind for _, kind in self.params} | {self.returns}) & {"list", "tree"}


def camel(name: str) -> str:
    head, *rest = name.split("_")
    return head + "".join(part.capitalize() for part in rest)


def encode(kind: str, value: Any) -> str:
    """Write one value the way a starter reads or prints it."""
    if kind == "bool":
        return "true" if value else "false"
    if kind in ("int[]", "list", "tree"):
        return " ".join("null" if item is None else str(item) for item in value)
    if kind == "string[]":
        return "\n".join([str(len(value)), *value])
    if kind == "int[][]":
        return "\n".join([str(len(value)), *(encode("int[]", row) for row in value)])
    return str(value)


def starter(signature: str, language: str) -> str:
    sig = Signature(signature)
    return globals()[f"_{language}"](sig)


# Python

PY_TYPES = {
    "int": "int", "bool": "bool", "string": "str", "int[]": "list[int]",
    "string[]": "list[str]", "int[][]": "list[list[int]]",
    "list": "ListNode | None", "tree": "TreeNode | None",
}  # fmt: skip
PY_NODES = {
    "list": """class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next""",
    "tree": """class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right""",
}
PY_READ = {
    "int": "def read_int():\n    return int(input())",
    "bool": 'def read_bool():\n    return input() == "true"',
    "string": "def read_string():\n    return input()",
    "int[]": "def read_ints():\n    return [int(item) for item in input().split()]",
    "string[]": "def read_strings():\n    return [input() for _ in range(int(input()))]",
    "int[][]": "def read_rows():\n"
    "    return [[int(item) for item in input().split()] for _ in range(int(input()))]",
    "list": """def read_list():
    head = None
    for item in reversed(input().split()):
        head = ListNode(int(item), head)
    return head""",
    "tree": """def read_tree():
    nodes = [None if item == "null" else TreeNode(int(item)) for item in input().split()]
    children = iter(nodes[1:])
    for node in nodes:
        if node:
            node.left = next(children, None)
            node.right = next(children, None)
    return nodes[0] if nodes else None""",
}
READ_NAMES = {
    "int": "read_int", "bool": "read_bool", "string": "read_string", "int[]": "read_ints",
    "string[]": "read_strings", "int[][]": "read_rows", "list": "read_list", "tree": "read_tree",
}  # fmt: skip
PY_SHOW = {
    "int": "print({})",
    "string": "print({})",
    "bool": 'print("true" if {} else "false")',
    "int[]": "print(*{})",
    "string[]": 'answer = {}\nprint(len(answer), *answer, sep="\\n")',
    "int[][]": "answer = {}\nprint(len(answer))\nfor row in answer:\n    print(*row)",
    "list": "node = {}\nvalues = []\nwhile node:\n    values.append(node.val)\n"
    "    node = node.next\nprint(*values)",
    "tree": """root = {}
values = []
level = [root] if root else []
while any(level):
    values += [node.val if node else "null" for node in level]
    level = [child for node in level if node for child in (node.left, node.right)]
while values and values[-1] == "null":
    values.pop()
print(*values)""",
}


def _python(sig: Signature) -> str:
    params = ", ".join(f"{name}: {PY_TYPES[kind]}" for name, kind in sig.params)
    kinds = dict.fromkeys(kind for _, kind in sig.params)
    reads = [f"{name} = {READ_NAMES[kind]}()" for name, kind in sig.params]
    call = f"{sig.name}({', '.join(name for name, _ in sig.params)})"
    return (
        "\n\n\n".join(
            [
                *(PY_NODES[kind] for kind in sorted(sig.nodes)),
                f"def {sig.name}({params}) -> {PY_TYPES[sig.returns]}:\n"
                "    # Write your code here.\n    pass",
                f"# {NOTE}\n" + "\n\n\n".join(PY_READ[kind] for kind in kinds),
                "\n".join([*reads, PY_SHOW[sig.returns].format(call)]),
            ]
        )
        + "\n"
    )


# JavaScript and TypeScript

TS_TYPES = {
    "int": "number", "bool": "boolean", "string": "string", "int[]": "number[]",
    "string[]": "string[]", "int[][]": "number[][]",
    "list": "ListNode | null", "tree": "TreeNode | null",
}  # fmt: skip
JS_NODES = {
    "list": """class ListNode {
  constructor(val = 0, next = null) {
    this.val = val;
    this.next = next;
  }
}""",
    "tree": """class TreeNode {
  constructor(val = 0, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}""",
}
TS_NODES = {
    "list": """class ListNode {
  val: number;
  next: ListNode | null;
  constructor(val = 0, next: ListNode | null = null) {
    this.val = val;
    this.next = next;
  }
}""",
    "tree": """class TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
  constructor(val = 0, left: TreeNode | null = null, right: TreeNode | null = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}""",
}
JS_WORDS = "readLine().split(' ').filter(Boolean)"
JS_READ = {
    "int": "const readInt = () => Number(readLine());",
    "bool": "const readBool = () => readLine() === 'true';",
    "string": "const readString = () => readLine();",
    "int[]": f"const readInts = () => {JS_WORDS}.map(Number);",
    "string[]": "const readStrings = () => Array.from({ length: Number(readLine()) }, readLine);",
    "int[][]": "const readRows = () => Array.from({ length: Number(readLine()) }, "
    f"() => {JS_WORDS}.map(Number));",
    "list": "const readList = () => "
    f"{JS_WORDS}.reduceRight<LIST>((next, val) => new ListNode(Number(val), next), null);",
    "tree": f"""const readTree = () => {{
  const nodes = {JS_WORDS}.map((item) => item === 'null' ? null : new TreeNode(Number(item)));
  let child = 1;
  for (const node of nodes) {{
    if (!node) continue;
    node.left = nodes[child++] ?? null;
    node.right = nodes[child++] ?? null;
  }}
  return nodes[0] ?? null;
}};""",
}
JS_SHOW = {
    "int": "console.log(String({}));",
    "string": "console.log({});",
    "bool": "console.log({} ? 'true' : 'false');",
    "int[]": "console.log({}.join(' '));",
    "string[]": "const answer = {};\nconsole.log([answer.length, ...answer].join('\\n'));",
    "int[][]": "const answer = {};\n"
    "console.log([answer.length, ...answer.map((row) => row.join(' '))].join('\\n'));",
    "list": "const values<NUMS> = [];\n"
    "for (let node = {}; node; node = node.next) values.push(node.val);\n"
    "console.log(values.join(' '));",
    "tree": """const root = {};
const values<TEXT> = [];
let level = [root];
while (level.some(Boolean)) {{
  values.push(...level.map((node) => node ? String(node.val) : 'null'));
  level = level.flatMap((node) => node ? [node.left, node.right] : []);
}}
while (values.at(-1) === 'null') values.pop();
console.log(values.join(' '));""",
}


def _script(sig: Signature, typed: bool) -> str:
    def mark(name: str, kind: str) -> str:
        return f"{name}: {TS_TYPES[kind]}" if typed else name

    params = ", ".join(mark(camel(name), kind) for name, kind in sig.params)
    kinds = dict.fromkeys(kind for _, kind in sig.params)
    call = f"{camel(sig.name)}({', '.join(camel(READ_NAMES[k]) + '()' for _, k in sig.params)})"
    returns = f": {TS_TYPES[sig.returns]}" if typed else ""
    # Without a body the typed function would not compile, so it starts by saying what is missing.
    body = "  // Write your code here."
    if typed:
        body += "\n  throw new Error('Not written yet.');"
    load = (
        "import * as fs from 'fs';\nconst lines: string[] = "
        if typed
        else "const lines = require('fs')."
    ) + ("fs." if typed else "")
    code = "\n\n".join(
        [
            *((TS_NODES if typed else JS_NODES)[kind] for kind in sorted(sig.nodes)),
            f"function {camel(sig.name)}({params}){returns} {{\n{body}\n}}",
            f"// {NOTE}\n{load}readFileSync(0, 'utf8').split('\\n');\n"
            "const readLine = () => (lines.shift() ?? '').replace('\\r', '');\n"
            + "\n".join(JS_READ[kind] for kind in kinds),
            JS_SHOW[sig.returns].format(call),
        ]
    )
    for tag, text in {
        "<LIST>": "<ListNode | null>",
        "<NUMS>": ": number[]",
        "<TEXT>": ": string[]",
    }.items():
        code = code.replace(tag, text if typed else "")
    return code + "\n"


def _javascript(sig: Signature) -> str:
    return _script(sig, typed=False)


def _typescript(sig: Signature) -> str:
    return _script(sig, typed=True)


# Java

JAVA_TYPES = {
    "int": "int", "bool": "boolean", "string": "String", "int[]": "int[]",
    "string[]": "String[]", "int[][]": "int[][]", "list": "ListNode", "tree": "TreeNode",
}  # fmt: skip
JAVA_RETURNS = {
    **JAVA_TYPES, "int[]": "List<Integer>", "string[]": "List<String>",
    "int[][]": "List<List<Integer>>",
}  # fmt: skip
JAVA_EMPTY = {
    "int": "0", "bool": "false", "string": '""', "int[]": "new ArrayList<>()",
    "string[]": "new ArrayList<>()", "int[][]": "new ArrayList<>()", "list": "null", "tree": "null",
}  # fmt: skip
JAVA_NODES = {
    "list": """    static class ListNode {
        int val;
        ListNode next;
        ListNode(int val, ListNode next) { this.val = val; this.next = next; }
    }""",
    "tree": """    static class TreeNode {
        int val;
        TreeNode left, right;
        TreeNode(int val) { this.val = val; }
    }""",
}
JAVA_WORDS = """    static String[] readWords() {
        String line = readLine().trim();
        return line.isEmpty() ? new String[0] : line.split(" +");
    }"""
JAVA_READ = {
    "int": "    static int readInt() { return Integer.parseInt(readLine().trim()); }",
    "bool": '    static boolean readBool() { return readLine().trim().equals("true"); }',
    "string": "    static String readString() { return readLine(); }",
    "int[]": "    static int[] readInts() "
    "{ return Arrays.stream(readWords()).mapToInt(Integer::parseInt).toArray(); }",
    "string[]": """    static String[] readStrings() {
        String[] items = new String[Integer.parseInt(readLine().trim())];
        for (int i = 0; i < items.length; i++) items[i] = readLine();
        return items;
    }""",
    "int[][]": """    static int[][] readRows() {
        int[][] rows = new int[Integer.parseInt(readLine().trim())][];
        for (int i = 0; i < rows.length; i++) {
            rows[i] = Arrays.stream(readWords()).mapToInt(Integer::parseInt).toArray();
        }
        return rows;
    }""",
    "list": """    static ListNode readList() {
        String[] words = readWords();
        ListNode head = null;
        for (int i = words.length - 1; i >= 0; i--) {
            head = new ListNode(Integer.parseInt(words[i]), head);
        }
        return head;
    }""",
    "tree": """    static TreeNode readTree() {
        List<TreeNode> nodes = new ArrayList<>();
        for (String word : readWords()) {
            nodes.add(word.equals("null") ? null : new TreeNode(Integer.parseInt(word)));
        }
        int child = 1;
        for (TreeNode node : nodes) {
            if (node == null) continue;
            if (child < nodes.size()) node.left = nodes.get(child++);
            if (child < nodes.size()) node.right = nodes.get(child++);
        }
        return nodes.isEmpty() ? null : nodes.get(0);
    }""",
}
JAVA_JOIN = (
    '        System.out.println(String.join(" ", {}.stream().map(String::valueOf).toList()));'
)
JAVA_SHOW = {
    "int": "        System.out.println({});",
    "bool": "        System.out.println({});",
    "string": "        System.out.println({});",
    "int[]": JAVA_JOIN,
    "string[]": "        List<String> answer = {};\n        System.out.println(answer.size());\n"
    "        for (String item : answer) System.out.println(item);",
    "int[][]": "        List<List<Integer>> answer = {};\n"
    "        System.out.println(answer.size());\n"
    "        for (List<Integer> row : answer) {{\n"
    "            System.out.println("
    'String.join(" ", row.stream().map(String::valueOf).toList()));\n'
    "        }}",
    "list": "        List<String> values = new ArrayList<>();\n"
    "        for (ListNode node = {}; node != null; node = node.next) "
    "values.add(String.valueOf(node.val));\n"
    '        System.out.println(String.join(" ", values));',
    "tree": """        List<String> values = new ArrayList<>();
        Deque<Optional<TreeNode>> queue = new ArrayDeque<>();
        queue.add(Optional.ofNullable({}));
        while (!queue.isEmpty()) {{
            TreeNode node = queue.remove().orElse(null);
            values.add(node == null ? "null" : String.valueOf(node.val));
            if (node == null) continue;
            queue.add(Optional.ofNullable(node.left));
            queue.add(Optional.ofNullable(node.right));
        }}
        while (!values.isEmpty() && values.get(values.size() - 1).equals("null")) {{
            values.remove(values.size() - 1);
        }}
        System.out.println(String.join(" ", values));""",
}


def _java(sig: Signature) -> str:
    params = ", ".join(f"{JAVA_TYPES[kind]} {camel(name)}" for name, kind in sig.params)
    kinds = list(dict.fromkeys(kind for _, kind in sig.params))
    call = f"{camel(sig.name)}({', '.join(camel(READ_NAMES[k]) + '()' for _, k in sig.params)})"
    words = [JAVA_WORDS] if {"int[]", "int[][]", "list", "tree"} & set(kinds) else []
    return "\n".join(
        [
            "import java.util.*;",
            "",
            "public class Main {",
            *(JAVA_NODES[kind] + "\n" for kind in sorted(sig.nodes)),
            f"    static {JAVA_RETURNS[sig.returns]} {camel(sig.name)}({params}) {{",
            "        // Write your code here.",
            f"        return {JAVA_EMPTY[sig.returns]};",
            "    }",
            "",
            f"    // {NOTE}",
            "    static final Scanner INPUT = new Scanner(System.in);",
            '    static String readLine() { return INPUT.hasNextLine() ? INPUT.nextLine() : ""; }',
            *words,
            *(JAVA_READ[kind] for kind in kinds),
            "",
            "    public static void main(String[] args) {",
            JAVA_SHOW[sig.returns].format(call),
            "    }",
            "}",
            "",
        ]
    )


# C++

CPP_TYPES = {
    "int": "int", "bool": "bool", "string": "string", "int[]": "vector<int>",
    "string[]": "vector<string>", "int[][]": "vector<vector<int>>",
    "list": "ListNode*", "tree": "TreeNode*",
}  # fmt: skip
CPP_EMPTY = {"int": "0", "bool": "false", "string": '""', "list": "nullptr", "tree": "nullptr"}
CPP_NODES = {
    "list": "struct ListNode {\n    int val;\n    ListNode* next;\n};",
    "tree": "struct TreeNode {\n    int val;\n    TreeNode* left = nullptr;\n"
    "    TreeNode* right = nullptr;\n};",
}
CPP_INTS = """vector<int> readInts() {
    stringstream words(readLine());
    vector<int> items;
    for (int item; words >> item;) items.push_back(item);
    return items;
}"""
CPP_READ = {
    "int": "int readInt() { return stoi(readLine()); }",
    "bool": 'bool readBool() { return readLine() == "true"; }',
    "string": "string readString() { return readLine(); }",
    "int[]": CPP_INTS,
    "string[]": """vector<string> readStrings() {
    vector<string> items(stoi(readLine()));
    for (string& item : items) item = readLine();
    return items;
}""",
    "int[][]": """vector<vector<int>> readRows() {
    vector<vector<int>> rows(stoi(readLine()));
    for (vector<int>& row : rows) row = readInts();
    return rows;
}""",
    "list": """ListNode* readList() {
    vector<int> items = readInts();
    ListNode* head = nullptr;
    for (int i = (int)items.size() - 1; i >= 0; i--) head = new ListNode{items[i], head};
    return head;
}""",
    "tree": """TreeNode* readTree() {
    stringstream words(readLine());
    vector<TreeNode*> nodes;
    for (string word; words >> word;) {
        nodes.push_back(word == "null" ? nullptr : new TreeNode{stoi(word)});
    }
    size_t child = 1;
    for (TreeNode* node : nodes) {
        if (!node) continue;
        if (child < nodes.size()) node->left = nodes[child++];
        if (child < nodes.size()) node->right = nodes[child++];
    }
    return nodes.empty() ? nullptr : nodes[0];
}""",
}
CPP_PRINT = """void printInts(const vector<int>& items) {
    for (size_t i = 0; i < items.size(); i++) cout << (i ? " " : "") << items[i];
    cout << endl;
}"""
CPP_SHOW = {
    "int": "    cout << {} << endl;",
    "string": "    cout << {} << endl;",
    "bool": '    cout << ({} ? "true" : "false") << endl;',
    "int[]": "    printInts({});",
    "string[]": "    vector<string> answer = {};\n    cout << answer.size() << endl;\n"
    "    for (const string& item : answer) cout << item << endl;",
    "int[][]": "    vector<vector<int>> answer = {};\n    cout << answer.size() << endl;\n"
    "    for (const vector<int>& row : answer) printInts(row);",
    "list": "    vector<int> values;\n"
    "    for (ListNode* node = {}; node; node = node->next) values.push_back(node->val);\n"
    "    printInts(values);",
    "tree": """    vector<string> values;
    vector<TreeNode*> level{{{}}};
    for (size_t i = 0; i < level.size(); i++) {{
        TreeNode* node = level[i];
        values.push_back(node ? to_string(node->val) : "null");
        if (!node) continue;
        level.push_back(node->left);
        level.push_back(node->right);
    }}
    while (!values.empty() && values.back() == "null") values.pop_back();
    for (size_t i = 0; i < values.size(); i++) cout << (i ? " " : "") << values[i];
    cout << endl;""",
}


def _cpp(sig: Signature) -> str:
    params = ", ".join(f"{CPP_TYPES[kind]} {camel(name)}" for name, kind in sig.params)
    kinds = list(dict.fromkeys(kind for _, kind in sig.params))
    if {"int[][]", "list"} & set(kinds) and "int[]" not in kinds:
        kinds.insert(0, "int[]")
    kinds.sort(key=lambda kind: kind != "int[]")
    reads = [f"    {CPP_TYPES[k]} {camel(n)} = {camel(READ_NAMES[k])}();" for n, k in sig.params]
    call = f"{camel(sig.name)}({', '.join(camel(name) for name, _ in sig.params)})"
    prints = [CPP_PRINT] if sig.returns in ("int[]", "int[][]", "list") else []
    return (
        "\n\n".join(
            [
                "#include <algorithm>\n#include <climits>\n#include <iostream>\n#include <queue>\n"
                "#include <sstream>\n#include <string>\n#include <unordered_map>\n"
                "#include <unordered_set>\n#include <vector>\nusing namespace std;",
                *(CPP_NODES[kind] for kind in sorted(sig.nodes)),
                f"{CPP_TYPES[sig.returns]} {camel(sig.name)}({params}) {{\n"
                f"    // Write your code here.\n    return {CPP_EMPTY.get(sig.returns, '{}')};\n}}",
                f"// {NOTE}\nstring readLine() {{\n    string line;\n    getline(cin, line);\n"
                "    if (!line.empty() && line.back() == '\\r') line.pop_back();\n"
                "    return line;\n}",
                *(CPP_READ[kind] for kind in kinds),
                *prints,
                "int main() {\n"
                + "\n".join([*reads, CPP_SHOW[sig.returns].format(call)])
                + "\n    return 0;\n}",
            ]
        )
        + "\n"
    )


# Go

GO_TYPES = {
    "int": "int", "bool": "bool", "string": "string", "int[]": "[]int", "string[]": "[]string",
    "int[][]": "[][]int", "list": "*ListNode", "tree": "*TreeNode",
}  # fmt: skip
GO_EMPTY = {"int": "0", "bool": "false", "string": '""'}
GO_NODES = {
    "list": "type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}",
    "tree": "type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}",
}
GO_INT = """func readInt() int {
	value, _ := strconv.Atoi(strings.TrimSpace(readLine()))
	return value
}"""
GO_INTS = """func readInts() []int {
	items := []int{}
	for _, word := range strings.Fields(readLine()) {
		value, _ := strconv.Atoi(word)
		items = append(items, value)
	}
	return items
}"""
GO_READ = {
    "int": GO_INT,
    "bool": 'func readBool() bool { return strings.TrimSpace(readLine()) == "true" }',
    "string": "func readString() string { return readLine() }",
    "int[]": GO_INTS,
    "string[]": """func readStrings() []string {
	items := make([]string, readInt())
	for i := range items {
		items[i] = readLine()
	}
	return items
}""",
    "int[][]": """func readRows() [][]int {
	rows := make([][]int, readInt())
	for i := range rows {
		rows[i] = readInts()
	}
	return rows
}""",
    "list": """func readList() *ListNode {
	items := readInts()
	var head *ListNode
	for i := len(items) - 1; i >= 0; i-- {
		head = &ListNode{items[i], head}
	}
	return head
}""",
    "tree": """func readTree() *TreeNode {
	nodes := []*TreeNode{}
	for _, word := range strings.Fields(readLine()) {
		if word == "null" {
			nodes = append(nodes, nil)
			continue
		}
		value, _ := strconv.Atoi(word)
		nodes = append(nodes, &TreeNode{Val: value})
	}
	child := 1
	for _, node := range nodes {
		if node == nil {
			continue
		}
		if child < len(nodes) {
			node.Left = nodes[child]
			child++
		}
		if child < len(nodes) {
			node.Right = nodes[child]
			child++
		}
	}
	if len(nodes) == 0 {
		return nil
	}
	return nodes[0]
}""",
}
GO_PRINT = """func printInts(items []int) {
	fmt.Println(strings.Trim(fmt.Sprint(items), "[]"))
}"""
GO_SHOW = {
    "int": "\tfmt.Println({})",
    "bool": "\tfmt.Println({})",
    "string": "\tfmt.Println({})",
    "int[]": "\tprintInts({})",
    "string[]": "\tanswer := {}\n\tfmt.Println(len(answer))\n\tfor _, item := range answer {{\n"
    "\t\tfmt.Println(item)\n\t}}",
    "int[][]": "\tanswer := {}\n\tfmt.Println(len(answer))\n\tfor _, row := range answer {{\n"
    "\t\tprintInts(row)\n\t}}",
    "list": "\tvalues := []int{{}}\n\tfor node := {}; node != nil; node = node.Next {{\n"
    "\t\tvalues = append(values, node.Val)\n\t}}\n\tprintInts(values)",
    "tree": """	values := []string{{}}
	level := []*TreeNode{{{}}}
	for i := 0; i < len(level); i++ {{
		if level[i] == nil {{
			values = append(values, "null")
			continue
		}}
		values = append(values, strconv.Itoa(level[i].Val))
		level = append(level, level[i].Left, level[i].Right)
	}}
	for len(values) > 0 && values[len(values)-1] == "null" {{
		values = values[:len(values)-1]
	}}
	fmt.Println(strings.Join(values, " "))""",
}


def _go(sig: Signature) -> str:
    params = ", ".join(f"{camel(name)} {GO_TYPES[kind]}" for name, kind in sig.params)
    kinds = {kind for _, kind in sig.params}
    if {"string[]", "int[][]"} & kinds:
        kinds.add("int")
    if {"int[][]", "list"} & kinds:
        kinds.add("int[]")
    call = f"{camel(sig.name)}({', '.join(camel(READ_NAMES[k]) + '()' for _, k in sig.params)})"
    prints = [GO_PRINT] if sig.returns in ("int[]", "int[][]", "list") else []
    body = "\n\n".join(
        [
            *(GO_NODES[kind] for kind in sorted(sig.nodes)),
            f"func {camel(sig.name)}({params}) {GO_TYPES[sig.returns]} {{\n"
            f"\t// Write your code here.\n\treturn {GO_EMPTY.get(sig.returns, 'nil')}\n}}",
            f"// {NOTE}\nvar input = bufio.NewReader(os.Stdin)\n\n"
            "func readLine() string {\n\tline, _ := input.ReadString('\\n')\n"
            '\treturn strings.TrimRight(line, "\\r\\n")\n}',
            *(GO_READ[kind] for kind in TYPES if kind in kinds),
            *prints,
            f"func main() {{\n{GO_SHOW[sig.returns].format(call)}\n}}",
        ]
    )
    names = ["bufio", "fmt", "os", *(["strconv"] if "strconv." in body else []), "strings"]
    imports = "\n".join(f'\t"{name}"' for name in names)
    return f"package main\n\nimport (\n{imports}\n)\n\n{body}\n"
