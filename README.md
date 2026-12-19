# Matchwise | Resume Match Assistant

[Open Matchwise](https://matchwise-preview.vercel.app) · [Deployments](https://vercel.com/ashifrzas-projects/matchwise-preview/deployments) · [Operations guide](DEPLOYMENT.md)

Compare a resume with a job description, review evidence and gaps, rewrite selected lines, draft a cover letter and compare saved versions. Sign in with Supabase. Checkout is test-only.

## Add a feature and redeploy

1. Use Node 24 and the pnpm version pinned in package.json. Run `pnpm install --frozen-lockfile`, copy `.env.example` to `.env.local` and fill in local settings. Never commit credentials.
2. Start with an up-to-date `main` branch. Run `pnpm dev` once. Edit pages in `src/app`, shared controls in `src/components` and provider code in `src/lib`. Add regression tests in `tests`.
3. For database changes, test a new migration under `supabase/migrations` and apply compatible schema changes before shipping the code. Git pushes do not migrate Supabase.
4. Run the checks below. Stage only the feature files, review the staged diff and commit.

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
git add -p
git diff --cached --stat
git commit -m "Describe the feature"
git push
```

Stage new files by name with `git add path/to/file` before committing. Vercel project `matchwise-preview` is connected to the private GitHub repository `ashifrza/resume-match-assistant`. Run `git push` on `main` to deploy to Production. Other branches get previews.

Check [Deployments](https://vercel.com/ashifrzas-projects/matchwise-preview/deployments) for the latest commit and a **Ready** status. Run `node tests/e2e/production.mjs` with Edge installed to check the public URL. If the Git connection is ever removed, follow the [reconnection steps](DEPLOYMENT.md#production).

The numbered sections below document the build history. For a fresh database, apply all migrations once in filename order.

## Run from VS Code

1. Open the cloned repository in VS Code.
2. Open **Terminal → New Terminal**.
3. If dependencies are missing, run `pnpm install`.
4. Run `pnpm dev` and open `http://localhost:3000`.

The dev script uses Next.js Webpack to avoid the Turbopack worker issue seen in this environment. Keep the terminal open while you use the app; press Ctrl+C to stop it.

## Connect Supabase

1. Create a Supabase project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. Copy `.env.example` to `.env.local` in this project folder.
3. In `.env.local`, fill `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from your project’s Connect dialog. Keep `.env.local` private; it is ignored by Git. Never put a service-role key in a `NEXT_PUBLIC_` variable.
4. In Supabase Auth URL settings, set the local Site URL to `http://localhost:3000` and allow `http://localhost:3000/**` as a redirect URL.
5. Restart `pnpm dev`, then open `/signup` to create an account. Confirm the email before signing in if email confirmation is enabled.

The app routes email confirmation and password reset through `/auth/confirm`. The `/setup` page repeats these steps if the Supabase environment values are missing.

## Step 3: Prepare the database

The starter migration is `supabase/migrations/20261027000000_create_resume_analyses.sql`. Open it in VS Code, copy its contents into **Supabase Dashboard → SQL Editor → New query**, and run it. The migration creates the saved-analysis table, grants only signed-in users the needed table operations, and adds row-level security policies so each user can access only their own rows. Anonymous users receive no table access.

This table stores the resume text and job description with each saved analysis. Use sample text while learning unless you are comfortable storing that personal information in your Supabase project. The migration creates the database structure; the app connects to it in the next steps.

## Step 4: Save private drafts

Before connecting AI, a signed-in user could explicitly save a draft. The history page reads saved rows from Supabase, where row-level security restricts each account to its own data. The AI step replaces the fixed preview with an actual model response and stores the report with the submitted resume and job description.

## Step 5: Run a Gemini AI comparison

The Analyze form sends the role, resume, and job description from a server action to Gemini using structured JSON output. `GEMINI_MODEL` selects the model and defaults to `gemini-3.5-flash-lite`. The server validates the returned fields, then saves the report and source text to the signed-in user's Supabase row. The Gemini key is read only from the server environment and is never sent to browser code.

1. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/app/api-keys) and make sure it is associated with a project that can use the Gemini API.
2. Add `GEMINI_API_KEY=your-key` to `.env.local` (edit the existing file; do not replace your Supabase values). Keep the key private and do not add a `NEXT_PUBLIC_` prefix.
3. Set `GEMINI_MODEL=gemini-3.5-flash-lite`, or use another model enabled for your project.
4. Restart `pnpm dev`, sign in, open `/analyze`, and click **Analyze and save report**.

The Gemini free tier has usage limits, and Google may use content submitted through the free tier to improve its products. Use sample text rather than a real resume while learning. The app also saves the submitted text in your Supabase project because it stores the completed analysis. Review [Gemini API pricing and data-use details](https://ai.google.dev/gemini-api/docs/pricing) before using real personal information or enabling paid usage.

## Step 6: Enforce an account usage limit

The Free plan allows five Gemini requests per signed-in account per UTC calendar month. Before calling Gemini, the server asks Supabase to reserve one request slot. The database performs this reservation atomically, so two parallel requests cannot both claim the last slot. Failed Gemini requests still count because the provider may have received or processed them. This quota limits this app's requests; it does not change the separate limits on your Google AI Studio project.

Run `supabase/migrations/20261028000000_add_monthly_analysis_quota.sql` in **Supabase Dashboard → SQL Editor → New query**, the same way as the previous migration. The app will then show current usage in the sidebar and dashboard, block a sixth request, and show the reset date. If the migration has not been run, AI requests fail closed rather than bypassing the limit.

## Step 7: Upload a resume file

On `/analyze`, choose a sample PDF, DOCX or TXT file up to 4 MB. The server parses it in memory without saving the original file. PDFs are limited to 10 pages and extracted resumes to 12,000 characters. Review the text in the editor before analyzing. If a PDF needs OCR, you can cancel and paste text or choose to send the entire PDF to Gemini.

## Step 8: Prepare plans and billing

The `/billing` page shows the active five-request Free allowance. Run `supabase/migrations/20261029000000_add_subscription_foundation.sql` in the Supabase SQL Editor to create a private subscription-status table. Signed-in users can read only their own subscription row; clients cannot write subscription state.

## Step 9: Try Stripe subscriptions safely

Matchwise uses Stripe **test mode** only. Checkout links a Stripe customer to the authenticated account before redirecting. An unfinished checkout leaves a Free row without a subscription ID. Opening Checkout again reuses the open session. Returning from Checkout alone never grants Pro.

The signed webhook retrieves current subscription details from Stripe. It requires the linked customer, the same account ID in subscription metadata, a single unit of the configured recurring test price and a period end. A different subscription can take over only after the previous one ends. The existing quota functions check status and expiry. A scheduled cancellation keeps access through the eligible paid period.

1. In the [Stripe Dashboard](https://dashboard.stripe.com), turn on **test mode**. Create a product such as `Matchwise Pro (Test)` with a recurring price. You choose the test amount; copy its `price_...` ID.
2. In `.env.local`, add the test secret key from Stripe (starts with `sk_test_`) and the Price ID:

   ```env
   STRIPE_SECRET_KEY=sk_test_your_test_key
   STRIPE_PRICE_ID=price_your_test_price
   ```

3. Install the [Stripe CLI](https://docs.stripe.com/stripe-cli), then open a **second VS Code terminal** and run this while the app is running:

   ```powershell
   stripe listen --forward-to http://localhost:3000/api/stripe/webhook --events "customer.subscription.created,customer.subscription.updated,customer.subscription.deleted"
   ```

   The CLI prints a webhook signing secret starting with `whsec_`. Add it as `STRIPE_WEBHOOK_SECRET` in `.env.local`.
4. In Supabase Project Settings → API Keys, copy the server-side secret key (starts with `sb_secret_`) into `.env.local` as `SUPABASE_SECRET_KEY`. It bypasses row-level security, so never prefix it with `NEXT_PUBLIC_`, expose it in browser code, or commit it. Supabase is moving from the older `service_role` key to secret keys.
5. Restart the Next.js dev server. On `/billing`, **Start test checkout** appears when the configuration is complete. Use Stripe's [test card](https://docs.stripe.com/testing#cards) `4242 4242 4242 4242`, any future expiry, and any CVC to simulate a successful payment.

To repeat the exercise, cancel the test subscription from the Stripe Dashboard while test mode is on. Live payments are not implemented.

## Step 10: Apply plan-based AI limits

Free accounts get five Gemini analyses per UTC month. An active or trialing Pro test subscription gets 50. The database checks the subscription status and period end on every usage read and atomic reservation; the Checkout return page alone does not grant Pro usage.

Run `supabase/migrations/20261204000000_add_plan_aware_analysis_quota.sql` in **Supabase Dashboard → SQL Editor → New query**. This updates the quota functions and allows the usage counter to hold up to 50. Refresh `/billing`; an active Pro test subscription should show `0 of 50 used`. If the migration has not been run, existing quota functions continue to enforce five requests.

## Step 11: Manage a test subscription

An account with a Stripe test subscription can open **Manage subscription** on `/billing`. This creates a Stripe-hosted customer portal session for that account's stored Stripe customer; the portal can update payment methods or cancel the test subscription. Enable the customer portal in the Stripe Dashboard while test mode is on before using the button. Subscription status and quota change only after Stripe sends the signed webhook event.

## Step 12: Delete saved comparisons

The History page lets a signed-in user delete one of their own saved comparisons after a browser confirmation. The action checks the authenticated account and relies on the existing row-level security delete policy; it removes the report, resume text, and job description. Deletion does not refund a Gemini request. No database migration is needed because the initial analysis migration already grants delete access only to authenticated users and restricts rows to their owner.

## Step 13: Extract text from scanned PDFs

If a PDF has fewer than 40 selectable characters, the first upload returns `needsOcr: true` without contacting Gemini or reserving monthly quota. Cancel, Escape and closing the dialog leave the resume unchanged. Choosing **Send PDF to Gemini** resubmits that file with `allowOcr=true`. The server validates it again, reserves one monthly request and sends the full document to Gemini for transcription. Both uploads count toward the upload rate limit. A failed Gemini call still uses the reserved request. Analyzing the edited text is a separate request. OCR uses `GEMINI_API_KEY` and `GEMINI_MODEL`. No database migration is needed.

## Step 14: Personalize the dashboard

The Overview page now reads the signed-in user's saved comparisons from Supabase and shows the total count, recent reports, latest match score and report insight. Monthly AI usage comes from the existing quota function. Row-level security keeps each account's reports private. No database migration is needed.

## Step 15: Export a report as PDF

An AI report can be saved as a PDF from its report page. Choose **Save as PDF**, then select **Save as PDF** as the browser's print destination. The print layout hides workspace navigation and formats the report for A4 paper. Drafts without an AI score do not show the export button.

## Step 16: Search comparison history

History can search saved comparisons by role or company and filter analyzed reports or drafts. The total saved count is shown alongside the current result count. No database migration is needed.

## Step 17: Browse all saved comparisons

History shows 20 reports per page and keeps search and status filters when moving between pages. Search and status filters run against the signed-in account's full history in Supabase, while row-level security continues to restrict the results to that account. No database migration is needed.

## Step 18: Keep workspace navigation responsive

Workspace routes show a lightweight loading skeleton while the server renders the next page. Dashboard, Analyze, Billing, History, and saved reports reuse the monthly usage result for the sidebar instead of requesting it twice. Independent account checks and page data reads start in parallel. These changes improve perceived response and avoid repeated database work; actual response time still depends on the development server and Supabase connection.

## Step 19: Reuse a saved comparison

From a saved report, **Run again** opens Analyze with that report's role, company, resume text, and job description filled in. The user can edit the fields before submitting; the result is saved as a separate history item.

## Step 20: Compare report versions

Each re-run links to its source report. Its report page compares the score and listed strengths and gaps with the source. These are differences in AI output, not proof of a change in ability. Apply `supabase/migrations/20261208000000_add_report_version_tracking.sql` in the Supabase SQL Editor to enable the link.

## Step 21: Navigate report versions

Report pages link back to their source and list up to eight direct re-runs. This lets a user follow the report lineage without returning to History. No additional migration is needed.

## Step 22: Export saved account data

History has a private JSON export containing all of the signed-in user's saved reports, report results, resume text, and job descriptions. The endpoint paginates database reads and still applies row-level security. The export file contains personal information and should be stored or shared carefully. No migration is needed.

## Step 23: Delete an account

Account settings lets a signed-in user permanently delete their Supabase account and saved app data after entering the exact confirmation phrase and their account email. Deletion requires the server-only `SUPABASE_SECRET_KEY`; the app first ends all active sessions. If a Stripe subscription is linked, the user must cancel it and wait for its status to sync as canceled before deletion. The existing foreign keys delete the user's reports and local subscription row; no migration is needed.

## AI resume rewrite

Open a completed report in History and choose **Rewrite resume**. The server retrieves your saved resume and job description for that report and sends them with the role and company to Gemini. One rewrite uses one monthly Gemini request, including attempts that fail at the provider or return no usable changes.

Review up to six suggested edits. The app checks that each excerpt appears once in the original and filters changes to numbers, unfamiliar words and some qualifiers. It also checks common English descriptions of ongoing work so “was building” stays distinct from “built”. Check the meaning yourself before selecting a change. No changes are selected by default.

Copy your revised text or download a TXT file before leaving. Edits live only in the current page. The saved report, original resume, score and report PDF remain unchanged. To score the revised text separately, copy it into **Run again** and submit a new analysis.

## AI cover letter

In History, open a completed report and choose **Draft cover letter**. Matchwise sends the saved resume, job description, role and company to Gemini. Each generation uses one monthly request, including provider failures and results with no usable evidence. Editing, copying and downloading the text use no additional requests.

The draft is in English. Expand **Resume lines used in the draft** to review the excerpts Gemini cited. The app checks excerpts against the resume, compares numeric claims and filters some names found only in the job post. These checks cannot verify every claim. Check the wording, replace the signature placeholder, then copy or download the TXT file before leaving. The app keeps edits in the current page only. The report PDF, saved score and account export stay unchanged.

## Request limits

These rolling windows apply to requests made through Matchwise. Supabase Auth and Gemini can also apply their own limits.

| Action | Limit | Applies to |
| --- | --- | --- |
| Sign in | 8 per 5 minutes | Normalized email |
| Sign up | 3 per 10 minutes | Normalized email |
| Request password reset | 1 per minute | Normalized email |
| All three auth forms combined on Vercel | 30 per minute | Platform-provided client IP, when available |
| Upload, including invalid files | 10 per minute | Signed-in account |
| Analysis, resume rewrite, cover letter and scanned PDF OCR combined | 5 per minute | Signed-in account |

Short-term blocks happen before reserving monthly quota. Uploads return HTTP 429 with `Retry-After` in seconds. Server actions use form errors. The Stripe webhook keeps its own signature verification.

Local runs use bounded process memory. Restarting the process resets those counters. For shared counters, apply the [request limits migration](supabase/migrations/20261214000000_add_request_limits.sql) and set `RATE_LIMIT_STORE=supabase` server-side. Vercel automatically uses shared counters. See [deployment requirements](DEPLOYMENT.md). Run the window tests with Node 24.

```sh
node --experimental-strip-types --test tests/rate-window.test.mjs
```

## Browser tests

Run these from the project root with Chrome installed. For Edge, set `$env:E2E_BROWSER = "msedge"` in PowerShell. Use the same local environment for build and test, with `NEXT_PUBLIC_APP_URL=http://localhost:3000`, the Supabase connection settings and a Stripe **test** key. The suite starts and stops its own production server on a random IPv4 loopback port.

```sh
pnpm build
pnpm test:e2e
```

The default run checks signed-out redirects, upload and export access, billing endpoints and rejection of an invalid Stripe webhook signature.

For signed-in tests, use a test Supabase project with all migrations applied and a server-only Supabase secret. Each run creates temporary accounts with synthetic data. Let it finish so the runner can remove its fixtures.

- `pnpm test:e2e --ocr` tests consent and cancellation on synthetic scanned PDFs. A local Gemini stub checks the submitted bytes and simulates a provider failure. The real quota counter uses two slots on the disposable test account only.
- `pnpm test:e2e --billing` checks Stripe sandbox Checkout, subscription updates, concurrent deliveries, customer portal, cancellation and a Test Clock renewal without calling Gemini. It uses two disposable Supabase accounts and consumes one temporary quota slot. Enable the sandbox billing portal first.
- `pnpm test:e2e --journey` tests the signed-in workflow without sending data to Gemini or creating Stripe objects. It uses synthetic AI responses with the real account, quota, upload and report code on a disposable Supabase account. It exercises two report versions, rewrite review, cover letter editing and failed generation, TXT download, PDF and JSON export, search, filtering, pagination, deletion and the Free limit. The layout check covers six workspace pages at 360, 820, 1440 and 1920 pixels in light and dark mode.

- `pnpm test:e2e --letter-live` sends a synthetic resume and job post to Gemini once through the local report page. It checks the returned evidence, monthly usage and original report on a disposable account. Provider quotas or charges may apply. Set `E2E_SCREENSHOTS` to a local folder for expanded desktop and mobile previews.

  For optional accessibility checks, set `E2E_AXE_PATH` to a trusted local copy of `axe.min.js` from axe-core. The test runs WCAG checks at 360 and 1440 pixels. Set `E2E_SCREENSHOTS` to a directory outside the repository to save mobile, tablet and desktop previews. Screenshots can contain the disposable account address.
- `pnpm test:e2e --files` checks login, TXT, DOCX and text PDF uploads, invalid files, and A4 print output from a sample report. It skips paid AI analysis and Stripe session creation.
- `pnpm test:e2e --auth` checks signup validation, confirmation, password recovery, used links, sign-in and sign-out. It generates links for a temporary account using Supabase Admin and sends no emails. Run `node --test tests/*.test.mjs` for offline redirect, PKCE, session and rate-limit checks.
- `pnpm test:e2e --isolation` uses two temporary Free accounts. It checks report visibility, direct URLs, private export, quota separation and deletion through Settings. It consumes one test quota slot without calling Gemini or creating Stripe objects.
- `pnpm test:e2e --rewrite-live` uses one real Gemini request on a synthetic report in a disposable test account. It checks that edits preserve numbers, qualifications and ongoing work, that skills found only in the job description stay out of the resume, and that the original report stays intact. Gemini usage or charges may apply. Set `E2E_SCREENSHOTS` to a local folder to review the suggested wording visually.
- `pnpm test:e2e --live` runs the upload checks and uses two real Gemini requests for a new report and a linked revision. It checks history, pagination, deletion, JSON export and the monthly quota. Configure a Gemini key and model, recurring Stripe test price and test billing portal. Provider quotas or Gemini charges may apply.

The billing test creates and expires a Stripe Checkout session, then uses a separate Stripe test subscription. It signs local webhook requests with a temporary secret, checks replay and cancellation, and removes the test customer. Stripe keeps sandbox event history. Hosted card entry, email delivery, live Gemini OCR accuracy and public webhook delivery are outside these tests.

### Database isolation tests

Run [the SQL suite](tests/account-isolation.sql) with a cluster administrator on a fresh disposable PostgreSQL cluster with no Supabase roles or auth schema. The script creates mock roles and identities, loads the six migrations, checks permissions and deletion cascades, then rolls back. Keep it separate from the hosted SQL Editor and application migrations.

```sh
psql -X -d matchwise_disposable -f tests/account-isolation.sql
```

## Routes

- `/` introduces the product. `/help` covers privacy, terms, test billing and contact.
- `/login`, `/signup`, `/forgot-password`, and `/reset-password` handle account access.
- `/dashboard`, `/analyze`, `/history`, `/reports/[id]`, `/billing`, and `/settings` require a verified Supabase session. A successful analysis opens its saved report page; History links back to each report.
- `/setup` explains how to connect Supabase.

## Current limits

Authentication flows are implemented, and local Supabase project values are in `.env.local`. The analysis, monthly-quota, subscription-foundation, and plan-aware-quota migrations must be run in the Supabase SQL Editor. Saved analysis records, History, and the personalized dashboard use Supabase. The Gemini call requires an API key in `.env.local`. Resume upload supports PDF, DOCX, and TXT files up to 4 MB; PDFs are limited to 10 pages, with Gemini OCR for scans. Free accounts have a five-request monthly quota; active Pro test subscriptions have a 50-request monthly quota. Stripe Checkout, webhook synchronization, and customer portal sessions work in test mode only; live payments are not implemented.

## Stack

Next.js App Router, React, TypeScript, Tailwind CSS 4, Supabase Auth, Supabase SSR cookie sessions, the Gemini API, and Stripe Billing in test mode.
