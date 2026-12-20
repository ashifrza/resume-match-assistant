 # Matchwise developer guide

Start with the [local setup](../README.md#run-it-on-your-pc). You can run a comparison with a development Supabase project and a Gemini key. Configure additional services only when you need the features below.

## Optional services

Keep private variables in `.env.local` for development. Restart `pnpm dev` after changing them. Vercel uses its own environment variables and needs a new deployment after changes.

| Feature | Configuration |
| --- | --- |
| Account deletion | Set `SUPABASE_SECRET_KEY` from the same Supabase project as the public URL. Cancel a linked subscription and wait for cancellation to sync before deleting an account. |
| Shared rate limits | Set `RATE_LIMIT_STORE=supabase` and `SUPABASE_SECRET_KEY`. Vercel uses shared limits automatically. Local development uses in-memory counters by default. |
| Stripe or Razorpay | Set `SUPABASE_SECRET_KEY` and the test credentials for the provider you want. You can enable both. |

The Supabase secret key permits administrative access. Keep it on the server. Use a separate development database so local tests and deletions cannot affect production accounts.

### Stripe test checkout

1. In the [Stripe Dashboard](https://dashboard.stripe.com/), create a recurring test price and enable the test customer portal. Set `STRIPE_SECRET_KEY` to the test key beginning with `sk_test_` and `STRIPE_PRICE_ID` to the recurring price ID.
2. In a second terminal, sign in to the [Stripe CLI](https://docs.stripe.com/stripe-cli) and leave the listener running.

   ```sh
   stripe login
   stripe listen --forward-to http://localhost:3000/api/stripe/webhook --events "customer.subscription.created,customer.subscription.updated,customer.subscription.deleted"
   ```

3. Set `STRIPE_WEBHOOK_SECRET` to the listener's signing secret. A hosted webhook has its own signing secret. Keep the two environments separate.
4. Restart the app, sign in, and open **Plan & billing**. Start Stripe test checkout with a [Stripe test card](https://docs.stripe.com/testing#cards). Check the new allowance after the signed event arrives. **Manage subscription** opens the test portal.

### Razorpay test checkout

1. Create a monthly **₹499 INR** plan in Razorpay Test Mode. The [server](../src/lib/billing/razorpay-test.ts) checks for 49,900 paise, a one-month interval, and the configured plan ID before creating a 12-cycle subscription.
2. Set `RAZORPAY_KEY_ID` to the `rzp_test_` key ID. Set `RAZORPAY_KEY_SECRET` and `RAZORPAY_PLAN_ID` from that same sandbox.
3. Register a reachable HTTPS endpoint ending in `/api/razorpay/webhook`. For local testing, use an HTTPS tunnel to the development server. Set a unique signing secret of at least 16 characters on the endpoint and in `RAZORPAY_WEBHOOK_SECRET`. Keep it distinct from the API key secret.
4. Enable the ten `subscription.*` events handled by the [event parser](../src/lib/billing/razorpay-test.ts). They cover authentication, activation, charges, updates, pending and halted payments, pauses, resumptions, completion, and cancellation.
5. Restart the app. Choose **Test with Razorpay** from a Free account, confirm the checkout shows **Test Mode**, and use [Razorpay's subscription test details](https://razorpay.com/docs/payments/subscriptions/test/). Return to billing to check the 50-request allowance. Cancel the test subscription to check that the limit returns to 5.

A checkout redirect alone never grants Pro. The server checks provider data against the account and plan. A scheduled Stripe cancellation can retain access through the eligible period. Matchwise's Razorpay cancellation takes effect immediately. Neither provider resets the current month's usage.

## Working with reports

- **Upload and OCR.** With fewer than 40 selectable characters in a PDF, the parser asks for consent. Cancel to keep the existing editor text. Confirm to send the full PDF to Gemini. OCR and the subsequent analysis each consume one request.
- **Rewrite resume.** Review up to six suggested edits. The [validator](../src/lib/ai/rewrite-edits.ts) checks source excerpts, numbers, and qualifiers. Select edits individually and download the revised TXT file. To score your revision, paste it into **Run again**.
- **Draft cover letter.** Expand **Resume lines used in the draft** to check cited excerpts. Review the English text and replace the signature placeholder. Edits stay on the current page and do not change the original report.
- **History and export.** Search by role or company and filter by status across saved items. History shows 20 items per page. The [JSON export](../src/app/api/history/export/route.ts) contains the full saved history, including resume and job text. Treat it as private data.
- **Report versions.** A report can link to its source and show up to eight direct reruns. Each rerun creates its own history item. Deleting a report does not refund a request.

## Request limits

The [short-term limits](../src/lib/security/rate-window.ts) apply separately from monthly quota and provider limits.

| Action | Window | Scope |
| --- | --- | --- |
| Sign in | 8 per 5 minutes | Normalized email |
| Sign up | 3 per 10 minutes | Normalized email |
| Password reset | 1 per minute | Normalized email |
| Combined auth forms on Vercel | 30 per minute | Client IP when available |
| Upload, including invalid files | 10 per minute | Account |
| Analysis, OCR, rewrite, and cover letter combined | 5 per minute | Account |
| Billing actions | 8 per minute | Account |

The app checks the short-term limit before reserving monthly quota. If the shared limiter is unavailable, protected actions pause until the counter can be checked.

## Browser and database tests

Run `pnpm test` for offline unit tests. For browser checks, install Chrome or set `$env:E2E_BROWSER = "msedge"` in PowerShell to use Edge.

Even the default [browser suite](../tests/e2e/run.mjs) exercises the Stripe routes. Configure the development Supabase URL, publishable key, and server secret, plus `NEXT_PUBLIC_APP_URL=http://localhost:3000`, `STRIPE_SECRET_KEY`, and `STRIPE_PRICE_ID`. The runner supplies its own temporary webhook signing secret.

```sh
pnpm build
pnpm test:e2e
```

The runner starts an isolated production server on a random loopback port. The default suite checks public pages, protected routes, theme persistence, and rejection of invalid webhook signatures. For a signed-in run, choose one mode. Allow the test to finish so it can remove its temporary accounts.

| Command | Coverage |
| --- | --- |
| `pnpm test:e2e --journey` | Synthetic AI responses, report versions, writing tools, exports, search, pagination, layout, and quota |
| `pnpm test:e2e --files` | TXT, DOCX, and PDF parsing, invalid uploads, and A4 output |
| `pnpm test:e2e --ocr` | Scanned PDF consent, cancellation, and simulated provider failure |
| `pnpm test:e2e --auth` | Signup, recovery, callback handling, and sessions using generated links |
| `pnpm test:e2e --isolation` | Two accounts, private reports, exports, quota separation, and deletion |
| `pnpm test:e2e --billing` | Stripe test checkout, webhook replay, portal, renewal, and cancellation. Configure the recurring test price and portal first. |
| `pnpm test:e2e --rewrite-live` or `pnpm test:e2e --letter-live` | One real Gemini request with a synthetic report |
| `pnpm test:e2e --live` | Two real Gemini requests for a report and linked revision. Configure the Stripe test price and portal first. |

Live Gemini checks can consume provider quota or incur charges. The billing suite creates Stripe sandbox objects. Razorpay's hosted card entry is a separate manual check. For optional layout diagnostics, set `E2E_SCREENSHOTS` to a private directory outside Git or `E2E_AXE_PATH` to a trusted local copy of `axe.min.js`.

Run [the SQL isolation suite](../tests/account-isolation.sql) only on a fresh disposable PostgreSQL cluster using a cluster administrator. It creates mock roles and an auth schema, runs the migrations, checks permissions and cascades, then rolls back. Keep it separate from the hosted Supabase SQL Editor.

```sh
psql -X -d matchwise_disposable -f tests/account-isolation.sql
```

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Another Next.js dev server is already running | Open the URL printed in the original terminal. To restart, stop that instance with Ctrl+C before running `pnpm dev` again. |
| The app sends you to `/setup` | Check the two public Supabase variables, the filename `.env.local`, and the folder where you started the server. |
| A confirmation or reset link fails | Request a fresh link and open it in the same browser profile that started the request. Verify the callback URLs in Supabase. If email is rate-limited, wait before retrying. |
| Usage is unavailable or saving a report fails | Confirm the app and SQL Editor point to the same project and all [migrations](../supabase/migrations) ran in order. |
| Gemini rejects the model | Verify the selected model supports structured responses and is enabled for the API key's project. Restart after changing the model. |
| Checkout is hidden or returns HTTP 403 | Check credentials, the webhook secret, and the exact origin. Use `http://localhost:3000` consistently for both the browser and the app configuration. |

For the production site, see [deployment and rollback](../DEPLOYMENT.md#production). With Edge installed, `node tests/e2e/production.mjs` runs read-only checks against the public URL.
