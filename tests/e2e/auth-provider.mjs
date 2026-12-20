// Only the isolated --auth server loads this fixture. Leave real email
// sessions alone, and never send synthetic codes or recovery emails.
const originalFetch = globalThis.fetch;
const origin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.origin === origin) {
    if (url.pathname === "/auth/v1/settings") return Response.json({ external: { google: true } });
    if (url.pathname === "/auth/v1/recover") {
      const redirect = url.searchParams.get("redirect_to");
      if (redirect !== "http://localhost:3000/auth/confirm?next=%2Freset-password") {
        return Response.json({ message: "Unexpected destination" }, { status: 400 });
      }
      return Response.json({});
    }
    if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "pkce") {
      const body = await new Request(input, init).json();
      if (!body.code_verifier || body.auth_code !== "fixture-code") {
        return Response.json({ message: "Unexpected exchange" }, { status: 400 });
      }
      return Response.json({
        access_token: "fixture", refresh_token: "fixture", expires_in: 3600, user: { id: "fixture" },
      });
    }
  }
  return originalFetch(input, init);
};
