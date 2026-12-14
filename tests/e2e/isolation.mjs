import assert from "node:assert/strict";

async function read(result) {
  const { data, error } = await result;
  if (error) throw error;
  return data;
}

async function saveReport({ client, user }, title) {
  return read(client.from("resume_analyses").insert({
    user_id: user.id, role_title: title, resume_text: "Synthetic resume for " + title,
    job_description: "Synthetic job description for " + title,
    match_score: 76, summary: "Synthetic isolation check for " + title,
  }).select("id, role_title").single());
}

async function confirmDeletion(page, expectedEmail, typedEmail) {
  const form = page.locator(".account-delete-form");
  const email = await form.locator('label[for="delete-confirmation-email"] strong').innerText();
  assert.ok(email === expectedEmail, "Refusing to submit for any other account");
  await form.locator('[name="confirmation"]').fill("DELETE");
  await form.locator('[name="confirmationEmail"]').fill(typedEmail);
  await form.locator('button[type="submit"]').click();
}

export async function testIsolation({ page, origin, account, other }) {
  assert.notEqual(account.user.id, other.user.id);
  const a = await saveReport(account, "Synthetic analyst A");
  const b = await saveReport(other, "Synthetic designer B");
  const visible = client => read(client.from("resume_analyses").select("id").in("id", [a.id, b.id]));
  assert.deepEqual(await visible(account.client), [{ id: a.id }]);
  assert.deepEqual(await visible(other.client), [{ id: b.id }]);

  await page.goto(origin + "/reports/" + a.id);
  await page.getByText(a.role_title, { exact: false }).first().waitFor();
  await page.goto(origin + "/reports/" + b.id);
  // A streamed Next.js notFound response can carry HTTP 200.
  await page.getByRole("heading", { name: "404", exact: true }).waitFor();
  assert.ok(!(await page.locator("body").innerText()).includes(b.role_title));
  const exported = await page.request.get(origin + "/api/history/export");
  assert.equal(exported.status(), 200);
  assert.match(exported.headers()["cache-control"], /no-store/);
  const { reports } = await exported.json();
  assert.equal(reports.length, 1);
  assert.equal(reports[0].id, a.id);
  console.log("PASS Separate report visibility, direct report page and private JSON export");

  const [used] = await read(account.client.rpc("consume_analysis_quota"));
  assert.ok(used.allowed && used.analyses_used === 1 && used.quota_limit === 5);
  const [untouched] = await read(other.client.rpc("get_analysis_usage"));
  assert.ok(untouched.analyses_used === 0 && untouched.quota_limit === 5);
  console.log("PASS Separate Free quota counters");

  await page.goto(origin + "/settings");
  await confirmDeletion(page, account.user.email, other.user.email);
  await page.waitForURL(origin + "/settings?delete=confirm");
  await page.locator(".account-danger-zone [role=alert]").waitFor();
  assert.deepEqual(await visible(account.client), [{ id: a.id }]);
  await confirmDeletion(page, account.user.email, account.user.email);
  await page.waitForURL(origin + "/login?message=account-deleted");
  await account.verifyDeletion();
  assert.equal((await page.request.get(origin + "/api/history/export")).status(), 401);
  assert.deepEqual(await visible(other.client), [{ id: b.id }]);
  console.log("PASS Wrong email rejected, deletion confirmed in Auth, signed out and other report preserved");
}
