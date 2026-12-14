# Deployment readiness

This is a preview deployment checklist for the current learning project. It does not authorize a public production launch or real payments. Stripe integration currently accepts only `sk_test_` keys.

## Current state

- The project uses Next.js App Router and has a `pnpm build` command.
- `.env.local` is ignored by Git. Keep it out of commits and never copy its values into chat, screenshots, or client-side `NEXT_PUBLIC_` variables.
- Supabase stores account data, resume text, job descriptions, reports, and subscription state. Confirm the project's privacy and retention choices before using real resumes.
- The app's Stripe Checkout and customer portal are test-mode only. Do not put live Stripe keys into this app.
- The report comparison was confirmed in the user's screenshot. Version navigation, JSON export, and account settings still need signed-in manual checks.
- Account deletion is irreversible. The current test subscription must be canceled and its status synced before the app will allow deletion. Do not use the delete flow as a deployment test.

## Preview environment

1. Create a Vercel Preview deployment from the repository and inspect its build output. Keep the deployment on a Preview URL while validating it. Vercel keeps Preview and Production environments separate, with separate environment variables; see [Vercel environments](https://vercel.com/docs/deployments/environments).
2. Add these variables to the Vercel **Preview** environment only:

   | Variable | Preview value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | The intended Supabase project's URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | That project's publishable key |
   | `NEXT_PUBLIC_APP_URL` | The exact HTTPS Preview URL being tested |
   | `GEMINI_API_KEY` | A restricted development key with suitable quota |
   | `GEMINI_MODEL` | The model currently configured for this project |
   | `STRIPE_SECRET_KEY` | A Stripe test key beginning `sk_test_` |
   | `STRIPE_PRICE_ID` | A recurring Price ID from Stripe test mode |
   | `STRIPE_WEBHOOK_SECRET` | A signing secret for the Preview webhook endpoint |
   | `SUPABASE_SECRET_KEY` | The server-only Supabase secret key |

   Keep `SUPABASE_SECRET_KEY`, Gemini, and Stripe secrets server-side. Do not add them to variables prefixed with `NEXT_PUBLIC_`. Vercel applies environment variables to new deployments; redeploy after changing them. See [Vercel environment variables](https://vercel.com/docs/environment-variables).
3. In Supabase Auth URL Configuration, set the Site URL to the intended application URL and allow the exact production callback path when a production domain exists. For Preview, allow the Preview URL's `/auth/confirm` callback and the project's local callback separately. Supabase recommends exact production redirect URLs and permits controlled wildcard patterns for preview deployments; see [Supabase redirect URL configuration](https://supabase.com/docs/guides/auth/redirect-urls).
4. Verify all migrations in `supabase/migrations` on the target project. Apply [request limits](supabase/migrations/20261214000000_add_request_limits.sql) before deploying this version on Vercel. Other multi-instance hosts must set `RATE_LIMIT_STORE=supabase` server-side after applying the migration. Shared limits require the Supabase server secret. If the counter is unavailable the protected actions pause, and uploads return 503. Check a new test sign-in and an upload after deployment.
5. For hosted test webhooks, register `https://<preview-host>/api/stripe/webhook` in Stripe test mode and listen for `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`. Put that endpoint's `whsec_` value in the Preview environment. A Stripe CLI listener that forwards to localhost is for local development and cannot receive events from a hosted Preview deployment.
6. Enable the Stripe customer portal in test mode if validating **Manage subscription**. Use Stripe's test payment methods only. Stripe test and live keys and webhook signing secrets are separate; moving to live mode requires a separate review and is not supported by this code today. See [Stripe API keys](https://docs.stripe.com/keys).

## Manual acceptance checks

Run these in the user's own signed-in browser after Preview is configured. Do not share account passwords or secret values.

- Open an older saved report, follow its source and re-run links, and confirm the report lineage stays within that account.
- Download the History JSON export and confirm it contains only that account's reports. Treat the file as sensitive because it includes resume and job-description text.
- Open `/settings` and inspect export and account deletion instructions. Do not submit the deletion form during acceptance checks.
- Confirm signup or password-reset email links return to the Preview domain and complete the flow.
- Run a test checkout and wait for the hosted Stripe webhook to return HTTP 200. Refresh Billing and confirm the status comes from the webhook, then validate cancellation sync if needed.
- Check `/dashboard`, `/analyze`, `/history`, `/billing`, a saved report, and `/settings` at desktop and narrow viewport sizes.

## Before a production launch

- Choose a production domain and set `NEXT_PUBLIC_APP_URL` to its HTTPS origin. Update Supabase Site URL and allowed redirects for that exact domain.
- Review privacy, retention, deletion, support, and terms for stored resume and job-description data.
- Configure production monitoring, quota limits, and billing ownership for Gemini, Supabase, Vercel, and Stripe.
- Decide whether this product will accept real payments. That requires implementing and reviewing a live Stripe path; replacing `sk_test_` with `sk_live_` will currently be rejected by the application.
- Run the project's production build and address any build or runtime errors before promoting a deployment.
