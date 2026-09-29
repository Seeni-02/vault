# Digital Vault

Digital Vault is a personal storage application built with React, TypeScript, Vite, Tailwind CSS, and Supabase. Users sign in with email and password; saved items are isolated by Supabase Row Level Security.

## Overview

The app uses Supabase as the source of truth for saved records. Each record's `vault_id` is the authenticated user's UUID, and database policies only permit that user to access their records.

## Features

- Create, view, edit, and delete items
- Search by title, content, tags, and content type
- Filter by content type
- Sort by newest, oldest, updated, and alphabetical order
- Copy original content to the clipboard
- Export the vault to JSON
- Import a previously exported vault backup
- Light and dark mode
- Responsive mobile and desktop layout
- Email/password sign-in and account creation

## Tech Stack

- React
- Vite
- TypeScript
- Tailwind CSS
- Supabase JavaScript client
- PostgreSQL via Supabase

## Installation

```bash
npm install
```

## Environment Variables

Create a `.env` file based on the example:

```bash
cp .env.example .env
```

Then set the values:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Important:

- Never expose the Supabase service-role key in the frontend.
- Only use the anonymous/public key inside the browser.
- Keep `.env` out of version control.

## Supabase Setup

1. Create a new Supabase project.
2. Open the SQL editor.
3. Run the SQL from `supabase/schema.sql`.
4. Confirm the table is named `vault_items`.
5. Set the app `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` values.
6. Enable the Email provider under Authentication > Providers.
7. If email confirmation is enabled, configure the site's URL and redirect URLs under Authentication > URL Configuration.

Before applying this schema to a project that already contains anonymous vault records, export those records from the app. After migration, the old anonymous rows will no longer be readable through the app; import the exported JSON after signing in to assign them to your account.

## Database Schema

```sql
create table if not exists public.vault_items (
  id uuid primary key default gen_random_uuid(),
  vault_id uuid not null,
  title text not null default '',
  content text not null default '',
  content_type text not null default 'Text',
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

## Row Level Security

The schema removes existing policies on `vault_items` before installing authenticated-user policies. Each policy checks that `vault_id` matches `auth.uid()`. Do not add permissive anonymous policies, because PostgreSQL combines permissive policies with OR semantics.

## Local Development

```bash
npm run dev
```

## Production Build

```bash
npm run build
npm run preview
```

## Deployment

This project is compatible with Vercel. Add the same environment variables to your Vercel project and deploy the app.

## Security Considerations

- Supabase Auth stores the user's session in the browser; only the public anon key belongs in the frontend.
- Local storage is not the primary database.
- Access to saved content is enforced by database policies tied to the authenticated user.

## Known Limitations

- Account recovery depends on the configured Supabase email provider and recovery settings.
- Existing records created by the anonymous version must be exported before migration and re-imported after signing in.

## Scripts

```bash
npm install
npm run dev
npm run build
npm run preview
```
