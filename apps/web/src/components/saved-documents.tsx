"use client";

import { liveQuery } from "dexie";
import { useEffect, useId, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { db, saveDocument, type DocumentKind, type SavedDocument } from "@/lib/db/dexie";

export function SavedDocuments({
  kind,
  draft,
  textIsEnough = !!draft,
  disabled,
  onLoad,
}: {
  kind: DocumentKind;
  draft?: Pick<SavedDocument, "text" | "sourceType" | "file">;
  /** Also offer documents that were saved without their original file. */
  textIsEnough?: boolean;
  disabled?: boolean;
  onLoad: (document: SavedDocument) => void | Promise<void>;
}) {
  const label = kind === "resume" ? "resume" : "job description";
  const controlId = useId();
  const [documents, setDocuments] = useState<SavedDocument[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = documents.find(({ id, file }) => id === selectedId && (textIsEnough || file));
  const options = textIsEnough ? documents : documents.filter(({ file }) => file);
  const titleCounts = new Map<string, number>();
  for (const item of options) titleCounts.set(item.title, (titleCounts.get(item.title) ?? 0) + 1);

  useEffect(() => {
    const subscription = liveQuery(() => db.documents.where("kind").equals(kind).toArray()).subscribe({
      next: (items) => setDocuments(items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))),
      error: () => setMessage("Could not load documents saved on this device."),
    });
    return () => subscription.unsubscribe();
  }, [kind]);

  async function handleSave() {
    if (!draft) return;
    setBusy(true);
    setMessage("");
    try {
      const document = await saveDocument({ kind, ...draft });
      setSelectedId(document.id);
      setMessage(draft.file && !document.file
        ? `Saved the text of this ${label}. This browser window cannot keep the original file.`
        : `Saved ${label} on this device.`);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : `Could not save the ${label}.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleLoad() {
    if (!selected) return;
    setBusy(true);
    setMessage("");
    try {
      await onLoad(selected);
      setMessage(`Loaded ${label}.`);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : `Could not load the saved ${label}.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!selected || !window.confirm(`Delete the saved ${label} "${selected.title}" from this device?`)) return;
    setBusy(true);
    try {
      await db.documents.delete(selected.id);
      setSelectedId("");
      setMessage(`Deleted ${label}.`);
    } catch {
      setMessage(`Could not delete the saved ${label}.`);
    } finally {
      setBusy(false);
    }
  }

  function downloadOriginal(file: File) {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {draft && (
          <Button type="button" size="sm" variant="outline"
            disabled={disabled || busy || !draft.text.trim() || draft.text.trim().length > 50000}
            onClick={() => void handleSave()}>
            Save {label}
          </Button>
        )}
        {options.length > 0 && (
          <>
            <label className="sr-only" htmlFor={controlId}>Saved {label}s</label>
            <Select id={controlId} value={selected?.id ?? ""} disabled={disabled || busy}
              onChange={(event) => { setSelectedId(event.target.value); setMessage(""); }}
              className="min-w-0 max-w-xs flex-1">
              <option value="">Choose a saved {label}</option>
              {options.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}{(titleCounts.get(item.title) ?? 0) > 1 ? ` · ${new Date(item.updatedAt).toLocaleString()}` : ""}
                </option>
              ))}
            </Select>
            <Button type="button" size="sm" variant="outline" disabled={disabled || busy || !selected} onClick={() => void handleLoad()}>
              Load saved {label}
            </Button>
            {draft && selected?.file && (
              <Button type="button" size="sm" variant="ghost" disabled={disabled || busy} onClick={() => selected.file && downloadOriginal(selected.file)}>
                Download original
              </Button>
            )}
            {selected && (
              <Button type="button" size="sm" variant="ghost" aria-label={`Delete saved ${label}`} disabled={disabled || busy} onClick={() => void handleDelete()}>
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </>
        )}
      </div>
      {message && <p role="status" className="text-xs text-slate-600">{message}</p>}
    </div>
  );
}
