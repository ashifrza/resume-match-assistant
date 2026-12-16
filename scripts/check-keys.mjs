// Offline check. Never pass credential values as command arguments or print them.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

const baselineFile = ".env.rotation-baseline.json";
const rotation = ["GEMINI_API_KEY", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"];
const privateNames = [...rotation, "SUPABASE_SECRET_KEY"];
const publicNames = new Set([
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
]);

class CheckError extends Error {}

function requireCheck(ok, message) {
  if (!ok) throw new CheckError(message);
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function check() {
  const capture = process.argv[2] === "--baseline";
  requireCheck(process.argv.length === (capture ? 3 : 2), "Unexpected arguments.");
  for (const file of [".env.local", baselineFile]) {
    requireCheck(git("check-ignore", "--", file).trim() === file, "Local files must be Git-ignored.");
  }

  const source = readFileSync(".env.local", "utf8");
  const env = parseEnv(source);
  if (Object.keys(env).some(name => name.startsWith("RAZORPAY_") && env[name])) {
    requireCheck(/^rzp_test_[a-zA-Z0-9]+$/.test(env.RAZORPAY_KEY_ID ?? ""), "Expected a Razorpay test key ID.");
    requireCheck(/^plan_[a-zA-Z0-9]+$/.test(env.RAZORPAY_PLAN_ID ?? ""), "Expected a Razorpay plan ID.");
    privateNames.push("RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET");
  }
  for (const name of privateNames) {
    const value = env[name];
    const definitions = source.match(new RegExp("^\\s*(?:export\\s+)?" + name + "\\s*=", "gm"));
    requireCheck(definitions?.length === 1, name + " must be defined exactly once.");
    const minimum = name.startsWith("RAZORPAY_") ? 16 : 24;
    requireCheck(value?.length >= minimum && !/\s|replace_me|your_gemini/i.test(value), name + " looks invalid.");
  }
  requireCheck(env.STRIPE_SECRET_KEY.startsWith("sk_test_"), "Expected a Stripe test key.");
  requireCheck(env.STRIPE_WEBHOOK_SECRET.startsWith("whsec_"), "Unexpected webhook secret format.");
  requireCheck(env.SUPABASE_SECRET_KEY.startsWith("sb_secret_"), "Expected a server-only Supabase secret.");
  requireCheck(Object.keys(env).every(k => !k.startsWith("NEXT_PUBLIC_") || publicNames.has(k)),
    "Review unexpected NEXT_PUBLIC_ variables.");
  const secrets = privateNames.map(k => env[k]);
  requireCheck(new Set(secrets).size === secrets.length, "Private keys must be distinct.");
  const containsSecret = data => secrets.some(value => data.includes(value));
  for (const name of publicNames) {
    requireCheck(!containsSecret(env[name] ?? ""), "Private value in a public variable.");
  }

  const files = git("ls-files", "-z").split("\0").filter(Boolean);
  requireCheck(files.every(file => !containsSecret(readFileSync(file))), "Private value in tracked working files.");
  const assets = ".next/static";
  if (existsSync(assets)) {
    const entries = readdirSync(assets, { recursive: true, withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile()) {
        requireCheck(!containsSecret(readFileSync(join(entry.parentPath, entry.name))), "Private value in browser assets.");
      }
    }
    console.log("No current private values matched existing browser assets.");
  } else {
    console.log("Browser asset check skipped. Build first to include it.");
  }
  console.log("Local key format, public variables and tracked working files passed.");

  const hashes = Object.fromEntries(rotation.map(name =>
    [name, createHash("sha256").update(env[name]).digest("hex")]));
  if (capture) {
    requireCheck(!existsSync(baselineFile), "A local rotation baseline already exists.");
    writeFileSync(baselineFile, JSON.stringify(hashes), { flag: "wx", mode: 0o600 });
    console.log("Saved local fingerprints only. Rerun without --baseline after replacement.");
    return;
  }
  if (!existsSync(baselineFile)) {
    console.log("Rotation comparison skipped. No local baseline.");
    return;
  }
  const previous = JSON.parse(readFileSync(baselineFile, "utf8"));
  for (const name of rotation) {
    requireCheck(/^[a-f0-9]{64}$/.test(previous[name]), "Invalid rotation baseline.");
    const same = previous[name] === hashes[name];
    console.log(name, same ? "UNCHANGED" : "changed locally");
    if (same) process.exitCode = 1;
  }
  console.log("Confirm key validity and old-key retirement separately with each provider.");
}

try {
  check();
} catch (error) {
  // Restrict output to our own assertions. Parsing and system errors may contain file contents.
  console.error(error instanceof CheckError ? error.message : "Unable to complete local check. Check files and Git status.");
  process.exitCode = 1;
}
