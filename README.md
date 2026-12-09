# TaskFlow — Supabase Task Management App

A team task management application built with **React**, **TypeScript**, **Tailwind CSS**, and **Supabase** (Auth + PostgreSQL + Row Level Security).

## Features

- **Authentication (Supabase Auth)**: Email/password sign-up and sign-in. All task operations require an authenticated user.
- **Task Management**: Create, view, edit, and delete owned tasks with `title`, optional `description`, optional `due_date`, `status` (`To do`, `In progress`, `Done`), and `priority` (`Low`, `Medium`, `High`).
- **Filtering**: Filter tasks by status (`All`, `To do`, `In progress`, `Done`) and ownership (`All`, `My tasks`, `Shared with me`).
- **Task Sharing**: Task owners can invite another registered user by email and revoke sharing at any time.
- **Database-Enforced Access Control (PostgreSQL RLS + Triggers)**:
  - Unauthenticated requests cannot read or mutate any rows.
  - Private tasks are readable, editable, and deletable **only** by their owner (`owner_id = auth.uid()`).
  - Invited teammates can **view** shared tasks and **update only `status`**. Attempts to edit `title`, `description`, `due_date`, `priority`, delete the task, or manage `task_shares` are rejected at the PostgreSQL layer (`42501`), not just in the UI.
  - Registered user directory is not publicly enumerable; exact-email lookup happens via a `SECURITY DEFINER` RPC (`find_user_by_email`) restricted to `authenticated` users.

## Project Structure

```text
├── supabase/
│   └── schema.sql                # Tables, triggers, helper functions, and RLS policies
├── src/
│   ├── components/               # AuthForm, Dashboard, TaskCard, modals
│   ├── context/AuthContext.tsx   # Supabase session & auth state
│   ├── lib/
│   │   ├── supabase.ts           # Browser Supabase client (anon key only)
│   │   ├── taskService.ts        # Typed Supabase queries & error handling
│   │   └── validation.ts         # Input validation helpers
│   └── types/database.ts         # TypeScript domain types
├── tests/
│   └── rls.integration.test.ts   # Live multi-user Supabase RLS & sharing verification
└── .env.example                  # Placeholder environment variables
```

## Setup Instructions

### 1. Create a Supabase Project

1. Create a new project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. Open **SQL Editor** in your Supabase project.
3. Copy the contents of [`supabase/schema.sql`](./supabase/schema.sql) and run it.
   - This creates `profiles`, `tasks`, `task_shares`, triggers (`on_auth_user_created`, `trg_tasks_enforce_update_permissions`, `trg_task_shares_prevent_self_share`), RLS helper functions, and all RLS policies.
4. *(Optional for fast testing)* In **Authentication → Sign In / Providers** (under **User Signups**, or **Providers → Email**), you can disable **Confirm email** if you want test accounts to sign in immediately without email verification. The app also handles email confirmation gracefully if left enabled.

### 2. Configure Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Fill in the values from **Supabase Dashboard → Project Settings → API Keys** (click **View legacy API keys** if using the `anon` and `service_role` JWT keys, which are required for the `auth.admin` calls in `tests/rls.integration.test.ts`):

| Variable | Required for | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | App (browser) | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | App (browser) | Public `anon` key (safe for browser with RLS) |
| `SUPABASE_URL` | Integration tests | Same project URL (optional if `VITE_SUPABASE_URL` is set) |
| `SUPABASE_ANON_KEY` | Integration tests | Same `anon` key (optional if `VITE_SUPABASE_ANON_KEY` is set) |
| `SUPABASE_SERVICE_ROLE_KEY` | Integration tests only | **Never** prefix with `VITE_` or expose in browser code. Used only by `tests/rls.integration.test.ts` to create/delete temporary test users. |

### 3. Install Dependencies & Run Locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`).

## Running Tests

### Unit & Component Tests

```bash
npm test
```

Runs validation unit tests and UI permission tests (`TaskCard`). (If `SUPABASE_SERVICE_ROLE_KEY` is not set, the live RLS integration suite is automatically skipped.)

### Live PostgreSQL RLS Integration Tests

With `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` set in `.env` (and `supabase/schema.sql` applied):

```bash
npm run test:rls
```

This creates temporary test users (`owner`, `teammate`, `stranger`), runs direct Supabase client requests as each user, and asserts:
- Unauthenticated (`anon`) requests are blocked.
- Non-owners cannot read, update, share, or delete private tasks even by direct ID.
- Invited teammates can read shared tasks and update `status`, but PostgreSQL rejects attempts to modify `title`/`priority`, delete the task, re-share it, or remove `task_shares`.
- Revoking a share immediately removes teammate access.

## Two-User Manual Verification Checklist

1. Sign up **User A** (`alice@example.com`) and create a private task.
2. Sign up **User B** (`bob@example.com`) in an incognito/second browser window.
3. Confirm User B cannot see User A's private task.
4. As User A, click **Share** on the task and invite `bob@example.com`.
5. Refresh as User B: confirm the task appears under **Shared with me**, User B can change its status (`To do` → `In progress` → `Done`), and Edit / Share / Delete actions are unavailable (and blocked by RLS at the DB layer).
6. As User A, revoke User B's share or delete the task and confirm User B no longer sees it.

