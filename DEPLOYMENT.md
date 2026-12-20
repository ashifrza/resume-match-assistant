# Matchwise deployment

## Production

The public site is [matchwise-preview.vercel.app](https://matchwise-preview.vercel.app). Keep the source repository private and all payments in test mode.

1. Under [GitHub App settings](https://github.com/settings/installations), configure Vercel and add only `ashifrza/resume-match-assistant` to the existing selection. Preserve the other selections.
2. In [Vercel Git settings](https://vercel.com/ashifrzas-projects/matchwise-preview/settings/git), connect that repository to the existing project and confirm the production branch is `main`. Skip these steps when already linked.
3. In Production environment settings use `NEXT_PUBLIC_APP_URL=https://matchwise-preview.vercel.app`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Keep `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID` and `STRIPE_WEBHOOK_SECRET` on the server. Use the hosted test endpoint's signing secret for `/api/stripe/webhook`. Redeploy after configuration changes.
4. Push a commit to main and compare the deployment SHA with `git rev-parse HEAD`. For a failed release, promote the previous working deployment in Vercel, then revert the broken commit and push the fix.

### Optional Razorpay sandbox

First apply `20261216000000_add_razorpay_test_subscriptions.sql` after the earlier migrations. Configure a monthly INR 499 plan in test mode, enable subscription webhooks at `https://matchwise-preview.vercel.app/api/razorpay/webhook` and set the four Razorpay variables from `.env.example` together. Use a distinct signing secret of at least 16 characters. Without the sandbox settings the Razorpay option stays hidden and Stripe remains available.

## Current state

- The project uses Next.js App Router and has a `pnpm build` command.
- `.env.local` is ignored by Git. Keep it out of commits and never copy its values into chat, screenshots, or client-side `NEXT_PUBLIC_` variables.
- Supabase stores account data, resume text, job descriptions, reports, and subscription state. Confirm the project's privacy and retention choices before using real resumes.
- The app's Stripe Checkout and customer portal are test-mode only. Do not put live Stripe keys into this app.
- The report comparison was confirmed in the user's screenshot. Version navigation, JSON export, and account settings still need signed-in manual checks.
- Account deletion is irreversible. The current test subscription must be canceled and its status synced before the app will allow deletion. Do not use the delete flow as a deployment test.

## Preview environment

1. Sign in with `vercel login` and check the active account with `vercel whoami`. Select the intended team and a Next.js project. Confirm that [Vercel Authentication](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication) protects previews before adding credentials. Use `vercel deploy --dry --json` to inspect the source list. The [CLI upload rules](.vercelignore) exclude local environment files, build artifacts, tests and migration scripts.
2. Configure the following values in the Vercel **Preview** environment only. Use sensitive storage for server secrets and keep values out of shell arguments, screenshots and build logs.

   | Variable | Preview value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | The intended Supabase project's URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | That project's publishable key |
   | `NEXT_PUBLIC_APP_URL` | Leave unset for the generated Preview URL, or set to a stable protected HTTPS Preview alias |
   | `GEMINI_API_KEY` | A restricted development key with suitable quota |
   | `GEMINI_MODEL` | The model currently configured for this project |
   | `STRIPE_SECRET_KEY` | A Stripe test key beginning `sk_test_` |
   | `STRIPE_PRICE_ID` | A recurring Price ID from Stripe test mode |
   | `STRIPE_WEBHOOK_SECRET` | A signing secret for the Preview webhook endpoint |
   | `SUPABASE_SECRET_KEY` | The server-only Supabase secret key |

   Keep `SUPABASE_SECRET_KEY`, Gemini, and Stripe secrets server-side. Do not add them to variables prefixed with `NEXT_PUBLIC_`. Vercel applies environment variables to new deployments; redeploy after changing them. See [Vercel environment variables](https://vercel.com/docs/environment-variables).
3. Run `vercel deploy --environment preview` for the selected project. Check that the target says Preview, verify that a signed-out browser encounters deployment protection, then open the authenticated deployment. [Next configuration](next.config.ts) uses Vercel's [generated hostname](https://vercel.com/docs/environment-variables/system-environment-variables#vercel_url) at build time if the Preview URL is unset. Use the same origin throughout the browser session and for billing callbacks. A new deployment can change the generated hostname. Update the Supabase redirect allow list for that exact host or use a stable protected Preview alias. Preserve existing local redirects and the production Site URL. See [Supabase redirect URL configuration](https://supabase.com/docs/guides/auth/redirect-urls).
4. Verify all migrations in `supabase/migrations` on the target project. Apply [request limits](supabase/migrations/20261214000000_add_request_limits.sql) before deploying this version on Vercel. Other multi-instance hosts must set `RATE_LIMIT_STORE=supabase` server-side after applying the migration. Shared limits require the Supabase server secret. If the counter is unavailable the protected actions pause, and uploads return 503. Check a new test sign-in and an upload after deployment.
5. Before enabling hosted billing, verify a stable destination can accept signed Stripe requests without an interactive Vercel login. Keep the rest of the preview protected. Register the approved webhook URL in Stripe test mode and listen for `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`. Put that endpoint's `whsec_` value in the Preview environment and redeploy. Keep the local Stripe CLI signing secret on the development machine.
6. Enable the Stripe customer portal in test mode if validating **Manage subscription**. Use Stripe's test payment methods only. Stripe test and live keys and webhook signing secrets are separate; moving to live mode requires a separate review and is not supported by this code today. See [Stripe API keys](https://docs.stripe.com/keys).

## Authentication and recovery

1. In the production project's **Authentication → URL Configuration**, set **Site URL** to `https://matchwise-preview.vercel.app`, matching Vercel's `NEXT_PUBLIC_APP_URL`. Add all three full URLs to [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) and save. Keep localhost entries separate for development. A rejected callback can fall back to the Site URL before Matchwise receives the request.

   ```text
   https://matchwise-preview.vercel.app/auth/confirm?next=%2Fdashboard
   https://matchwise-preview.vercel.app/auth/confirm?next=%2Freset-password
   https://matchwise-preview.vercel.app/auth/confirm
   ```

   To check these destinations without sending email, use the target project's Supabase keys in `.env.local` and run the following from the repository root. This creates and removes one disposable account. A pass checks the redirect allow list only. Always request a fresh email after correcting settings.

   ```sh
   node --env-file=.env.local tests/e2e/auth-redirects.mjs
   ```

2. Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) with a verified sender before testing delivery outside the project team. Keep credentials in Supabase. Disable email link tracking that rewrites verification links. Check the project's email limits before repeating requests.

   For [Google sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), configure the audience and branding in Google Auth Platform and create a Web application client. Use the app origin above for Authorized JavaScript origins. For Authorized redirect URIs copy the exact Supabase callback shown in Authentication → Providers → Google (`https://<project-ref>.supabase.co/auth/v1/callback`). Save the client ID and secret only in that provider panel and enable Google. If the Google app is in testing, add test users. Verify with a new account and a returning user. The button appears automatically after the public provider settings refresh (about a minute). A successful Google login should return to the requested local page, including filters. A cancellation should return to sign-in.
3. With an approved test inbox, sign up, confirm, sign out and request one password reset. Open the newest message on the same device and browser profile. [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) needs the verifier saved when the request began. Confirm the final address has no code or token and sign in with the new password.
4. Filter callback URLs, query strings, cookies and authorization headers in hosting logs, analytics and error reporting. Matchwise disables Next.js development request logging locally.
5. Review the project's password change and session timeout settings with the owner. Verify recovery and reauthentication in staging before enabling additional requirements.

## Hosted browser test

Verify the deployment ID and exact Preview URL in the linked Matchwise project first. Use the same test Supabase project locally and on the Preview. Run the test from the repository root with the generated Preview URL as the only argument.

```powershell
node tests/e2e/hosted.mjs $PreviewUrl
```

Sign in to Vercel manually in the temporary Edge window. Leave Matchwise signed out. The runner waits up to ten minutes for the landing page, then checks response headers, access to private data, sign-in, dashboard usage, workspace pages at two widths and sign-out. It creates a temporary Supabase account and removes it on exit. Let cleanup finish.

Append `--one-analysis` to test synthetic file uploads, one live Gemini analysis, report storage, JSON export, A4 printing and History. This consumes provider quota and can incur a charge. The test leaves deployment protection enabled and does not create Stripe objects or send recovery emails.

## Manual acceptance checks

Run these in the user's own signed-in browser after Preview is configured. Do not share account passwords or secret values.

- Open an older saved report, follow its source and re-run links, and confirm the report lineage stays within that account.
- Download the History JSON export and confirm it contains only that account's reports. Treat the file as sensitive because it includes resume and job-description text.
- Open `/settings` and inspect export and account deletion instructions. Do not submit the deletion form during acceptance checks.
- Confirm signup or password-reset email links return to the Preview domain and complete the flow.
- Run a test checkout and wait for the hosted Stripe webhook to return HTTP 200. Refresh Billing and confirm the status comes from the webhook, then validate cancellation sync if needed.
- Check `/dashboard`, `/analyze`, `/history`, `/billing`, a saved report, and `/settings` at desktop and narrow viewport sizes.

## Server error monitoring

Matchwise emits one JSON line to the server's stderr stream for selected failures. Filter by `service = matchwise` and `alert = true` in a log destination. The [event catalog](src/lib/monitoring.ts) defines each severity. The [Next.js request error hook](https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation) also covers server rendering, route handlers, actions and proxy failures.

Each event has its own five-minute window per running instance. A critical event marks its first occurrence, an error marks its third and a warning marks its tenth. Repeats are sampled after the first three. Use the latest count in each window, never the sum of the sampled counts. Cold starts reset counters. For service-wide detection, aggregate events centrally across instances and alert separately on platform 5xx rates, failed Stripe deliveries and provider spending.

| Event | First check |
| --- | --- |
| `stripe.webhook`, `stripe.sync`, `billing.bind` | Inspect sandbox delivery status and Supabase availability. Retry a failed delivery after the cause is fixed. |
| `auth.email_limit`, `auth.recovery`, `auth.signup` | Check Supabase Auth delivery limits, SMTP health and provider errors. |
| `gemini.analysis`, `gemini.ocr`, `gemini.config` | Check model access, provider quota and service status. Use synthetic samples for reproduction. |
| `reports.save`, `limits.unavailable`, `quota.*` | Check database connectivity, migrations and service permissions. Avoid retrying an analysis until you know whether quota was reserved. |

For a local check, run `node --test tests/monitoring.test.mjs` and then `pnpm test:e2e --ocr` after a production build with the test environment. The latter checks a signature rejection and a simulated Gemini outage. No external notification destination is configured by the app. Before public launch, connect the host's log alerts to an operator and verify delivery with synthetic data. Check the host, framework and SDK output separately for sensitive data following [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html#data-to-exclude).

## Before a production launch

- Choose a production domain and set `NEXT_PUBLIC_APP_URL` to its HTTPS origin. Update Supabase Site URL and allowed redirects for that exact domain.
- Review privacy, retention, deletion, support, and terms for stored resume and job-description data.
- Configure production monitoring, quota limits, and billing ownership for Gemini, Supabase, Vercel, and Stripe.
- Decide whether this product will accept real payments. That requires implementing and reviewing a live Stripe path; replacing `sk_test_` with `sk_live_` will currently be rejected by the application.
- Run the project's production build and address any build or runtime errors before promoting a deployment.
