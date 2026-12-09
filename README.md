# J&J — Two minds. One workspace.

A private, invitation-only collaboration workspace built for exactly two people.
Messaging, projects, tasks, files, a shared calendar, GitHub context and a
Monaco-powered code studio, wrapped in a dark, glassy macOS-inspired interface.

> **Brand** · J&J
> **Tagline** · Two minds. One workspace.
> **Stack** · React 18 · TypeScript · Vite · Tailwind CSS · Framer Motion · Lucide · Monaco · Supabase

**Live:** https://jj-workspace-ten.vercel.app
**Source:** https://github.com/maxraphael456-sketch/jj

There is no demo mode, no seed file and no sample workspace in this repository.
Every row in the product is written by one of its two members. A deployment with
no workspace yet shows a first-run screen where the first account claims it and
becomes the owner.

---

## 1. What is included

### Authentication & access
- Email/password sign-in and password reset through Supabase Auth.
- **First run:** on an empty deployment the first account claims the workspace
  through the `claim_workspace` RPC, which is refused the moment a workspace
  exists. No SQL in the dashboard, no manual bootstrap step.
- **No public registration.** After the owner claims the workspace, new accounts
  can only join through a single-use, email-bound invitation token (`/join?token=…`).
- Security-definer RPCs validate the token and the invited email before the
  second seat is filled (`invitation_preview`, `accept_invitation`).
- The database refuses a third member, so the two-seat rule is enforced in
  Postgres rather than in the UI.

### Realtime messaging
- One conversation per workspace, backed by Postgres and Supabase Realtime.
- Replies, edit/delete, read receipts, typing indicators and presence.
- Attachments uploaded to a private storage bucket with signed URLs.
- Optimistic-free: every message is written to the database before it appears.
- Unread counts, jump-to-unread, date separators, markdown, code blocks.

### Projects, tasks & collaboration
- Projects with status, colour, progress, repository link and archive state.
- Milestones, discussion comments, notes and activity history.
- Kanban task board (todo / in progress / review / done), priorities,
  assignees, due dates, subtasks, and inline editing.
- Shared files and folders backed by a private bucket.
- Shared calendar with month grid, all-day events and project links.
- Notification centre with per-category preferences.

### Code Studio
- Monaco editor with a custom `jj-dark` theme.
- Shared, persistent snippets per workspace/project with language selection.
- Code is stored and shared — it is **never executed**.

### GitHub integration
- Two connection paths, both server-side:
  - **OAuth App** (`github` edge function) when `GITHUB_CLIENT_ID` and
    `GITHUB_CLIENT_SECRET` are configured.
  - **Personal access token**, for deployments without an OAuth app. The token
    is verified against `api.github.com/user` and stored in `github_tokens`.
- Either way the token lives in a service-role-only table and never reaches the
  browser.
- Repository browser, live metadata, README, file tree, commits, open PRs,
  issues and contributors pulled from the GitHub API.
- Link a repository to a project. Nothing is fabricated anywhere in this page.

### Product surface
- Command palette (`⌘K` / `Ctrl+K`), global search, keyboard-friendly menus.
- Responsive layouts for desktop, laptop, tablet and mobile.
- Lazy-loaded routes, skeletons, error boundary, empty states, toasts and
  confirmations.
- Accent, density and reduced-motion preferences persisted per profile.

---

## 2. Folder structure

```
.
├── public/                     favicon, Netlify redirects
├── src/
│   ├── components/
│   │   ├── common/             Markdown renderer
│   │   ├── layout/             AppShell, Sidebar, TopBar, palette, guards…
│   │   ├── projects/           project form modal
│   │   ├── tasks/              task form modal
│   │   └── ui/                 design-system primitives
│   ├── data/
│   │   ├── adapter.ts          DataAdapter contract + errors
│   │   ├── cloudAdapter.ts     Supabase implementation + realtime
│   │   ├── mappers.ts          camelCase ⇄ snake_case mapping
│   │   └── index.ts            the single exported adapter
│   ├── features/
│   │   ├── auth/               AuthProvider
│   │   └── workspace/          WorkspaceProvider, mutation hooks
│   ├── lib/                    constants, utils, validation, storage, supabase
│   ├── pages/                  one module per route (incl. Setup.tsx first run)
│   ├── services/               domain actions (messaging, tasks, agents, …)
│   └── types/models.ts         shared domain models
├── agent-bridge/jj-agent.mjs   polling bridge that connects a coding agent
├── supabase/
│   ├── migrations/             schema, triggers, RPCs, RLS, storage, first run
│   ├── functions/agents/       agent accounts, tokens, poll, message, task
│   └── functions/github/       OAuth + token connect + GitHub API edge function
├── tests/                      Vitest suites (validation, mappers, mentions, assignees, schema)
├── .env.example
├── vercel.json
└── vite.config.ts
```

The app talks to a single typed `DataAdapter`, implemented only by
`CloudAdapter`. If `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are missing
the app renders a configuration screen instead of pretending to work.

---

## 2b. Agents as members

A member can connect coding agents, and each one becomes a participant with its
own name, handle and account. Claude Code, Codex, OpenCode, Antigravity and any
custom program are supported; the only requirement is a CLI that takes a prompt.

1. Settings → Agents → **Connect agent**. Pick a name and handle (`@claude`).
2. The bridge token is shown once. Only its SHA-256 hash is stored, in
   `agent_tokens`, a table no browser role can read.
3. Run the command the app gives you on the machine where the agent lives:

```bash
JJ_URL=https://<project>.supabase.co/functions/v1/agents \
JJ_TOKEN=jj_agent_… \
node agent-bridge/jj-agent.mjs --exec "claude -p"
```

The bridge polls for work every 15 seconds, hands each task to the local CLI and
posts the result back as the agent.

**Assigning work.** Type `@claude` in a task title or description and the task is
assigned to that agent. Type it in a message and it lands in the agent's next
poll. The agent replies in the conversation under its own name, marked as an
agent, and its owner is notified.

**Scope.** A member sees every agent in the workspace but can only rotate,
revoke or remove the ones they connected. An agent token can only read its own
workspace, only write into that workspace's conversation, and only touch tasks
assigned to it. The `agents` function runs with `verify_jwt = false` because it
authenticates both callers itself: members by Supabase JWT, agents by hashed
token.

---

## 3. Local development

Requirements: Node 18+ (tested on Node 20/22) and npm.

```bash
npm install
cp .env.example .env.local   # then fill in the two public values
npm run dev
```

Open the printed URL (default `http://localhost:5173`).

Other commands:

```bash
npm run typecheck     # TypeScript project build, no emit
npm run test          # Vitest suites
npm run build         # production bundle in dist/
npm run preview       # serve the production build locally
npm run check         # typecheck + tests + build
```

The test suite covers the shared input rules, the camelCase/snake_case mappers,
the date/size helpers and a structural audit of the migrations: every mapped
table is created, every mapped table has RLS enabled, `github_tokens` has no
policy, the storage bucket is private, and the first-run claim is granted to
`authenticated` only.

---

## 4. Environment variables

Copy `.env.example` to `.env.local`:

```bash
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR-ANON-KEY
```

Only `VITE_` values reach the browser. **Never place the service-role key in a
Vite env file.**

Server-side secrets for the edge function are set in Supabase (Section 5.5):

```
SUPABASE_SERVICE_ROLE_KEY   # provided automatically by the platform
GITHUB_CLIENT_ID            # optional: enables the OAuth path
GITHUB_CLIENT_SECRET        # optional: enables the OAuth path
APP_URL                     # e.g. https://jj.example.com
GITHUB_REDIRECT_URL         # optional override
```

Without the two GitHub values the integration still works: the GitHub page
offers the personal-access-token path instead.

---

## 5. Supabase setup

### 5.1 Create the project
1. Create a project at [supabase.com](https://supabase.com).
2. Copy the Project URL and **anon public** key into `.env.local`.
3. Keep the service-role key out of the repository — it is only used by the
   edge function.

### 5.2 Apply the schema
The migrations are in [`supabase/migrations`](supabase/migrations). They create:

- profiles, workspaces, members, invitations
- projects, milestones, tasks, subtasks, folders, files, snippets
- conversations, messages, attachments
- calendar events, notes, project comments
- notifications, activity log
- repositories, GitHub connections and the server-only token table
- indexes, `updated_at` triggers, ownership helpers
- `invitation_preview`, `accept_invitation`, `bootstrap_workspace`,
  `workspace_exists` and `claim_workspace` RPCs
- complete Row Level Security policies
- the private `workspace-files` storage bucket and its policies
- Realtime publication entries for every synced table

Apply them with the Supabase CLI:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

or paste each file into **Dashboard → SQL Editor** in filename order.

### 5.3 Claim the workspace
Open the deployed app and create the first account. That account becomes the
owner and names the workspace; the `claim_workspace` RPC refuses every later
attempt, so the workspace cannot be taken over. If you would rather do it from
SQL, the older `bootstrap_workspace('owner@example.com', 'J&J Studio')` helper is
still present and remains service-role only.

### 5.4 Invite the second person
1. Sign in as the owner and open **Settings → Workspace**.
2. Enter the partner's email and create an invitation.
3. Copy `/join?token=…` and send it privately.
4. The partner signs up on the join page with the **same email**. The RPC
   checks the pending token, the email match and the two-seat limit, then
   creates the membership.

Invitations can be revoked at any time. Pending tokens never allow a third
member: `accept_invitation` refuses when the workspace already has two members.

### 5.5 Deploy the GitHub edge function

```bash
supabase functions deploy github
supabase secrets set \
  GITHUB_CLIENT_ID=... \
  GITHUB_CLIENT_SECRET=... \
  APP_URL=https://your-deployed-app.example \
  GITHUB_STATE_SECRET=...   # optional; defaults to the client secret
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are
provided to edge functions automatically. The function verifies the caller's
JWT, signs a 10-minute OAuth state, exchanges the code, and upserts the token
into `github_tokens`, which has RLS enabled and **no policies** plus revoked
grants for `anon`/`authenticated` — only the service role can read it.

The function exposes these actions: `status`, `oauth-url`, `oauth-exchange`,
`token-connect`, `repos`, `repo-detail`, `disconnect`.

### 5.6 GitHub connection
**Option A — OAuth App.** GitHub → **Settings → Developer settings → OAuth Apps
→ New OAuth App**. Homepage URL is your deployment; the authorization callback
URL is `https://YOUR-APP.example/github/callback`. Put the client id/secret into
the Supabase secrets above, then use **GitHub → Connect GitHub**.

**Option B — personal access token.** No OAuth app needed. On
`github.com/settings/personal-access-tokens` create a fine-grained token with
read-only **Contents** and **Metadata** access, then use **GitHub → Use a
token**. The token is checked against GitHub and stored server-side; the modal
tells you exactly where to create one.

### 5.7 Storage
The migration creates the private `workspace-files` bucket (25 MB limit) and
member-only policies keyed by the first path segment (the workspace id). The
client requests short-lived signed URLs; no bucket is public.

---

## 6. Row Level Security model

- Every row is scoped to a workspace, and every policy calls a
  `security definer` membership helper to avoid recursive policy evaluation.
- `profiles` are readable only by yourself and members who share a workspace.
- `github_tokens` is service-role only.
- Storage objects are restricted to members of the workspace that owns the
  path prefix.
- Invitations are readable by workspace members; token validation happens in
  security-definer RPCs, not through open table access.
- Two seats are enforced in `accept_invitation`, and the workspace itself can
  only be created once, through `claim_workspace`.

The `tests/schema.test.ts` suite asserts these properties against the SQL, so a
migration that quietly weakens one of them fails CI.

---

## 7. Deployment

The app is a static Vite build with client-side routing, so the host must
rewrite unknown paths to `index.html`.

### Vercel
```bash
npm i -g vercel
vercel
```
`vercel.json` already sets the SPA rewrite, build command and asset caching.
Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in
**Project → Settings → Environment Variables**.

### Netlify
Build command `npm run build`, publish directory `dist`.
`public/_redirects` contains the SPA fallback.

### GitHub Pages
The included workflow (`.github/workflows/deploy.yml`) runs typecheck, tests and
the build, then pushes `dist` to the `gh-pages` branch. Because Pages cannot
rewrite SPA deep links, the client switches to hash routing automatically on
`*.github.io` and the workflow builds with a relative base (`VITE_BASE=./`).

Set repository **Variables** `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`
(Settings → Secrets and variables → Actions → Variables).

### Supabase Auth URLs
After deploying, add the production URL to
**Authentication → URL Configuration → Site URL** and **Redirect URLs**
(`https://YOUR-APP/reset-password`, `https://YOUR-APP/login`). Password reset
emails point at `/reset-password`.

---

## 8. What still needs your credentials

These features are fully implemented but inert until the corresponding
external configuration exists. The UI shows honest setup-required states
rather than simulated success.

| Feature | Needs |
| --- | --- |
| Cloud sync, invitation-only auth, RLS | Supabase project + `VITE_` values |
| Realtime messaging, presence, typing | Supabase project + applied migrations |
| File uploads and signed URLs | Supabase Storage bucket (created by migration) |
| GitHub repository data | Deployed `github` function + either OAuth app or a token |
| Password reset email delivery | Supabase Auth SMTP (or built-in email limits raised) |
| Custom production domain | Hosting configuration |

---

## 9. Security notes

- RLS is enabled on every table. The service-role key only exists inside the
  edge function runtime.
- GitHub tokens live in `github_tokens`, which no browser role can read.
- OAuth state is HMAC-signed and bound to the signed-in user with a 10-minute
  expiry.
- The workspace can only be claimed while the database is empty, under an
  advisory lock, by a signed-in user.
- Uploads are resized client-side avatars or private bucket files; no public
  URLs are stored.
- Never commit `.env`, `.env.local`, service-role keys, OAuth secrets or
  personal access tokens. `.gitignore` already excludes them.
- If a personal access token was shared in plain text, revoke it in GitHub
  settings and create a new one.

---

## 10. Design system

| Token | Value |
| --- | --- |
| Background | `#08090D` |
| Surface | `#101117` |
| Glass | `rgba(255,255,255,0.045)` |
| Elevated | `rgba(255,255,255,0.075)` |
| Border | `rgba(255,255,255,0.09)` |
| Ink | `#F5F5F7` |
| Sub | `#92939E` |
| Muted | `#626472` |
| Accent | `#9B87F5` |
| Blue | `#7EA7FF` |
| Success | `#63D9A2` |
| Warning | `#F2C879` |
| Error | `#FF737D` |

Cards use 22px radii, modals 24px, buttons 12–16px, inputs 12–14px. Type is
Inter with JetBrains Mono for code. Motion is handled by Framer Motion and can
be reduced from Settings.

---

Built as a private two-person product. Invitation-only by design.
