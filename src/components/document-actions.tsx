"use client";

import { Copy, Download, FileText } from "lucide-react";
import { useEffect, useState, type RefObject } from "react";
import { createPortal, flushSync } from "react-dom";
import styles from "./resume-rewrite.module.css";

type GenerateProps = {
  id: string;
  remaining: number | null;
  pending: boolean;
  label: string;
  busy: string;
  onClick: () => void;
};

export function GenerateButton({ id, remaining, pending, label, busy, onClick }: GenerateProps) {
  return (
    <div className={styles.generate}>
      <button type="button" className="button button-primary" disabled={pending || !remaining}
        onClick={onClick} aria-describedby={id}>
        {pending ? busy : label}
      </button>
      <p id={id} role="status">
        {pending ? "Checking your resume…" : remaining === null
          ? "Usage unavailable. Refresh to check again."
          : remaining === 0 ? "No requests left this month." : "Uses 1 request · " + remaining + " left"}
      </p>
    </div>
  );
}

type DocumentProps = {
  kind: "letter" | "resume";
  text: string;
  editor: RefObject<HTMLTextAreaElement | null>;
  disabled?: boolean;
};

export function DocumentActions({ kind, text, editor, disabled }: DocumentProps) {
  const [notice, setNotice] = useState<{ value: string; message: string } | null>(null);
  const [printing, setPrinting] = useState(false);
  const unavailable = disabled || !text.trim();
  const documentName = kind === "letter" ? "Cover letter" : "Revised resume";

  useEffect(() => {
    if (!printing) return;
    const oldTitle = document.title;
    document.title = documentName;
    const finish = () => setPrinting(false);
    // Some browsers return from print() before the dialog closes. Fall back
    // to the next interaction if a blocked dialog never fires afterprint.
    window.addEventListener("afterprint", finish);
    window.addEventListener("pointerdown", finish);
    window.addEventListener("keydown", finish);
    return () => {
      document.title = oldTitle;
      window.removeEventListener("afterprint", finish);
      window.removeEventListener("pointerdown", finish);
      window.removeEventListener("keydown", finish);
    };
  }, [documentName, printing]);

  function printDocument() {
    // The browser takes its print snapshot synchronously in some engines.
    flushSync(() => setPrinting(true));
    try {
      window.print();
    } catch {
      setPrinting(false);
      setNotice({ value: text, message: "Printing is unavailable. Download the TXT file to keep your changes." });
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNotice({ value: text, message: kind === "letter" ? "Letter copied." : "Resume copied." });
    } catch {
      editor.current?.select();
      setNotice({ value: text, message: "Your browser blocked copying. Use Ctrl+C or Command+C to copy the selected text." });
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = kind === "letter" ? "cover-letter.txt" : "revised-resume.txt";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className={styles.actions}>
      <button type="button" className="button button-primary" onClick={copy} disabled={unavailable}>
        <Copy size={17} aria-hidden="true" /> Copy {kind}
      </button>
      <button type="button" className="button button-outline" onClick={download} disabled={unavailable}>
        <Download size={17} aria-hidden="true" /> Download TXT
      </button>
      <button type="button" className="button button-outline" onClick={printDocument}
        disabled={unavailable} aria-describedby={kind + "-print-help"}>
        <FileText size={17} aria-hidden="true" /> Save {kind} as PDF
      </button>
      <span role="status">{notice?.value === text ? notice.message : ""}</span>
      <p id={kind + "-print-help"} className={styles.printHelp}>
        In the print dialog, choose Save as PDF and turn off headers and footers to keep the page URL private.
      </p>
      {printing && createPortal(
        <article className="application-print" data-document={kind}>
          {text.trim().split(/\r?\n[ \t]*\r?\n+/).map((paragraph, index) => (
            <p key={index} dir="auto">{paragraph}</p>
          ))}
        </article>,
        document.body,
      )}
    </div>
  );
}
