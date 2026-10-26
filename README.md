# Resume Match Assistant

A full-stack learning project that compares a resume with a specific job description. Step 1 created the sample-data interface. Step 2 adds Supabase email/password authentication and protects the workspace pages.

## Run from VS Code

1. Open this folder in VS Code: `C:\Users\ashif\Documents\Codex\2026-10-26\t\resume-match-assistant`.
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

## Routes

- `/` introduces the product.
- `/login`, `/signup`, `/forgot-password`, and `/reset-password` handle account access.
- `/dashboard`, `/analyze`, and `/history` require a verified Supabase session.
- `/setup` explains how to connect Supabase.

## Current limits

Authentication flows are implemented, but they still need your Supabase project values in `.env.local` before you can create an account. Analyses, history rows, and usage counts still use fictional sample data. There is no database schema, real AI call, enforced usage limit, or billing flow yet. Those are later steps. The analysis form still shows fixed sample feedback and does not send resume text to an AI service.

## Stack

Next.js App Router, React, TypeScript, Tailwind CSS 4, Supabase Auth, and Supabase SSR cookie sessions.
