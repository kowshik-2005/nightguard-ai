import { useEffect, useRef } from "react";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api.js";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
export default function Diff({ version }: { version: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    (
      self as Window & { MonacoEnvironment?: { getWorker: () => Worker } }
    ).MonacoEnvironment = { getWorker: () => new EditorWorker() };
    const model = (v: string) =>
      monaco.editor.createModel(
        JSON.stringify({ version: v }, null, 2),
        "plaintext",
      );
    const original = model("invalid"),
      modified = model(version);
    const editor = monaco.editor.createDiffEditor(el.current!, {
      theme: "vs-dark",
      readOnly: true,
      originalEditable: false,
      automaticLayout: true,
      minimap: { enabled: false },
      padding: { top: 18, bottom: 18 },
      lineNumbersMinChars: 2,
      lineHeight: 24,
      folding: false,
      renderOverviewRuler: false,
      renderSideBySide: true,
      renderSideBySideInlineBreakpoint: 600,
      fontFamily: "Geist Mono Variable, monospace",
      scrollBeyondLastLine: false,
      accessibilitySupport: "auto",
      ariaLabel: "Read-only version field comparison",
    });
    editor.setModel({ original, modified });
    return () => {
      editor.dispose();
      original.dispose();
      modified.dispose();
    };
  }, [version]);
  return (
    <div className="wb-editor">
      <div className="wb-comparison">
        <span>− Baseline · invalid</span>
        <span>+ Replacement · {version}</span>
      </div>
      <div style={{ height: 170, minWidth: 0 }} ref={el} />
    </div>
  );
}
