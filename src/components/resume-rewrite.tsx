"use client";

import { PenLine } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { rewriteResumeAction } from "@/app/reports/[id]/actions";
import { applyEdits } from "@/lib/ai/rewrite-edits";
import { DocumentActions, GenerateButton } from "./document-actions";
import styles from "./resume-rewrite.module.css";

type Result = Awaited<ReturnType<typeof rewriteResumeAction>>;

export function ResumeRewrite({ reportId, remaining }: { reportId: string; remaining: number | null }) {
  const [result, setResult] = useState<Result | null>(null);
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<number[]>([]);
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

  return (
    <section className={styles.panel} aria-labelledby="rewrite-title">
      <header className={styles.header}>
        <div>
          <h2 id="rewrite-title"><PenLine size={22} aria-hidden="true" />AI resume rewrite</h2>
          <p>{ready
            ? "Check each suggestion for accuracy. Only the changes you select appear in your copy."
            : "Gemini uses the saved resume and job post to suggest clearer wording. Your original and score stay unchanged."}</p>
        </div>
        {!ready && <GenerateButton id="rewrite-cost" remaining={remaining} pending={pending}
          label="Rewrite resume" busy="Reviewing resume…" onClick={generate} />}
      </header>
      {!pending && result?.status === "error" && <p className={styles.error} role="alert">{result.message}</p>}
      {ready && (
        <>
          <p role="status" className={styles.count}>
            Changes selected · {selected.length} of {ready.edits.length}
          </p>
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
          <DocumentActions text={revised} editor={preview} kind="resume" disabled={!selected.length} />
        </>
      )}
    </section>
  );
}
