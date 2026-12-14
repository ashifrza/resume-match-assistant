"use client";

import { Copy, Download, PenLine } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { rewriteResumeAction } from "@/app/reports/[id]/actions";
import { applyEdits } from "@/lib/ai/rewrite-edits";
import styles from "./resume-rewrite.module.css";

type Result = Awaited<ReturnType<typeof rewriteResumeAction>>;

export function ResumeRewrite({ reportId, remaining }: { reportId: string; remaining: number | null }) {
  const [result, setResult] = useState<Result | null>(null);
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<number[]>([]);
  const [notice, setNotice] = useState("");
  const preview = useRef<HTMLTextAreaElement>(null);
  const ready = result?.status === "ready" ? result : null;
  const revised = ready
    ? applyEdits(ready.resume, ready.edits.filter(edit => selected.includes(edit.start)))
    : "";

  function generate() {
    if (pending || ready || !remaining) return;
    startTransition(async () => {
      try {
        setResult(await rewriteResumeAction(reportId));
      } catch {
        setResult({ status: "error", message: "We lost the connection. Check your usage before trying again." });
      }
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(revised);
      setNotice("Resume copied.");
    } catch {
      preview.current?.select();
      setNotice("Your browser blocked copying. Use Ctrl+C or Command+C to copy the selected text.");
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([revised], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "revised-resume.txt";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className={styles.panel} aria-labelledby="rewrite-title">
      <header className={styles.header}>
        <div>
          <h2 id="rewrite-title"><PenLine size={22} aria-hidden="true" />AI resume rewrite</h2>
          <p>{ready
            ? "Check each suggestion for accuracy. Only the changes you select appear in your copy."
            : "Gemini uses the saved resume and job post to suggest clearer wording. Your original and score stay unchanged."}</p>
        </div>
        {!ready && (
          <div className={styles.generate}>
            <button type="button" className="button button-primary" disabled={pending || !remaining}
              onClick={generate} aria-describedby="rewrite-cost">
              {pending ? "Reviewing resume…" : "Rewrite resume"}
            </button>
            <p id="rewrite-cost" role="status">
              {pending ? "Checking wording against your resume…" : remaining === null
                ? "Usage unavailable. Refresh to check again."
                : remaining === 0 ? "No requests left this month." : "Uses 1 request · " + remaining + " left"}
            </p>
          </div>
        )}
      </header>
      {!pending && result?.status === "error" && <p className={styles.error} role="alert">{result.message}</p>}
      {ready && (
        <>
          <p role="status" className={styles.count}>{selected.length} of {ready.edits.length} changes selected</p>
          {ready.edits.map((edit, index) => {
            const checked = selected.includes(edit.start);
            return (
              <article key={edit.start} className={styles.edit}>
                <div className={styles.pair}>
                  <div><h3>Original</h3><p>{edit.original}</p></div>
                  <div><h3>Suggested wording</h3><p>{edit.replacement}</p></div>
                </div>
                <div className={styles.reason}>
                  <p>{edit.reason}</p>
                  <label>
                    <input type="checkbox" checked={checked}
                      onChange={() => {
                        setNotice("");
                        setSelected(current => checked
                          ? current.filter(start => start !== edit.start)
                          : [...current, edit.start]);
                      }} />
                    Use change {index + 1}
                  </label>
                </div>
              </article>
            );
          })}
          <label className={styles.label} htmlFor="rewrite-preview">Your resume preview</label>
          <textarea id="rewrite-preview" ref={preview} value={revised} readOnly rows={9} />
          <p>Copy or download your text before leaving. Changes aren’t saved to this report.</p>
          <div className={styles.actions}>
            <button type="button" className="button button-primary" onClick={copy} disabled={!selected.length}>
              <Copy size={17} aria-hidden="true" /> Copy resume
            </button>
            <button type="button" className="button button-outline" onClick={download} disabled={!selected.length}>
              <Download size={17} aria-hidden="true" /> Download TXT
            </button>
            <span role="status">{notice}</span>
          </div>
        </>
      )}
    </section>
  );
}
