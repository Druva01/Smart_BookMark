## Smart Bookmark

Smart Bookmark is a production-ready bookmark manager built with:

- **Next.js App Router (Next 14+)**
- **Supabase (Auth, Database, Realtime)**
- **Tailwind CSS v4**
- **TypeScript**

---

## Folder structure

```text
app/
  layout.tsx
  globals.css
  page.tsx                # redirects to /dashboard

  (auth)/
    login/
      page.tsx            # login page
      LoginButton.tsx     # Google OAuth button (client)

  (app)/
    dashboard/
      page.tsx            # dashboard (server)
      DashboardClient.tsx # dashboard UI + realtime (client)

  auth/
    callback/
      route.ts            # Supabase auth code exchange

lib/
  supabase.ts             # browser Supabase client
  supabaseClient.ts       # re-exports from supabase.ts
  supabaseServer.ts       # server Supabase client using cookies

.env.example              # required environment variables
```

---

## Environment variables

Create `.env.local` in the project root (or configure in Vercel) using `.env.example`:

```bash
cp .env.example .env.local
```

Required:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

These are the **Project URL** and **anon public key** from your Supabase project settings.

---

## Supabase setup

### 1. Create project

1. In the Supabase dashboard, create a new project.
2. Copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### 2. SQL: `bookmarks` table + RLS

Run this SQL in the Supabase SQL editor:

```sql
create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  title text not null,
  url text not null,
  created_at timestamptz not null default now()
);

alter table public.bookmarks enable row level security;

create policy "Users can view their own bookmarks"
  on public.bookmarks
  for select
  using (auth.uid() = user_id);

create policy "Users can insert their own bookmarks"
  on public.bookmarks
  for insert
  with check (auth.uid() = user_id);

create policy "Users can delete their own bookmarks"
  on public.bookmarks
  for delete
  using (auth.uid() = user_id);
```

This ensures:

- Each bookmark belongs to a `user_id`.
- Users can only select/insert/delete rows where `user_id = auth.uid()`.

### 3. Enable Realtime

1. In Supabase, go to **Database → Replication → Realtime**.
2. Enable Realtime for the `public.bookmarks` table.

The app subscribes to:

```ts
postgres_changes on schema "public", table "bookmarks"
```

so changes in one tab appear instantly in all tabs.

---

## Google OAuth setup

### 1. In Supabase

1. Go to **Authentication → Providers → Google**.
2. Copy the **Redirect URL** shown there (it will look like):

   ```text
   https://YOUR-PROJECT.supabase.co/auth/v1/callback
   ```

3. Keep this URL for the Google Cloud Console step below.

### 2. In Google Cloud Console

1. Go to **APIs & Services → Credentials**.
2. Create an **OAuth 2.0 Client ID (Web application)**.
3. Set:
   - **Authorized JavaScript origins**:
     - `http://localhost:3000`
     - Your production domain (e.g. `https://your-app.vercel.app`)
   - **Authorized redirect URIs**:
     - The Supabase callback URL from above, e.g.  
       `https://zifjkihyosdzkjxrnhnw.supabase.co/auth/v1/callback`
4. Copy the **Client ID** and **Client Secret**.

### 3. Back to Supabase (Google provider)

Paste the Google **Client ID** and **Client Secret** into:

- **Authentication → Providers → Google** in Supabase.

You do **not** need to add the callback URL to the Next.js app; the app only calls

```ts
supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: "<site>/auth/callback" } })
```

and Supabase + Google handle the rest.

---

## Local development

Install dependencies:

```bash
npm install
```

Start the dev server:

```bash
npm run dev
```

Visit:

- `http://localhost:3000/login` → login page
- `http://localhost:3000/dashboard` → dashboard (redirects to login if unauthenticated)

Session persists across refresh using Supabase auth cookies + client storage.

---

## Deployment to Vercel

1. Push this repository to GitHub.
2. In Vercel, **Import Project** from the repo.
3. In **Project Settings → Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Deploy.

No extra server configuration is required. The app:

- Uses App Router route handler at `/auth/callback` to exchange the OAuth code for a session.
- Uses `lib/supabaseServer.ts` for authenticated server components.
- Uses `lib/supabase.ts` for browser-side auth, database, and realtime.

---

## Architecture

### Server vs Client Separation

**Server (`dashboard/page.tsx`):**
- ONLY checks authentication using `createSupabaseServerClient()`
- Redirects unauthenticated users to `/login`
- Does NOT fetch bookmarks (RLS requires client-side auth context)

**Client (`DashboardClient.tsx`):**
- All database operations (fetch, insert, delete)
- Realtime subscription for live updates
- Explicit `user_id` in inserts: `await supabase.auth.getUser()` then `insert({ user_id: user.id, ... })`

This separation ensures:
- RLS policies work correctly (client has full auth context)
- No empty results from server-side queries
- Real-time updates work across tabs

---

## Problems faced + solutions

- **Problem:** Server-side bookmark fetching returns empty array due to RLS.  
  **Solution:** Move all database reads/writes to client-side. Server only checks auth and redirects. Client uses `getSupabaseBrowserClient()` which has full auth context, ensuring `auth.uid()` is available for RLS policies.

- **Problem:** Inserts failing silently or creating bookmarks without `user_id`.  
  **Solution:** Explicitly fetch user with `await supabase.auth.getUser()` and include `user_id: user.id` in insert payload. Do not rely on `default auth.uid()` alone.

- **Problem:** Google OAuth redirect mismatch (HTTP vs HTTPS, missing path).  
  **Solution:** Use the exact Supabase callback URL (`https://...supabase.co/auth/v1/callback`) as the only **Authorized redirect URI** in Google Cloud, and use `window.location.origin + "/auth/callback"` as `redirectTo` in the app.

- **Problem:** Session not available during SSR in App Router.  
  **Solution:** Use `@supabase/ssr`'s `createServerClient` in `lib/supabaseServer.ts` with `next/headers` cookies bridge, and exchange the authorization code inside `/app/auth/callback/route.ts`.

- **Problem:** Users seeing other users' bookmarks.  
  **Solution:** Enable RLS on `public.bookmarks` and add strict policies that always check `auth.uid() = user_id` for select/insert/delete.

- **Problem:** Realtime not firing.  
  **Solution:** Explicitly enable Realtime for the `bookmarks` table in Supabase, and subscribe in the client using a `postgres_changes` channel scoped to `schema: "public", table: "bookmarks"`. Call `fetchBookmarks()` on any change event to refresh the list.

