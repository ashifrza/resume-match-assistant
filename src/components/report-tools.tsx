"use client";

import { Mail } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { draftCoverLetterAction } from "@/app/reports/[id]/actions";
import { DocumentActions, GenerateButton } from "./document-actions";
import { ResumeRewrite } from "./resume-rewrite";
import styles from "./resume-rewrite.module.css";

type Props = { reportId: string; remaining: number | null };
type Draft = Awaited<ReturnType<typeof draftCoverLetterAction>>;

export function ReportTools(props: Props) {
  return (
    <div className={styles.tools}>
      <ResumeRewrite {...props} />
      <CoverLetter {...props} />
    </div>
  );
}

function CoverLetter({ reportId, remaining }: Props) {
  const [result, setResult] = useState<Draft | null>(null);
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState("");
  const editor = useRef<HTMLTextAreaElement>(null);
  const ready = result?.status === "ready";
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  function generate() {
    if (pending || ready || !remaining) return;
    startTransition(async () => {
      try {
        const response = await draftCoverLetterAction(reportId);
        if (response.status === "ready") setText(response.letter);
        setResult(response);
      } catch {
        setResult({ status: "error", message: "We lost the connection. Check your usage before trying again." });
      }
    });
  }

  return (
    <section className={styles.panel} aria-labelledby="letter-title">
      <header className={styles.header}>
        <div>
          <h2 id="letter-title"><Mail size={22} aria-hidden="true" />AI cover letter</h2>
          <p>{ready
            ? "Check the examples against your resume, edit the wording and sign your name."
            : "Gemini connects examples from your saved resume to this job’s requirements. You can edit the draft before downloading it."}</p>
        </div>
        {!ready && <GenerateButton id="letter-cost" remaining={remaining} pending={pending}
          label="Draft cover letter" busy="Drafting letter…" onClick={generate} />}
      </header>
      {!pending && result?.status === "error" && <p className={styles.error} role="alert">{result.message}</p>}
      {ready && (
        <>
          <div className={styles.editorHeading}>
            <label htmlFor="letter-editor">Your cover letter</label>
            <span>{words} {words === 1 ? "word" : "words"}</span>
          </div>
          <textarea id="letter-editor" ref={editor} rows={15} value={text}
            aria-describedby="letter-help" onChange={event => setText(event.currentTarget.value)} />
          <details className={styles.sources}>
            <summary>Resume lines used in the draft</summary>
            {result.evidence.map(quote => <blockquote key={quote}>{quote}</blockquote>)}
          </details>
          <p id="letter-help">Copy or download your letter before leaving. This draft isn’t saved or sent.</p>
          <DocumentActions text={text} editor={editor} kind="letter" />
        </>
      )}
    </section>
  );
}
