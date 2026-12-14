# Matchwise security and production readiness

Initial review on 14 December 2026 at `7b9cbcc` · Local follow-up on 15 December 2026

**Hold public launch and real resume processing.** Keep development on synthetic data. Resolve exposed credentials before a shared preview. Keep real payments disabled.

The initial review covered the repository, local configuration, a local production build, Supabase public Auth settings and dependency advisories. The table records the initial findings. The dated follow-ups below track subsequent fixes and tests, including a protected Vercel Preview.

## Initial release decisions

| Priority | Evidence | What closes the item |
| --- | --- | --- |
| Immediate · Credentials | Earlier screenshots exposed a Gemini key, Stripe test secret and local webhook signing secret. Their retirement is unverified. The Supabase value shown in the server field was a publishable key. | Check provider key history and recent usage. Replace any still-active exposed credentials and retire old values. Confirm a new local signing secret with Stripe. Keep hosted endpoint secrets separate. Rotate the privileged Supabase key if it was exposed elsewhere. Record status and dates only. See [Google key guidance](https://ai.google.dev/gemini-api/docs/api-key), [Stripe key guidance](https://docs.stripe.com/keys-best-practices) and [webhook signing](https://docs.stripe.com/webhooks). |
| Before a shared build · Tooling | The full audit reported one critical, two high and two moderate advisories in development dependencies. The production-only audit reported zero. | Update the affected tooling on a separate branch, review lockfile changes and rerun both audits, typecheck, lint and build. Avoid forcing a major transitive upgrade without compatibility checks. |
| Before real resumes · Privacy | [Scanned PDF processing](src/app/api/resume/parse/route.ts) can send the whole file to Gemini during upload, before Analyze. [Analysis](src/app/analyze/actions.ts) sends text to Gemini and saves resume text, job description and results in Supabase. [History export](src/app/api/history/export/route.ts) includes private content. | Confirm the applicable [Gemini terms](https://ai.google.dev/gemini-api/terms), including billing classification, user age and region. Where unpaid data terms apply, exclude personal and confidential inputs. Explain OCR before upload, what leaves the app, retention, backups, export and deletion. Verify deletion with synthetic records. |
| Before public access · Data isolation | The five [migrations](supabase/migrations) define owner-scoped access. Actual hosted policies and grants were not inspected. | Compare applied migrations, grants, functions and [row-level security policies](https://supabase.com/docs/guides/database/postgres/row-level-security) with source. Run staged checks with two synthetic accounts. Each should see, export, link and delete only its own reports. Verify usage and subscription writes stay restricted. |
| Before public access · Account recovery | Public Auth settings showed email enabled, signup enabled, automatic email confirmation off and anonymous sign-in off. Earlier logs showed reset email throttling and a missing PKCE verifier. | Configure the intended HTTPS origin and exact callback URLs. Verify [production SMTP](https://supabase.com/docs/guides/auth/auth-smtp), signup, recovery and sign-out on staging. Test the same browser profile and ensure a clear recovery message when verification cannot finish. Keep callback parameters out of logs. |
| Before public access · Operations | Local pages lacked explicit browser security policies. Hosted controls, alerts, backups and recovery are unverified. | Complete the hosting checks below. Assign an owner for alerts and rollback. |
| Before charging · Stripe | [Stripe client](src/lib/billing/stripe.ts) enforces test keys. The [webhook](src/app/api/stripe/webhook/route.ts) verifies the signature and retrieves subscription state. It records the price and assigns Pro without comparing it to the configured Pro price. | Keep sandbox mode. Before live billing, validate the expected product, price, environment and account binding. Define how overlapping subscriptions are handled. Verify checkout, renewal, cancellation, duplicate events and plan limits through the hosted sandbox endpoint. |

## Evidence collected

- Git ignores `.env.local`. Only `.env.example` was tracked among env files. Four current private values had zero exact matches across 91 tracked files and 64 files under the existing `.next/static`. A targeted local history scan found no matches in the checked text paths. These checks cannot establish that earlier keys were revoked or exclude leaks in other copies, logs or screenshots.
- The local app origin is localhost. Supabase uses HTTPS and separate publishable and server credentials. The local Stripe key is a test key. No hosted variables were inspected.
- [Account checks](src/lib/auth/require-user.ts) use verified claims. [Account deletion](src/app/settings/actions.ts) checks the account, confirmation and subscription state. Consider recent reauthentication before permanent deletion.
- [Quota functions](supabase/migrations/20261204000000_add_plan_aware_analysis_quota.sql) use the signed-in account and an atomic monthly counter. The source defines 5 Free or 50 qualifying Pro requests per UTC month. The [version trigger](supabase/migrations/20261208000000_add_report_version_tracking.sql) checks common ownership.
- In a signed-out local production run, `/`, `/login` and `/setup` returned 200. The dashboard response streamed a login redirect with HTTP 200 and private, no-store caching. History export returned 401. The successful export code sets private, no-store and nosniff. No signed-in customer records were accessed for this review.

### Step 10 · Protected Vercel Preview · 15 December 2026

The [hosted browser test](tests/e2e/hosted.mjs) passed on Preview `p33jh92fg` after manual Vercel authentication. Ordinary unauthenticated requests to 11 pages and five API routes redirected to Vercel authentication with HSTS. Inside that boundary, a signed-out Matchwise visitor was redirected from the dashboard to login and received HTTP 401 on private export. The login page returned HSTS, denied framing and set a CSP with `frame-ancestors 'none'`.

The temporary account signed in with zero of five requests used. History, Billing, Settings and Analyze returned private or no-store responses without horizontal page overflow at 360 and 1340 pixels. Text PDF, DOCX and TXT uploads succeeded. Unsupported CSV, empty TXT and oversized TXT were rejected without consuming quota.

One synthetic Gemini analysis used one temporary quota slot. The saved report survived reload, appeared in History and matched the private JSON export. The print check produced a two-page A4 PDF with navigation hidden. After sign-out, private export returned HTTP 401 again. Both temporary test accounts were removed, including the account from the initial interrupted browser test.

Hosted checkout, Stripe event delivery, real email delivery, scanned PDF recognition and full production traffic remain untested. The Preview webhook route redirects anonymous requests to Vercel authentication. Keep hosted checkout disabled until a dedicated test webhook destination and matching signing secret are verified.

### Step 9 · Local production testing · 15 December 2026

Typecheck, lint, production build, all 20 unit tests and both dependency audits passed. The key checker found no current private values in the browser assets. Provider-side retirement of older credentials needs separate evidence.

The six [browser suites](tests/e2e/run.mjs) passed using disposable Supabase accounts. Coverage included account recovery, private data isolation, uploads, OCR consent, quota enforcement, saved report comparison, A4 output, Stripe sandbox renewal and cancellation. The tests also checked local security headers, invalid webhook signatures and monitoring. Signed-out navigation no longer records a quota failure. After the final sidebar CSS change, the signed-in journey and layout checks passed again.

The [layout checks](tests/e2e/layouts.mjs) covered 48 signed-in page variants across four widths and two themes. Automated accessibility scans found no violations in the rules checked on 20 public and 24 signed-in variants. The History table intentionally scrolls horizontally on narrow screens.

| Chrome Lighthouse profile | Performance (three runs) | Median performance | Median accessibility | Median LCP |
| --- | --- | --- | --- | --- |
| Home, mobile | 99, 100, 98 | 99 | 100 | 1.24 s |
| Home, desktop | 100, 100, 100 | 100 | 100 | 0.30 s |
| Sign in, mobile | 99, 99, 100 | 99 | 100 | 1.07 s |
| Sign in, desktop | 100, 100, 100 | 100 | 100 | 0.30 s |

An earlier mobile home run scored 69 with a Lighthouse CPU benchmark index of 737. The final mobile home runs reported indices of 2478 to 2613. Repeat on a hosted preview and a physical phone before drawing conclusions about performance. These tests used simulated Gemini responses, generated recovery links and local webhook fixtures. Live AI quality, actual mail delivery, hosted card entry and the public webhook remain unverified.

### Application error monitoring · 14 December 2026

- The [server logger](src/lib/monitoring.ts) accepts a fixed event name and an optional numeric status. It emits severity, timestamp, a per-instance count and an alert flag. It does not serialize exceptions, headers, request paths, provider messages or form values. The [request error hook](src/instrumentation.ts) records the failure category only. Local incoming request logs are disabled.
- [Monitoring tests](tests/monitoring.test.mjs) checked field rejection, burst suppression, window resets and log writer failures. A local production browser run detected a rejected Stripe signature and simulated Gemini OCR 503 with no private test marker in server stderr. The compiled hook also passed a synthetic error, callback path and cookie check.
- [Hosting follow-up](DEPLOYMENT.md#server-error-monitoring) remains open. Verify platform and SDK log filtering, central alert routing and delivery, retention and provider cost alerts. A process-local flag alone cannot notify an operator or detect all distributed failures.

### Stripe sandbox follow-up · 14 December 2026

- [Checkout](src/app/api/billing/checkout/route.ts) binds the customer ID to a signed-in user before opening a session. The [webhook](src/app/api/stripe/webhook/route.ts) only updates an existing customer binding. [Subscription checks](src/lib/billing/subscription.ts) verify account metadata, test mode, one recurring price, quantity and period. A price change away from Pro removes access on the next sync.
- Duplicate deliveries retrieve current Stripe state and skip equivalent writes. A competing update must match the stored row version or retry with fresh state. A linked subscription takes precedence until canceled or expired. Investigate overlapping subscriptions in Stripe before changing a binding.
- Unit tests cover wrong prices, ownership, status and replacement. The [browser suite](tests/e2e/billing.mjs) passed against a local production build with signed local deliveries, Stripe sandbox objects and temporary Supabase accounts. It verified Checkout reuse, duplicate delivery, portal creation, account mismatch, scheduled and immediate cancellation, delayed events and renewal with preserved usage.
- Before sharing a build, reconcile any pre-existing subscriptions against the configured test price and customer. This code does not retroactively revalidate old rows. Start new checkout sessions for unbound accounts. Hosted card entry and public event delivery remain unverified. Keep live payments disabled.

### Scanned PDF consent · 14 December 2026

- The [upload handler](src/app/api/resume/parse/route.ts) checks the file on the app server. If it needs OCR, the [analysis form](src/components/analysis-form.tsx) asks before sending the entire PDF to Gemini. Consent applies to that upload only. Pasting text remains an option.
- The [browser test](tests/e2e/ocr.mjs) uses a synthetic scan, a local Gemini substitute and a temporary Supabase account. It checks cancellation, the approved PDF's byte digest, monthly usage and preservation of the draft after an OCR failure.
- This test covers the handoff to Gemini. It does not measure real OCR accuracy or establish retention, backup deletion or the Gemini project's billing classification. Continue testing with synthetic data.

### Authentication and recovery follow-up · 14 December 2026

The project dashboard showed email signup and confirmation enabled, anonymous login disabled, and an email OTP lifetime of 3,600 seconds. Refresh token reuse detection was on with a ten-second reuse interval. Both the absolute session time limit and inactivity timeout were unset. Secure password change and the current-password requirement were off. The reset form accepts an authenticated session, so review provider-side reauthentication before launch.

The [callback](src/app/auth/confirm/route.ts) now keeps redirects on the browser's original host and returns private, non-cacheable responses with no referrer. The app distinguishes missing PKCE verification, expired reset links and provider email limits. The [browser test](tests/e2e/auth.mjs) used a temporary account on the configured Supabase project, with links generated via the Admin API. Signup confirmation, password reset, rejection of a used link, sign-out, new-password login and protected routes after cookie removal passed. The account was removed. The [offline tests](tests/auth-session.test.mjs) simulated a rejected refresh and a same-profile PKCE exchange.

**Email delivery is still a release blocker.** Custom SMTP was off, the Site URL was localhost and the additional redirect list was empty. No emails were sent and no dashboard settings were changed. Complete the [deployment checks](DEPLOYMENT.md#authentication-and-recovery) on the intended HTTPS origin, including inbox delivery and a real PKCE round trip.

### Account isolation follow-up · 14 December 2026

The configured Supabase project's read-only catalog check found RLS enabled on all four application tables. Anonymous clients had no table access. Authenticated clients could select, insert and delete their own reports and read their own subscription. They had no direct table access to usage or request windows. The quota functions were available to signed-in users. The request limiter and version trigger functions denied direct execution by both client roles. All three user foreign keys specified cascading deletion.

The [browser suite](tests/e2e/isolation.mjs) ran against a local production build and that project using two temporary Free accounts. Each client saw its own report. Opening the other report showed a 404 page, and the export contained only the signed-in account's report. Consuming one quota slot left the other counter at zero. Settings rejected the wrong confirmation email. With the correct email, Auth confirmed deletion, export returned 401 and the second report remained readable. Both test accounts were removed.

The [disposable PostgreSQL suite](tests/account-isolation.sql) checked cross-account deletion, ownership on insert and revision links, a synthetic Pro allowance, Free quota exhaustion and cascading deletion. Those checks used mock identities locally. Run them again when migrations change and repeat the hosted permissions check for each deployment target. Active Stripe cancellation and recovery email delivery were outside this run.

### Dependency follow-up · 14 December 2026

The five tooling advisories below are resolved in [pnpm-lock.yaml](pnpm-lock.yaml). ESLint now resolves cross-spawn 7.1.2. Updating typescript-eslint to 8.75.0 brought in minimatch 11.0.12 within the parser's supported range. Direct dependencies and overrides are unchanged.

After a frozen install, `pnpm audit` and `pnpm audit --prod` each reported zero known vulnerabilities. Typecheck, lint and the production build passed. [ESLint 9 has reached end of life](https://eslint.org/version-support/). Review plugin compatibility before upgrading ESLint to a supported major version.

### Original dependency snapshot

The registry audit and `pnpm why` traced the findings to [development tooling](package.json). Counts refer to advisories, not distinct packages. These are the audit's reported fix ranges, not tested upgrades.

| Dependency path | Reported advisories | Version covering all listed fixes |
| --- | --- | --- |
| ESLint → cross-spawn 7.0.6 | [Critical](https://github.com/advisories/GHSA-ghv9-86vm-4v8m), [high](https://github.com/advisories/GHSA-m6qr-m48x-3xhh), [high](https://github.com/advisories/GHSA-w3gc-668g-rf8f) | 7.1.1 or later |
| TypeScript ESLint → minimatch 10.2.6 | [Moderate](https://github.com/advisories/GHSA-g3hv-75wg-m249), [moderate](https://github.com/advisories/GHSA-c859-jr93-m5j4) | 11.0.8 or later |

## Hosting checks still required

1. Follow the [preview checklist](DEPLOYMENT.md) with separate environments, synthetic records and test keys. Verify HTTPS, access restrictions and rollback to a known build. Keep privileged secrets server-side.
2. Check actual edge responses against the [local header configuration](next.config.ts). Verify that the host preserves CSP, the framing policy, Referrer-Policy, Permissions-Policy and X-Content-Type-Options. Check HSTS on the HTTPS host, exercise theme startup and application flows, and confirm the CDN never shares private content.
3. Confirm burst and cost controls for auth, parsing, OCR and analysis. Existing 4 MiB, 10-page PDF and 12,000-character input limits and monthly AI quotas serve different purposes. Verify parser memory and time budgets and large history export behavior under expected load.
4. Test alerts for auth delivery failures, Gemini errors, spend, webhook failures and failed database writes. Redact credentials, callback query strings and resume content. Restore a backup in an isolated environment and document recovery time.

Reassess with dated evidence from the target environment. Keep secrets and personal data out of the evidence.
