import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";
// Vercel assigns the deployment hostname before the Preview build starts.
// An explicitly configured HTTPS preview alias takes precedence.
const appUrl = process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : undefined);
if (process.env.VERCEL_ENV === "preview" && !appUrl?.startsWith("https://")) {
  throw new Error("Preview builds need an HTTPS NEXT_PUBLIC_APP_URL or VERCEL_URL.");
}
if (process.env.VERCEL_ENV === "production" && (!appUrl || !appUrl.startsWith("https://") ||
    new URL(appUrl).origin !== appUrl.replace(/\/$/, "") ||
    ["localhost", "127.0.0.1", "[::1]"].includes(new URL(appUrl).hostname))) {
  throw new Error("Set NEXT_PUBLIC_APP_URL to the public HTTPS origin before deploying.");
}

// Static pages use Next's inline hydration data and the next-themes startup script.
const csp = [
  "default-src 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com https://rzp.io https://api.razorpay.com https://pages.razorpay.com",
  "script-src 'self' 'unsafe-inline'" + (dev ? " 'unsafe-eval'" : ""),
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'" + (dev ? " ws: wss:" : ""),
].join("; ");

const nextConfig: NextConfig = {
  ...(process.env.VERCEL_ENV === "preview" && appUrl && {
    env: { NEXT_PUBLIC_APP_URL: appUrl },
  }),
  devIndicators: false,
  poweredByHeader: false,
  // URLs can contain email callback codes, report IDs and private searches.
  logging: { incomingRequests: false },
  async headers() {
    const headers = [
      { key: "Content-Security-Policy", value: csp },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    ];
    if (!dev && appUrl?.startsWith("https://")) {
      headers.push({ key: "Strict-Transport-Security", value: "max-age=31536000" });
    }
    return [
      { source: "/:path*", headers },
      { source: "/auth/confirm", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
