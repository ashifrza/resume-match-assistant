import Link from "next/link";

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Resume Match Assistant home">
      <span className="brand-mark" aria-hidden="true">M</span>
      <span>Match<span className="brand-light">wise</span></span>
    </Link>
  );
}
