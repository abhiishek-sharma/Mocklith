"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Textarea } from "@/components/ui/input";
import { readBrandColor } from "@/lib/theme";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-40 items-center justify-center bg-neutral-900 text-xs text-slate-300">
      Loading the editor…
    </div>
  ),
});

/** Give each language its own `key`: the editor owns its text after it opens. */
export function CodeEditor({ language, code, onChange, height = 320 }: {
  language: string;
  code: string;
  onChange: (code: string) => void;
  height?: number;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    // The editor itself is downloaded on first use. Offline, a plain text box still works.
    void import("@monaco-editor/react").then(({ loader }) =>
      loader.init().catch(() => {
        if (active) setFailed(true);
      }),
    );
    return () => {
      active = false;
    };
  }, []);

  if (failed) {
    return (
      <Textarea
        aria-label="Code editor"
        className="block rounded-none border-0 bg-neutral-900 font-mono text-neutral-100 hover:border-0 focus-visible:bg-neutral-900 sm:text-[13px]"
        style={{ height }}
        spellCheck={false}
        value={code}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }

  return (
    <MonacoEditor
      height={height}
      language={language}
      theme="mocklith"
      beforeMount={(monaco) => {
        const brand = readBrandColor();
        monaco.editor.defineTheme("mocklith", {
          base: "vs-dark",
          inherit: false,
          rules: [
            { token: "comment", foreground: "a3a3a3" },
            { token: "keyword", foreground: "e5e5e5", fontStyle: "bold" },
            { token: "number", foreground: "d9bd87" },
            { token: "string", foreground: "a6bf9c" },
            { token: "type", foreground: "d4d4d4", fontStyle: "italic" },
          ],
          colors: {
            "editor.background": "#202020",
            "editor.foreground": "#f5f5f5",
            "editorLineNumber.foreground": "#9a9a9a",
            "editor.selectionBackground": brand,
            "editor.inactiveSelectionBackground": "#404040",
            "editorSuggestWidget.selectedBackground": brand,
            "editorSuggestWidget.highlightForeground": "#f5f5f5",
            focusBorder: "#f5f5f5",
          },
        });
      }}
      // Feeding each edit back as `value` drops letters typed meanwhile.
      defaultValue={code}
      onChange={(value) => onChange(value ?? "")}
      options={{
        minimap: { enabled: false },
        fontSize: 13,
        scrollBeyondLastLine: false,
        automaticLayout: true,
        renderFinalNewline: "on",
      }}
    />
  );
}
