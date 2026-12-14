import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const env = process.env;
const options = { auth: { persistSession: false, autoRefreshToken: false } };

export async function withAccount(run) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const admin = createClient(url, env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY, options);
  const client = createClient(url, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, options);
  const email = "matchwise-e2e-" + randomUUID() + "@example.com";
  const password = randomUUID() + "Aa9!";
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const user = created.data.user;
  assert.equal(user.email, email);
  let deletedInApp = false;
  async function verifyDeletion() {
    const { data, error } = await admin.auth.admin.getUserById(user.id);
    assert.equal(error?.status, 404, "Temporary account still exists or lookup failed");
    assert.equal(error.code, "user_not_found");
    assert.equal(data.user, null);
    deletedInApp = true;
  }
  try {
    const session = await client.auth.signInWithPassword({ email, password });
    if (session.error) throw session.error;
    assert.equal(session.data.user.id, user.id);
    await run({ client, user, password, verifyDeletion });
  } finally {
    // Only the UUID returned by this run's successful createUser may be removed.
    if (!deletedInApp) {
      const result = await admin.auth.admin.deleteUser(user.id);
      if (result.error) throw result.error;
    }
    console.log("CLEANUP temporary Supabase account and its data");
  }
}
