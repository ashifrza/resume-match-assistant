"use client";

import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useFormStatus } from "react-dom";

export function PasswordField({ label, confirm = false, login = false }: {
  label: string; confirm?: boolean; login?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const name = confirm ? "confirmPassword" : "password";
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="auth-password">
      <div className="auth-password-label">
        <label htmlFor={name}>{label}</label>
        {login && <Link href="/forgot-password">Forgot password?</Link>}
      </div>
      <div className="auth-password-input">
        <input id={name} name={name} type={visible ? "text" : "password"}
          autoComplete={login ? "current-password" : "new-password"} required minLength={8} />
        <button type="button" aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          aria-controls={name} onClick={() => setVisible(!visible)}>
          <Icon aria-hidden="true" size={19} />
        </button>
      </div>
    </div>
  );
}

export function AuthSubmit({ text, loading }: { text: string; loading: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="button button-primary" type="submit" disabled={pending} aria-live="polite">
      {pending ? <>{loading} <LoaderCircle className="auth-spinner" size={18} aria-hidden="true" /></>
        : <>{text} <span aria-hidden="true">→</span></>}
    </button>
  );
}
