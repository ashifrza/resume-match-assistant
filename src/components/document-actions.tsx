"use client";

import { Copy, Download } from "lucide-react";
import { useState, type RefObject } from "react";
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
  const unavailable = disabled || !text.trim();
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
      <span role="status">{notice?.value === text ? notice.message : ""}</span>
    </div>
  );
}
