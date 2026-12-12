import Link from "next/link";

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Matchwise home">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 20 20" fill="currentColor" focusable="false">
          <path d="M3 17V3h4l3 8 3-8h4v14h-3V8l-3 8H9L6 8v9Z" />
        </svg>
      </span>
      <span>Match<span className="brand-light">wise</span></span>
    </Link>
  );
}
