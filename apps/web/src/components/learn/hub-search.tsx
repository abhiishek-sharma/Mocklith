"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { apiFetch, readApiResult } from "@/lib/api-client";
import { levelNames, type SearchHit, type Subject } from "@/lib/learn";

/** Finds courses by name and lessons by what they say. Without a query it shows the children. */
export function HubSearch({ subjects, row, children }: {
  subjects: Subject[];
  row: (subject: Subject) => React.ReactNode;
  children: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ words: string; hits: SearchHit[]; error?: string }>();
  const words = query.trim();

  useEffect(() => {
    if (words.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      apiFetch(`/api/v1/coach/search?q=${encodeURIComponent(words.slice(0, 100))}`, { signal: controller.signal })
        .then((response) => readApiResult<SearchHit[]>(response, "Could not search the lessons"))
        .then((hits) => { if (!controller.signal.aborted) setFound({ words, hits }); })
        .catch((cause) => {
          if (!controller.signal.aborted) setFound({ words, hits: [], error: cause instanceof Error ? cause.message : "Could not search the lessons." });
        });
    }, 250);
    // A newer query cancels this one, so an old answer never replaces a new one.
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [words]);

  const matches = useMemo(() => words ? subjects.filter((subject) =>
    [subject.title, ...subject.aliases].some((name) => name.toLowerCase().includes(words.toLowerCase()))) : [], [subjects, words]);
  const searching = words.length > 1 && found?.words !== words;
  const hits = words.length > 1 ? found?.hits ?? [] : [];

  return (
    <>
      <div className="relative mt-3 max-w-xl">
        <Search className="pointer-events-none absolute top-4 left-3.5 size-4 text-slate-500" aria-hidden="true" />
        <Input type="search" aria-label="Search courses and lessons" placeholder="Search courses and lessons" className="h-12 bg-white pl-10 text-base"
          value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      {words ? (
        <div className="mt-4 space-y-5" aria-live="polite" aria-busy={searching}>
          {matches.length > 0 && <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{matches.slice(0, 9).map(row)}</div>}
          {hits.length > 0 && (
            <ul className="divide-y border-y" aria-label="Lessons">
              {hits.map((hit) => (
                <li key={`${hit.track}/${hit.lesson}`}>
                  <Link href={`/learn/${hit.track}/${hit.lesson}`} className="block py-3 hover:text-brand">
                    <span className="block font-medium break-words">{hit.title}</span>
                    <span className="block text-xs text-slate-600">{hit.track_title} · {levelNames[hit.level]}</span>
                    <span className="mt-1 block text-sm leading-relaxed break-words text-slate-600">{hit.snippet}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {found?.error && !searching && <p className="text-sm text-red-700">{found.error}</p>}
          {searching && !hits.length && <p className="text-sm text-slate-600">Searching…</p>}
          {!searching && !found?.error && !matches.length && !hits.length && <p className="text-sm text-slate-600">Nothing matches “{words}”.</p>}
        </div>
      ) : children}
    </>
  );
}
