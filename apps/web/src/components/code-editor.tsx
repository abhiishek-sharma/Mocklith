"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Textarea } from "@/components/ui/input";
import { readBrandColor } from "@/lib/theme";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-40 items-center justify-center bg-sand text-xs text-body">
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
        className="block rounded-none border-0 bg-sand font-mono text-ink hover:border-0 focus-visible:bg-sand sm:text-[13px]"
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
        const styles = getComputedStyle(document.documentElement);
        const token = (name: string) => styles.getPropertyValue(`--color-${name}`).trim();
        monaco.editor.defineTheme("mocklith", {
          base: "vs",
          inherit: true,
          rules: [
            { token: "comment", foreground: "525b56" },
            { token: "keyword", foreground: "1c4532", fontStyle: "bold" },
            { token: "number", foreground: "874423" },
            { token: "string", foreground: "365b31" },
            { token: "type", foreground: "284d41" },
          ],
          colors: {
            "editor.background": token("sand"),
            "editor.foreground": token("ink"),
            "editorLineNumber.foreground": token("body"),
            "editor.selectionBackground": token("pill"),
            "editor.inactiveSelectionBackground": token("edge"),
            "editorSuggestWidget.selectedBackground": token("pill"),
            "editorSuggestWidget.highlightForeground": readBrandColor(),
            focusBorder: readBrandColor(),
          },
        });
      }}
      // Feeding each edit back as `value` drops letters typed meanwhile.
      defaultValue={code}
      onChange={(value) => onChange(value ?? "")}
      options={{
        minimap: { enabled: false },
        fontSize: 13,
        fontFamily: '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace',
        scrollBeyondLastLine: false,
        automaticLayout: true,
        renderFinalNewline: "on",
      }}
    />
  );
}
