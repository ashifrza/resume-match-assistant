# Matchwise

**Compare your resume with a specific job description, revise the parts that need work, and see what changed.**

[Open Matchwise](https://matchwise-preview.vercel.app/) · [View a sample report](https://matchwise-preview.vercel.app/#sample-report) · [Run it on your PC](#run-it-on-your-pc) · [Developer guide](docs/DEVELOPMENT.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/matchwise-dark.png">
  <img src="docs/images/matchwise-light.png" alt="Matchwise sample report for a product analyst role. A 72 out of 100 score sits beside evidence for SQL analysis and reporting, with dashboard ownership and experimentation flagged for review." width="100%">
</picture>

## What I built

*Which lines in my resume actually support this application?* I built Matchwise to answer that question. A candidate might mention weekly SQL reports while the job asks for dashboard ownership. Matchwise highlights the reporting experience and flags dashboard ownership for the candidate to check.

| In the app | What you can do |
| --- | --- |
| **New analysis** | Paste a resume or upload a PDF, DOCX, or TXT file. Review the extracted text beside the job description before submitting. |
| **Match report** | Inspect a 0–100 score, supporting evidence, gaps, and suggested changes. Print an A4 report or save it as a PDF. |
| **Writing tools** | Accept individual resume edits, draft a cover letter, and inspect the resume excerpts behind it. Copy or download the text before leaving the page. |
| **Version comparison** | Choose **Run again**, edit the inputs, and compare scores, strengths, and gaps with the original report. Both versions stay in History. |
| **Workspace** | Track monthly usage, find reports by role or company, export history as JSON, or delete saved data. Choose light, dark, or system appearance. |

The score estimates how closely the submitted text supports the job requirements. AI output can vary across runs. Review every suggested claim before using it in an application.

## How it works

```mermaid
flowchart LR
    UI["Browser"] -->|"Resume and job post"| App["Next.js server"]
    App <-->|"Session and identity"| Auth["Supabase Auth"]
    App <-->|"Reserve quota and save reports"| DB[("Supabase Postgres")]
    App <-->|"Text and structured feedback"| AI["Gemini"]
    App -->|"Saved report"| UI
    Pay["Stripe or Razorpay · test mode"] -->|"Signed webhooks"| App
```

1. **Read the resume.** The server extracts text in memory. A scanned PDF needs explicit permission before Matchwise sends the entire file to Gemini for optical character recognition (OCR).
2. **Check access and usage.** The server verifies the signed-in user. Postgres reserves a request atomically so simultaneous submissions cannot both use the last slot.
3. **Analyze and save.** Gemini returns structured feedback. The server validates it and stores the submitted text and report together. Row-level security limits access to the account that owns the report.
4. **Revise and compare.** Writing tools leave the original report intact. A new analysis started with **Run again** links back to its source.

**Data and limits.** Matchwise stores the submitted text in Supabase and discards the uploaded file after processing. Files can be up to 4 MB, PDFs up to 10 pages, and each text input must contain 40–12,000 characters. Use fictional data for testing. Review the [privacy note](https://matchwise-preview.vercel.app/help#privacy) before submitting personal information.

Free accounts get **5 AI requests** per UTC calendar month. An eligible Pro test subscription raises that limit to **50**. Analysis, OCR, a rewrite, and a cover letter each use one request. A provider failure can still consume a reserved request. Both payment gateways run in test mode. No real payments are collected.

## Run it on your PC

The [hosted app](https://matchwise-preview.vercel.app/) runs on Vercel and works even when your PC is off. For development, your browser connects to a Next.js server running on your PC at `localhost:3000`. That server uses the internet to reach Supabase and Gemini.

Editing code locally leaves the deployed site unchanged. Database changes are different. If two copies of Matchwise use the same Supabase project, they share accounts and reports.

### 1. Get the code

Use [Git](https://git-scm.com/downloads), [Node.js 24](https://nodejs.org/en/download), and pnpm 11.25.0, the version pinned in [package.json](package.json). The repository is private, so sign in to GitHub with an account that has access. If you already have the project open in VS Code, skip the clone and open **Terminal → New Terminal** in the project folder.

```sh
git clone https://github.com/ashifrza/resume-match-assistant.git
cd resume-match-assistant
```

Check your tools and install the locked dependencies. If pnpm is missing, run `npm install --global pnpm@11.25.0` first.

```sh
node --version
pnpm --version
pnpm install --frozen-lockfile
```

### 2. Connect a development database

1. Create a separate development project in [Supabase](https://supabase.com/dashboard).
2. On a fresh project, open **SQL Editor → New query**. Run each SQL file in [supabase/migrations](supabase/migrations) once, in ascending filename order. Run all seven, including billing migrations, even if checkout will stay disabled.
3. In **Authentication → URL Configuration**, set the development Site URL to `http://localhost:3000`. Add both redirect URLs below for signup and password recovery.

```text
http://localhost:3000/auth/confirm?next=%2Fdashboard
http://localhost:3000/auth/confirm?next=%2Freset-password
```

### 3. Configure your local environment

In PowerShell, create the local file only if it does not already exist.

```powershell
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

On macOS or Linux, use `cp -n .env.example .env.local`. Open `.env.local` in your editor and replace the placeholders from [.env.example](.env.example).

| Variable | Local value |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL from the Supabase Connect dialog |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key from the same project |
| `GEMINI_API_KEY` | Server key from [Google AI Studio](https://aistudio.google.com/app/api-keys) |
| `GEMINI_MODEL` | The app defaults to `gemini-3.5-flash-lite`. Choose a model your project can access that supports structured output. |

For a first comparison, clear the placeholder values for `SUPABASE_SECRET_KEY`, `STRIPE_*`, and `RAZORPAY_*`. [Optional setup](docs/DEVELOPMENT.md#optional-services) covers test billing, shared rate limits, and account deletion. Keep server keys out of `NEXT_PUBLIC_*` variables and never commit `.env.local`.

### 4. Start Matchwise

```sh
pnpm dev
```

Open [localhost:3000](http://localhost:3000), create an account, and confirm your email if prompted. Keep the terminal running. Press **Ctrl+C** to stop the server and restart it after changing `.env.local`.

### Try your first comparison

Open **New analysis** and use these fictional inputs. This check uses one Gemini request.

| Field | Example |
| --- | --- |
| Role | Product Analyst |
| Resume | I joined sales and customer records in SQL and sent weekly revenue reports to regional managers. |
| Job description | Build weekly SQL reports, own a sales dashboard, and design experiments to measure conversion. |

Select **Analyze and save report**. Check whether the report recognizes the SQL work and identifies the missing evidence for experiments. Open **History** to confirm it was saved. The exact score may vary.

## Develop and deploy

| Area | Implementation |
| --- | --- |
| Interface | [App Router pages](src/app) and [React components](src/components) built with Next.js 16, React 19, TypeScript, Tailwind CSS 4, and Radix UI |
| AI and parsing | [Gemini analysis and writing tools](src/lib/ai), [PDF, DOCX, and TXT extraction](src/app/api/resume/parse/route.ts) |
| Accounts and storage | [Supabase clients](src/lib/supabase), [SQL migrations](supabase/migrations), [usage limits](src/lib/usage) |
| Billing | [Stripe and Razorpay integrations](src/lib/billing) and [API routes](src/app/api) |

Add a regression test in [tests](tests) alongside a feature change. Run these checks from the repository root.

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

From an up-to-date `main` branch, stage tracked changes with `git add -p` and add new files by name. Pushing to `main` triggers the connected Vercel production deployment. Other branches get previews. Apply any compatible database migrations separately before deploying code that depends on them.

```sh
git diff --cached --stat
git diff --cached
git commit -m "Describe the change"
git push origin main
```

See the [developer guide](docs/DEVELOPMENT.md) for troubleshooting, sandbox billing, and browser tests. The [deployment guide](DEPLOYMENT.md) covers hosted configuration, release checks, and rollback.
