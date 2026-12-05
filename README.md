# IT Helpdesk — Guest reporting and IT workspace

Internal CDC/HDC helpdesk described in `about.md`, with a Thai landing page and a working guest ticket wizard. Employees choose Site → BU → Department → Contact → Category → Details → Review, submit without an account, and receive a copyable, printable reference. IT staff sign in to a separate Dashboard and Task workspace. Attachments, backups and production deployment remain later phases.

## Structure

```text
apps/web/src/{app,components,pages,features/ticket-wizard,features/it,lib,test}
apps/api/src/{health,prisma,public-tickets,it}
apps/api/prisma/{schema.prisma,migrations,seed.ts,verify.ts}
infra/nginx/default.conf
compose.yaml
```

React 19, Vite 7, TypeScript 5.9, Tailwind 4, shadcn-compatible Radix button, React Router 7, TanStack Query 5, NestJS 11, Prisma 6.19 and PostgreSQL 17. Prisma 6 is deliberately pinned to keep schema and migration configuration consistent. Exact installed dependency versions are recorded in `package-lock.json` when installation succeeds. Node 22.12+ is required; Node 24 is also suitable. The UI uses Sarabun from Google Fonts with weights 400, 600 and 700 and `display=swap`. Google Fonts requires access to fonts.googleapis.com and fonts.gstatic.com; Tahoma is the fallback. The theme uses CJ Blue (#006ECD), with restrained CJ Red (#EF151E) and CJ Yellow (#FF9700) accents. Each page has its own TSX file, and IT routes are loaded on demand.

## Install and check

```sh
npm install
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run build
npm run format:check
```

## Docker development stack

Create `.env` from `.env.example`, then set a unique local database password and a matching connection URL. Use a URL-safe random password or percent-encode reserved characters in the URL:

```text
POSTGRES_PASSWORD=<your-local-password>
DATABASE_URL=postgresql://helpdesk:<url-encoded-password>@postgres:5432/helpdesk?schema=public
```

The placeholders are instructions, not working credentials. Never commit `.env`.

```sh
docker compose build
docker compose up -d postgres
docker compose run --rm --no-deps api npm run db:migrate
docker compose run --rm --no-deps api npm run db:seed
docker compose run --rm --no-deps api npm run it:create-admin
docker compose run --rm --no-deps -e NODE_ENV=development api npm run db:verify
docker compose up -d
```

Open `http://localhost:3000`. Check `http://localhost:3000/api/v1/health`; readiness returns HTTP 200 only when a database query succeeds, and HTTP 503 when it fails. API startup requires a working database. PostgreSQL and the API have no published host ports. Nginx binds to `127.0.0.1` by default. For LAN access, set `WEB_BIND_ADDRESS` to the server's internal IP, add the exact browser origin to `APP_ORIGINS`, and restrict the listener to trusted office or VPN networks. Guest tracking exposes ticket details, chat, and files by department, so keep the service behind that network boundary. For internal HTTPS, use the organization's reverse proxy and trusted certificate.

The `it:create-admin` command creates `itadmin` only when it does not already exist, prints a randomly generated password once, and stores only its Argon2id hash. Save that password securely. Staff log in at `http://localhost:3000/it/login`; the Dashboard is `/it/dashboard`, while the separate Task list is `/it/tickets`. IT login uses an HS256 JWT in an HttpOnly, SameSite=Strict cookie with a 24-hour expiry; the server also stores a hash of the token in PostgreSQL so logout, account changes and password resets can revoke it. Local HTTP uses `SESSION_COOKIE_SECURE=false` in Compose. Set it to `true` behind HTTPS and replace the development `IT_JWT_SECRET` with a long random secret. Administrators manage accounts at `/it/accounts`; all users edit their own profile and password at `/it/profile`.

Migrations are an explicit command, not a startup side effect. `db:verify` is for a dedicated development database: it runs seed twice, checks stable IDs and timestamps, and verifies the exact hierarchy and order of 2 sites, 4 BUs and 35 active departments. Seed uses a transaction and unique-key upserts; reruns preserve existing active status and display ordering. Ticket creation validates the complete active Site → BU → Department relation and category inside its transaction. BU codes remain backend-only. CDC BU names are displayed as Fresh Food, Dry Food and Support. FV means Food & Vegetable; FD-FT means Food Dairy & Food Thermotainer; SHE means Safety Health and Environment.

Administrators manage the report topic tree at `/it/categories`. The report wizard drills down to an active final topic in step 05 and shows its full path in step 06. Removing a topic archives it and its descendants from new reports while preserving existing ticket history.

## Frontend development

```sh
npm run dev -w @helpdesk/web
```

Open `http://localhost:5173`. Reporting requires the API and seeded PostgreSQL database. Vite proxies `/api` to `127.0.0.1:3000`. For local API development, provide `DATABASE_URL` for an accessible dedicated PostgreSQL database in `apps/api/.env`, run migrations and seed there, then run `npm run dev -w @helpdesk/api`. The combined `npm run dev` starts both applications. When overriding `APP_ORIGINS`, include the exact browser origin (scheme, hostname and port); the API defaults to localhost/127.0.0.1 port 5173 for host development, while Compose defaults to port 3000. Stop the host API before starting Docker on the same port.

## IT workflow

New employee reports enter `New Task` automatically with no assignee. An IT staff member claims or assigns a task to an active IT user, which moves it to `In Progress`. From there it can move to `Pending` only with a reason, resume `In Progress`, or move to `Success` only with a resolution note. Success records the resolution timestamp. A separate action moves `Success` to `Closed` and records the closer and closure time. Status changes are stored in the ticket event history. The compact Dashboard shows five current status counts, a gradient area chart, recent tickets and a shared IT Team Chat panel; the separate Task page provides filtering, search, pagination and detail/transition controls. The chart switches between the last 7 and 30 days, using Asia/Bangkok dates. It counts transitions *into* each status per day (including guest submissions as New Task), not the number of tickets still in each status at day end.

IT Team Chat is restricted to Administrator and Super Admin accounts. Task Chat also allows Department accounts for their own department only. Messages are retained in PostgreSQL; the UI displays the latest 100 and updates through authenticated server-sent events, falling back to polling when disconnected. `@username` mentions are highlighted and incoming messages play a short browser sound when permitted. Presence is refreshed while the workspace is visible. Each sender is limited to 60 messages per minute. Read receipts are marked for visible messages while the tab is focused. Chat attachments (up to 20 MiB per file) and report attachments (up to six files of 20 MiB each, with an 80 MiB combined limit) are stored as database bytes with authenticated, room/ticket-scoped retrieval. Profile images retain their 8 MiB limit. Uploads are limited to 30 per account per hour. Database backups must include these files. Image signatures are checked; other files download as octet-stream, but malware scanning and a retention job remain production follow-ups. Unsent chat uploads remain in the database.

### Accounts and presence

- Administrator (`ADMIN`) manages accounts, roles, passwords and all task actions. Task deletion requires typing the ticket reference and permanently removes its events and chat.
- Super Admin retains database value `SUPPORT` for backward compatibility. It manages tasks but cannot close/delete them, manage accounts or reset another user's password.
- Department (`DEPARTMENT`) views dashboards, tasks and chat for its assigned department only. The API enforces this scope, including images.
- New accounts use the employee code (`TH000000`) as login name. Name, department, role and initial password (5–128 characters) are required; email is optional. Employee codes are unique. Existing `itadmin` remains valid.
- Profile avatars, names and Online/Away/Offline preferences are persisted. Visible tabs heartbeat every 30 seconds; after 90 seconds without heartbeat the account displays Offline. Dashboard avatars show online Super Admin accounts.
- Password changes revoke all sessions. Account edits revoke the target account's sessions. Self-demotion/deactivation is rejected. Production requires HTTPS and secure cookies.

## Phase boundary

The redesigned CJ-color landing page combines a prominent report action, concise guidance and a support illustration. The wizard lazy-loads its forms, caches small organization endpoints with TanStack Query, preserves answers when moving backward, clears dependent selections after a parent change, and animates selection and step changes with reduced-motion support. Attachments are intentionally not exposed yet.

## Guest submission behavior

Public endpoints are `/api/v1/public/sites`, `/business-units?siteId=...`, `/departments?businessUnitId=...`, `/categories`, `POST /tickets` (JSON) and `POST /tickets-with-files` (multipart with a JSON `draft` field and up to six `files`, each at most 20 MiB, with an 80 MiB combined limit). A separate guest tracking API lists and opens tickets by department. Submission requires an allowed Origin and a UUID `Idempotency-Key`. Unknown fields including status are rejected. The backend fixes initial status to NEW_TASK and accepts only HIGH, MEDIUM or LOW priority (default MEDIUM for older clients), applies input bounds and a honeypot, and permits 120 new requests per source IP per 10 minutes to accommodate office NAT. This bounded in-memory limit is for a single API instance and resets on restart. Nginx overwrites the trusted client-IP header; keep the API private.

A global PostgreSQL counter issues references such as `CJL-000001` atomically. Ticket, counter and initial event are committed in one transaction. Duplicate keys return the original receipt only for the same normalized payload; changed payloads return 409. Keys remain associated with tickets without an expiry for this phase. An uncertain browser response freezes the submitted details and retries with the same key to prevent duplicates. The browser keeps only the non-PII receipt in session storage; unfinished draft data stays in memory and is cleared on reload. Sequence gaps are normal after verification records are cleaned up. Requests store contact information for IT follow-up; define the organization's retention policy before production rollout.

## Phase 2 verification

API unit/integration tests cover invalid input, reserved fields, rate limiting, cross-origin rejection, organization mismatches, private responses, concurrent numbering and duplicate submissions. Frontend tests cover the full wizard, backward navigation, parent selection changes, inline validation and retrying an uncertain submission.

```sh
docker compose exec -e RUN_GUEST_INTEGRATION=1 api npm test
docker compose run --rm --no-deps -e RUN_IT_INTEGRATION=1 -e IT_TEST_BASE=http://api:3000/api/v1 -v ./apps/api/test:/app/apps/api/test:ro api npm test
docker compose run --rm --no-deps -e NODE_ENV=test -v ./apps/web:/app/apps/web:ro --workdir /app/apps/web api npm test
```

Use the integration command only on the local development database. It creates synthetic records and deletes only the records identified by the UUIDs generated by that test run; existing tickets remain untouched. The frontend command mounts this workspace read-only and uses the container's Linux dependencies.

## Validation limits

Employee contact profiles use an uppercase eight-character alphanumeric employee ID as their primary key. New tickets require this ID and retain contact snapshots; pre-existing tickets remain unchanged with a nullable employee reference. A successful ticket submission atomically upserts the contact profile. Exact-ID contact lookup uses an origin-checked, rate-limited, no-store POST with no directory/list endpoint. Employee IDs are not credentials: this guest autofill exposes contact details to anyone with access to the internal app who knows an ID. Keep deployment restricted to trusted internal users; require authenticated identity before exposing it beyond that boundary. Contact data is not persisted in browser storage. Invalid form fields shake briefly unless reduced motion is enabled.

Database integration requires access to Docker or a dedicated PostgreSQL instance. A successful static build does not prove database connectivity or production readiness. Before production, verify seed idempotency on PostgreSQL, browser layouts and accessibility with representative users, HTTPS, authorization, abuse protection, and backup restoration.

Initial workspace verification on 2026-10-14 passed frontend and backend TypeScript checks, ESLint, Prettier, Prisma client generation and schema validation, Docker Compose configuration validation, and production builds for both applications. The IT login, report placeholder and 404 page were emitted as separate lazy chunks. No explanatory comments were found in generated source files.

Initial host-based Vitest runs were blocked by esbuild child-process creation with `spawn EPERM`. Dependency installation on the host required skipping lifecycle scripts; Prisma generation was subsequently run explicitly. On an unrestricted development machine, use normal `npm ci`, then the check and Docker commands above.

Phase 2 verification passed 18 backend tests (including PostgreSQL integration) and 6 frontend tests inside Docker, plus production builds. Tests cover validation, hierarchy, concurrent ticket numbering, idempotency, wizard navigation and uncertain submission retries. Exhaustive responsive/accessibility and production deployment verification remain outstanding. The shared header uses the official CJ Logistics SVG with Help desk text; asset provenance is in `apps/web/public/brand/README.md`.

Docker Desktop verification subsequently succeeded on 2026-10-14: both images built with normal `npm ci`; PostgreSQL, API and Nginx started; the initial migration applied; seed and database verification passed with exactly 2 sites, 4 BUs and 22 departments and no changes on repeated seed. The homepage returned HTTP 200 at `http://localhost:8083`, the health endpoint returned `status: ok` and `database: connected`, and the Thai landing page was visibly verified in Google Chrome using native Computer Use. API Vitest tests passed inside Docker (3 tests). Frontend automated tests, exhaustive responsive/accessibility checks, and production deployment verification remain outstanding.

IT workspace verification on 2026-10-15: Docker images built, the IT migration applied, and the local stack ran healthy on port 8083. The IT integration suite passed login/session protection, assignment, all five states, required pending/resolution fields, audit events and logout. API tests passed 22 cases and frontend tests passed 9 cases inside Docker. The login page was visually checked in Chrome. Dashboard/Task responsive visual review, full accessibility review, HTTPS deployment and backup/restore remain outstanding.

## Shared chat and notifications

Administrators can configure Ticket email rules under **ตั้งค่าเว็บไซต์ → อีเมลแจ้งเตือน Ticket**. By default, unclaimed work is emailed to IT after 10 minutes from the time it becomes available to claim. Approval requests go to the assigned manager and approved requests go to IT, both on the next one-minute scan by default. Each rule has an independent switch and delay. Existing approval requests that used the previous immediate-send path are excluded from the new approval queue.

IT and public case tracking share the chat header, message bubbles, image viewer and sound controls. Guest messages sent in this browser are placed on the right; sender names are display names, not authenticated identities. Online IT status uses account heartbeats (90-second expiry). Public viewers send a case heartbeat every 25 seconds while visible; the IT header shows the number of active guest browsers in that case (75-second expiry, in-memory for the current single API instance).

The IT layout subscribes to content-free notification events on every authenticated page and refreshes the account-scoped summary at /api/v1/it/chat/notifications. It also polls every five seconds, including background tabs where the browser permits. The dark-red Task badge counts unread incoming task messages across all pages, excluding the current account's messages and team-room messages. It decreases after visible messages are marked read. Department accounts only receive summaries for their department. Team messages can trigger IT sounds but are not counted on Task.

IT and guest case chat receive live updates while their event streams are connected and poll every two seconds if disconnected. Reconnecting refreshes chat to recover missed messages. Existing history, own messages and repeated responses do not replay the notification. Click the bell to enable or test sound. Mute is remembered in the browser. Audio depends on browser interaction, device volume and background-tab policies.

IT hears new team messages and incoming case messages, including guest messages. Administrator and Super Admin accounts also hear new tickets after the report is saved. The header bell controls all of these sounds. The red “งานใหม่” badge on Task counts tickets in NEW_TASK. The separate unread badge counts unread case messages.

Howler.js core 2.2.4 is vendored under apps/web/vendor/howler with its MIT license and a local file dependency. The original two-note WAV is served from /sounds/chat-notification.wav; no external audio service is needed. Both Docker build stages copy the local dependency before npm ci. After changing these features, rebuild both services:

```sh
docker compose up -d --build api nginx
```

These chat changes do not require a new database migration; existing chat/read migrations must already be applied.

## HDC Data Center accounts

Ticket reads the account list and verifies sign-in through HDC Data Center. An Administrator can create a central account from Ticket's **Account** page, or from **บัญชีผู้ใช้ → บัญชี HDC-Ticket** in Data Center. Deploy the Data Center backend that supports Ticket account creation before upgrading Ticket. Manage existing central identities, roles, activation, and passwords in Data Center. Ticket's per-account email notification preference remains editable in Ticket.

For services on the same Docker server, start Data Center on the `hdc-master-data` network and set the following in Ticket's existing `.env`. Use the actual server path to the dedicated Ticket service key. This key is distinct from the HTTPS private key in `D:\HDC-Certificates`.

```dotenv
HDC_DATA_CENTER_URL=http://hdc-data-center:8082
HDC_TICKET_ACCOUNT_KEY_SOURCE=D:/Code/HDC-Data-Center/.secrets/hdc-ticket.key
```

Back up both databases and import existing Ticket accounts before switching the running API, following the [Data Center migration guide](https://github.com/anubis-098/HDC-Data-Center/blob/main/docs/ticket-accounts.md). The migration preserves account UUIDs and passwords. Prepare the new Ticket images and run the preflight while the existing API remains online.

```sh
docker compose build api nginx
docker compose run --rm --no-deps -T api npm run it:check-data-center
```

The check must report `missing: 0` and at least one active Administrator. Once the Data Center HTTPS management page is reachable on the server, start the new Ticket API and web images.

```sh
docker compose up -d --no-build --no-deps --wait api nginx
```

Existing Ticket users will sign in again after switching. Ticket keeps its PostgreSQL account references for assignments and history.

### Employee profiles and reactions

The User role shown in Ticket uses the existing `DEPARTMENT` account scope. An Administrator can create it from Ticket or Data Center. IT Support can create User accounts from Ticket after updating the Data Center backend. Docker Compose applies Ticket database migrations before starting the API. User and Administrator accounts can sign in at `/user/profile` with a separate seven-day session. Signed-in users can react to tickets in their assigned department.

Administrators can assign departments on `/it/accounts`. In centrally managed deployments, the Data Center backend must support the department update endpoint. Department changes invalidate the account’s existing central sessions. On sign-in, `/track` opens the assigned department automatically.
