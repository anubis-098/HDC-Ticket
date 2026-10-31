# IT Helpdesk --- Project Specification for Codex CLI

> **Document:** `about.md`\
> **Project:** Internal IT Helpdesk / Ticket Management\
> **Status:** Initial product and technical specification\
> **Primary language:** Thai UI; English identifiers in code\
> **Deployment:** Ubuntu Server, Docker Compose, internal LAN/VPN\
> **Guiding principle:** **Ticket-first, no-login employee experience;
> authenticated IT management.**

## 0. Instructions for Codex CLI

Read this entire document before writing code. Treat it as the initial
source of truth for product behavior, architecture, UX, data model, and
development phases.

1.  Inspect the repository before making changes. Do not overwrite
    existing configuration or services without permission.
2.  Begin by proposing a concise implementation plan and the files to
    create or modify.
3.  Implement incrementally, with small, testable changes. Explain
    commands before running destructive operations.
4.  Prefer simple, maintainable solutions. Do not introduce Redis,
    queues, Kubernetes, microservices, or a full asset-management module
    in MVP.
5.  Use TypeScript end-to-end, Thai text for end-user UI, and English
    for code names, database fields, API routes, and documentation where
    appropriate.
6.  Never hard-code passwords, secrets, production addresses, or
    certificates.
7.  Keep the employee ticket-submission flow available without login. IT
    management pages and APIs require authentication and authorization.
8.  Run lint, typecheck, tests, and builds when possible. Report what
    passed and what could not be tested.
9.  **Do not implement the entire product in one giant change.** Start
    with Phase 1 and ask before proceeding to major later phases.
10. Where this specification leaves choices open, choose a safe,
    accessible default, document the decision, and avoid unnecessary
    complexity.

## 0A. New mandatory engineering rules

- **Each page must be in its own TSX file.** Never put all pages into `App.tsx` or one component. Separate page, reusable components, hooks, services, schemas, and types by responsibility.
- **Performance first:** lazy-load IT/Admin routes and large modules; keep landing/wizard lightweight; use paginated API queries, indexes, production builds, and caching of static assets.
- **No comments in generated source files** (`//`, `/* */`, JSX/HTML comments). Use self-explanatory code and Markdown documentation instead. Preserve legally required license notices.
- The two organization sites are **CDC and HDC**. Department selection is **Site → BU → Subdepartment**. BU numeric codes are internal and **must not appear in the employee UI**.
- This section and Sections 16–19 supersede conflicting earlier examples.

## 1. Product vision

Create a friendly internal IT Helpdesk web application for employees to
report IT problems quickly and for IT Support staff to manage, assign,
resolve, and audit tickets.

**Most important product requirement:** The homepage is **the
ticket-submission landing page**, not a login screen or an IT dashboard.

### User groups

-   **Employee / Requester (public internal access):** Opens the site,
    selects their department, provides contact details, follows a
    step-by-step wizard, submits a ticket, receives a reference number.
    **No account or login required.**
-   **IT Support (authenticated):** Logs in using username/password,
    views and manages tickets, assigns work, adds public replies and
    internal notes, changes statuses and priorities.
-   **Admin (authenticated):** All IT Support functions plus account
    management, departments, categories, and configuration.

No employee self-registration or employee login is required in MVP. Do
not assume every employee has an email address.

### Scope

**MVP:** Guest ticket wizard, ticket reference number, IT login, ticket
list/detail, assignment, statuses, comments, attachments (if safely
implemented), history, basic dashboard, department/category management,
audit logs, backups.

**Later:** SLA engine, email notifications, knowledge base, satisfaction
surveys, asset management, Microsoft 365 SSO/LDAP, analytics exports.

## 2. Non-negotiable UX principles

Design for people who may be older, have limited computer literacy, have
reduced vision, or be uncomfortable with dense software.

-   **One question or small related group per step.** Avoid presenting a
    long form on one screen.
-   Use **large, legible Thai typography**, strong contrast, generous
    spacing, obvious selection states, and large click/tap targets (aim
    at least 44×44 CSS px).
-   Plain-language Thai labels. Avoid jargon such as "Incident",
    "Priority", "SLA", or "Ticket ID" in the employee flow without
    explanation.
-   Clear progress indicator: e.g. `ขั้นตอน 2 จาก 6`, with a simple title
    for the current step.
-   Large buttons: `ถัดไป`, `ย้อนกลับ`, `ส่งเรื่องแจ้งปัญหา`; show a disabled or
    explanatory state if a required field is missing.
-   Use searchable department dropdown with large rows, and allow
    keyboard interaction. A simple native select is acceptable if more
    reliable.
-   Show inline validation next to the relevant field, not only a
    generic error at the top.
-   Preserve answers when moving backward. Never discard entered data on
    validation failure.
-   Avoid modal-on-modal experiences, autoplay, blinking UI, unnecessary
    animations, and crowded dashboards.
-   Offer concise examples below inputs (e.g. phone number or problem
    description).
-   Make the entire wizard keyboard accessible; visible focus, correct
    labels, screen-reader announcements for errors and step changes.
-   Respect `prefers-reduced-motion`; support zoom to 200% and mobile
    screens without horizontal scrolling.
-   Use clear success confirmation with reference number and
    instructions for follow-up.
-   Test with real users, including older staff, before production
    rollout.

### Visual design direction

Friendly, calm, modern enterprise UI. Light theme by default. Large
white cards, neutral background, restrained accent color, subtle icons
with text labels, not icons alone. Avoid tiny tables and excessive
badges on the employee-facing pages.

## 3. Employee landing page and wizard

### `/` --- landing page

The landing page must prominently show:

1.  Organization-friendly title: **แจ้งปัญหาคอมพิวเตอร์ / IT Support**
2.  Short explanation: **แจ้งปัญหาได้ง่าย ๆ ไม่ต้องเข้าสู่ระบบ**
3.  Large primary action: **เริ่มแจ้งปัญหา**
4.  Optionally, a short reassurance line: **ใช้เวลาเพียงไม่กี่นาที**
5.  A smaller, clearly separate action at the top-right or footer:
    **สำหรับเจ้าหน้าที่ IT \| เข้าสู่ระบบ** linking to `/it/login`.

**Do not** place the IT login form at the center of the homepage.

The wizard may begin directly on the landing page (first step visible
immediately) or after pressing the main CTA. Prefer showing the first
step prominently if this makes the flow faster.

### Suggested wizard steps (configurable)

**Step 1 --- Department:** `คุณอยู่แผนกไหน?` - Searchable department
dropdown or large selection cards. - Example options are illustrative
only; actual departments come from database. - Required.

**Step 2 --- Requester:** `ให้เจ้าหน้าที่ติดต่อใคร?` - Full name (required). -
Phone number or internal extension (required; validate flexibly). -
Email (optional). - No password or employee account required.

**Step 3 --- Problem category:** `คุณพบปัญหาเกี่ยวกับอะไร?` - Large cards
with text + icons: Computer, Printer, Internet/Network, Software, Email,
Other. - Categories managed by IT Admin; no hard-coded production
list. - Include `อื่น ๆ / ไม่แน่ใจ` so users never get stuck.

**Step 4 --- Problem details:** `เกิดปัญหาอะไรขึ้น?` - Short title
(required) and free-text description (required). - Provide a friendly
example, e.g. `เปิดคอมพิวเตอร์แล้วหน้าจอไม่ติด`. - Optional location/room and
optional attachment/photo. - Never demand technical terms or error
codes.

**Step 5 --- Review:** `ตรวจสอบข้อมูลก่อนส่ง` - Show a readable summary with
clear edit/back controls. - Explain that submission will create a help
request. - Large confirmation button, with loading state and
double-submit protection.

**Step 6 --- Success:** `แจ้งปัญหาสำเร็จ` - Show ticket reference,
e.g. `HD-2026-000001` (example only). - Provide copy-reference and
print-friendly confirmation. - Tell the requester how IT will contact
them. - Offer `แจ้งปัญหาใหม่` to restart. - Never show internal notes,
other employees' tickets, or sensitive system details.

The number of screens may be adjusted after usability testing. The
primary goal is low cognitive load, not rigid adherence to six steps.

### Ticket tracking: privacy-first

Do **not** build an endpoint that reveals a ticket and personal
information using only a guessable ticket number. In MVP, tracking may
be omitted; alternatively issue a separate high-entropy tracking token
at submission, store only its hash, and require that token for limited
requester-visible status. Avoid revealing internal comments or personal
information.

### Guest submission protections

Since submission requires no login, enforce controls on the server: -
Rate limiting by appropriate signals, without blocking entire offices
behind one NAT unnecessarily. - Strict schema validation, input size
limits, and safe text rendering. - CSRF protection if cookie-based guest
flows are used; otherwise apply appropriate origin/content-type
checks. - Optional honeypot and monitoring for abuse; do not use an
intrusive CAPTCHA by default. - Validate uploaded files by size, type,
and signature; randomize stored filenames; keep storage private and
serve via authorized endpoints. - Avoid exposing guest submissions in
public list/search APIs. - On submission, generate the ticket number
atomically and prevent duplicate tickets from rapid double-clicks,
ideally with an idempotency key.

## 4. IT management experience

### Routes

-   `/` --- public/internal employee landing page
-   `/it/login` --- IT/Admin username/password login
-   `/it/dashboard` --- summary KPIs and work queue
-   `/it/tickets` --- searchable, filterable, paginated ticket list
-   `/it/tickets/:id` --- ticket details, status, assignment, comments,
    history
-   `/it/users` --- admin-only IT account management
-   `/it/departments` --- admin-only department management
-   `/it/categories` --- admin-only category management
-   `/it/settings` --- admin-only configuration (later if needed)

### Management UX

IT management can be denser than the employee wizard but must remain
readable: - Left navigation on desktop, collapsible navigation on
mobile. - Clear status and priority labels, plus color (never color
alone). - Ticket table with reference, title, requester, department,
category, status, priority, assignee, and created date. - Search,
filters, sorting, pagination, and loading/empty/error states. - Details
page with activity timeline, public comments, internal notes, assignment
controls, and safe attachment access. - Confirm destructive actions;
preserve audit history.

### Roles and permissions

  Action                          Guest Employee   IT Support   Admin
  ------------------------------- ---------------- ------------ -------
  Submit new ticket               Yes              Yes          Yes
  View all tickets                No               Yes          Yes
  Assign/change status            No               Yes          Yes
  Internal notes                  No               Yes          Yes
  Manage IT accounts              No               No           Yes
  Manage departments/categories   No               No           Yes
  View audit logs                 No               No           Yes

All permissions must be enforced on the backend, never only through
frontend visibility.

## 5. Technical stack

-   **Frontend:** React + Vite + TypeScript
-   **Styling:** Tailwind CSS + shadcn/ui
-   **Routing:** React Router
-   **API/data:** TanStack Query + Axios or native fetch (choose one
    consistent approach)
-   **Forms:** React Hook Form + Zod
-   **Backend:** NestJS + TypeScript, REST API
-   **ORM:** Prisma
-   **Database:** PostgreSQL
-   **Authentication:** Server-managed opaque sessions, HttpOnly +
    Secure + SameSite cookies, Argon2id password hashing
-   **Deployment:** Docker Compose + Nginx reverse proxy
-   **Attachments:** Private persistent local storage
-   **Testing:** Vitest/React Testing Library for frontend, Jest or
    NestJS testing tools for backend, Playwright for critical E2E flow
-   **API docs:** OpenAPI/Swagger, restricted in production

Prefer a modular monolith over microservices. Redis and message queues
are **not** required for MVP.

## 6. Logical system architecture

``` text
Employees (No Login)                 IT Support / Admin (Login)
          |                                      |
          +------------------+-------------------+
                             |
                      Internal HTTPS
                             |
                      Nginx Reverse Proxy
                       /             \
             React static SPA     /api/v1/*
                                       |
                                   NestJS API
                              /         |        \
                     Prisma/Postgres  Sessions  Private files
```

Nginx serves the compiled React SPA and proxies `/api/v1/*` to NestJS.
PostgreSQL is accessible only on the private Docker network. Do not
publish the database port to LAN.

If an Nginx instance already exists on the Ubuntu host, prefer
integration with it rather than binding a second service to ports
80/443. Never change existing production sites without explicit
approval.

## 7. Database design

Use UUID primary keys, UTC timestamps, explicit foreign keys, useful
indexes, and Prisma migrations. Keep public ticket numbers separate from
internal IDs.

### Core entities

**departments** - `id`, `name`, `code?`, `is_active`, `sort_order`,
`created_at`, `updated_at`

**users** (IT accounts only in MVP) - `id`, `username` (unique),
`password_hash`, `full_name`, `email?`, `role` (`SUPPORT`/`ADMIN`),
`is_active`, `created_at`, `updated_at` - Employee requesters are
**not** forced into this table.

**user_sessions** - `id`, `user_id`, `token_hash` (unique),
`expires_at`, `revoked_at?`, `created_at`, `last_seen_at?` - Store
hashed session tokens, not raw bearer secrets.

**categories** - `id`, `name`, `description?`, `icon_key?`, `is_active`,
`sort_order`, timestamps

**tickets** - `id`, `ticket_number` (unique) - `requester_name`,
`requester_phone`, `requester_email?` - `department_id`, `category_id`,
`assignee_id?` (references `users`) - `title`, `description`,
`location?` - `status`, `priority` - `created_at`, `updated_at`,
`resolved_at?`, `closed_at?` - optional `idempotency_key` (unique with
defined retention/semantics) - Guest requester contact fields live on
each ticket; this avoids requiring employee accounts.

**ticket_comments** - `id`, `ticket_id`, `author_user_id?`, `body`,
`is_internal`, `created_at` - In MVP, comments are IT-authored. If
requester replies are added later, design a verified mechanism rather
than allowing anonymous impersonation.

**ticket_attachments** - `id`, `ticket_id`, `uploaded_by_user_id?`,
`original_name`, `storage_key`, `mime_type`, `size_bytes`,
`created_at` - No public filesystem paths or direct static serving.

**ticket_events** - `id`, `ticket_id`, `actor_user_id?`, `event_type`,
`old_value?`, `new_value?`, `created_at` - Record assignment, status,
priority changes and important actions. Distinguish guest submission
events.

**audit_logs** - `id`, `actor_user_id?`, `action`, `entity_type`,
`entity_id?`, `metadata?`, `created_at` - Avoid passwords, tokens, and
unnecessary personal data in metadata.

**notifications** (optional for MVP) - `id`, `recipient_user_id`,
`type`, `payload`, `read_at?`, `created_at`

### Enumerations

``` text
UserRole: SUPPORT, ADMIN
TicketStatus: OPEN, ASSIGNED, IN_PROGRESS, PENDING, RESOLVED, CLOSED
TicketPriority: LOW, MEDIUM, HIGH, CRITICAL
```

**Default priority:** MEDIUM, set by the backend. Do not ask a
nontechnical employee to judge technical severity in the wizard. IT can
change it later.

### Database rules

-   Generate `HD-YYYY-NNNNNN` ticket numbers using a transaction-safe
    sequence/counter. Do not use `COUNT(*) + 1`.
-   Index ticket status, creation date, assignee, department, category,
    and ticket number as appropriate.
-   Save ticket changes and corresponding history in the same
    transaction.
-   Deactivate IT accounts, departments, and categories rather than
    deleting referenced records.
-   Document retention and privacy policies for employee contact data
    and attachments.
-   Include a seed script for one initial Admin account and sample
    departments/categories **for development only**. Production
    credentials must be provided securely, never committed.

## 8. API design

All endpoints under `/api/v1`.

### Public/internal guest endpoints

``` http
GET  /public/sites
GET  /public/business-units?siteId=...
GET  /public/departments?businessUnitId=...
GET  /public/categories
POST /public/tickets
```

Public department/category endpoints return only active items and safe
fields. Guest ticket creation accepts only whitelisted fields;
ignore/reject client-provided status, priority, assignee, and internal
metadata.

### Authenticated IT endpoints

``` http
POST /auth/login
POST /auth/logout
GET  /auth/me

GET   /tickets
GET   /tickets/:id
PATCH /tickets/:id
PATCH /tickets/:id/assign
PATCH /tickets/:id/status
POST  /tickets/:id/comments
GET   /tickets/:id/events
POST  /tickets/:id/attachments
GET   /tickets/:id/attachments/:attachmentId

GET /dashboard/summary

GET/POST/PATCH /users
GET/POST/PATCH /sites
GET/POST/PATCH /business-units
GET/POST/PATCH /departments
GET/POST/PATCH /categories
GET /audit-logs
```

Use guards, DTO validation, pagination, safe filtering, consistent error
formats, and authorization checks on every protected route. Avoid
returning password hashes or session tokens in API responses.

## 9. Authentication and security

-   Only IT Support/Admin log in.
-   Argon2id password hashing and strong password policy.
-   Opaque server-side session cookies with `HttpOnly`, `Secure`
    (HTTPS), appropriate `SameSite`, expiry, logout revocation, and
    session rotation after login.
-   CSRF protection for authenticated state-changing requests; validate
    Origin where appropriate.
-   Login rate limiting, audit of failed attempts, and careful error
    messages.
-   No public IT account registration endpoint.
-   Role-based access checks on every IT API.
-   Restrict CORS to intended origins, or use same-origin `/api/v1`
    routing.
-   Helmet/security headers, CSP appropriate to Vite output, dependency
    scanning, least privilege.
-   Keep `.env`, certificates, database dumps, and uploads out of Git.
-   Validate and protect uploads. Consider malware scanning if
    available.
-   HTTPS with trusted internal certificate; limit access via
    LAN/VPN/firewall.
-   Backup PostgreSQL and attachments, retain backups off-host, test
    restoration.
-   Protect personal contact details and restrict log retention.

## 10. Project structure

``` text
it-helpdesk/
├── about.md
├── apps/
│   ├── web/
│   │   ├── src/
│   │   │   ├── app/{router,providers}/
│   │   │   ├── components/{ui,layout}/
│   │   │   ├── features/
│   │   │   │   ├── public-ticket-wizard/
│   │   │   │   ├── auth/
│   │   │   │   ├── tickets/
│   │   │   │   ├── dashboard/
│   │   │   │   └── admin/
│   │   │   ├── lib/
│   │   │   └── main.tsx
│   │   ├── Dockerfile
│   │   └── package.json
│   └── api/
│       ├── src/
│       │   ├── auth/
│       │   ├── public-tickets/
│       │   ├── tickets/
│       │   ├── users/
│       │   ├── departments/
│       │   ├── categories/
│       │   ├── attachments/
│       │   ├── dashboard/
│       │   ├── audit/
│       │   ├── common/
│       │   └── prisma/
│       ├── prisma/{schema.prisma,migrations/,seed.ts}
│       ├── Dockerfile
│       └── package.json
├── infra/nginx/
├── scripts/{backup.sh,restore.sh}
├── compose.yaml
├── .env.example
├── .gitignore
└── README.md
```

Organize frontend code by features. Keep backend business logic in
NestJS modules/services rather than controllers.

## 11. Docker Compose and production

**Initial services:** `nginx` (React static frontend + reverse proxy),
`api` (NestJS), `postgres` (PostgreSQL). Optionally omit containerized
Nginx if the host already runs Nginx and use the existing reverse proxy
instead.

-   Pin supported image versions and keep them updated.
-   Multi-stage Dockerfiles, non-root processes where practical.
-   Database and attachments on persistent volumes.
-   Do not expose PostgreSQL publicly.
-   Health checks, restart policies, sensible resource limits, log
    rotation.
-   Use separate `.env.example` and secure real environment variables.
-   Run migrations as a controlled deployment step, not indiscriminately
    on every request.
-   Test backup and restore before rollout.
-   Keep development and production settings separate.

## 12. Development roadmap

### Phase 1 --- Foundation

-   Initialize monorepo, TypeScript, React/Vite, NestJS, Tailwind,
    shadcn/ui, Prisma, PostgreSQL.
-   Configure lint, formatting, `.env.example`, Docker Compose, health
    endpoints.
-   Establish design tokens, Thai fonts with valid licensing, responsive
    shell.
-   **Deliverable:** Local app and API run successfully, DB connected,
    no production credentials committed.

### Phase 2 --- Employee-first landing + wizard

-   Landing page with prominent ticket CTA and secondary IT login link.
-   Department and category data endpoints.
-   Step-by-step wizard, accessible form validation, review and success
    states.
-   Guest submission API with rate limiting and atomic ticket number.
-   **Deliverable:** Employee can submit a ticket without login from
    desktop or mobile.

### Phase 3 --- IT authentication and management

-   IT/Admin login, secure sessions, RBAC.
-   IT dashboard, ticket list/detail, search/filter/pagination.
-   Assignment, status changes, priority, comments, ticket history.
-   **Deliverable:** IT can manage a ticket from OPEN through CLOSED.

### Phase 4 --- Admin + files

-   Manage IT accounts, departments, and categories.
-   Secure attachments, audit logs, polished empty/error/loading states.
-   **Deliverable:** Admin can operate the system without changing code.

### Phase 5 --- Quality and security

-   Unit/integration/E2E tests, authorization tests, guest abuse tests,
    accessibility review.
-   Usability tests with older/nontechnical employees; refine wizard
    based on observations.
-   Backup/restore rehearsal and production hardening.
-   **Deliverable:** Release candidate passes acceptance criteria.

### Phase 6 --- Internal deployment

-   Integrate with Ubuntu Server Nginx, HTTPS, firewall, Docker Compose.
-   Pilot with one department, monitor errors and feedback, train IT
    staff.
-   **Deliverable:** Stable internal rollout.

## 13. Acceptance criteria

### Employee experience

-   [ ] Visiting `/` shows the ticket landing page, not a login page.
-   [ ] Employees can submit a ticket without an account.
-   [ ] The wizard displays one focused question/group at a time.
-   [ ] All controls have readable Thai labels and large click/tap
    targets.
-   [ ] Users can go back without losing answers.
-   [ ] Validation errors are clear and close to the relevant input.
-   [ ] Users can select `อื่น ๆ / ไม่แน่ใจ` if unsure of category.
-   [ ] Submission shows a unique reference number.
-   [ ] Double-clicking submit does not create duplicate tickets.
-   [ ] Wizard works on desktop/mobile and with keyboard navigation.
-   [ ] Older/nontechnical pilot users can complete submission without
    IT guidance.

### IT experience

-   [ ] IT login is clearly accessible but secondary on the homepage.
-   [ ] Only authenticated IT users can access management pages and
    APIs.
-   [ ] Support can list, search, assign, update, and close tickets.
-   [ ] Admin can manage IT accounts, departments, and categories.
-   [ ] Status changes and assignments are auditable.
-   [ ] Internal notes never appear in guest responses.

### Operational

-   [ ] PostgreSQL is not exposed to LAN.
-   [ ] Production secrets are not in Git.
-   [ ] HTTPS works with the organization's certificate.
-   [ ] Backups and restoration are tested.
-   [ ] Existing Ubuntu/Nginx services are not disrupted.

## 14. UX copy examples (Thai)

  Context            Recommended wording
  ------------------ -------------------------------
  Landing title      แจ้งปัญหาคอมพิวเตอร์ / IT Support
  Landing subtitle   แจ้งปัญหาได้ง่าย ๆ ไม่ต้องเข้าสู่ระบบ
  Primary CTA        เริ่มแจ้งปัญหา
  IT CTA             สำหรับเจ้าหน้าที่ IT
  Department step    คุณอยู่แผนกไหน?
  Requester step     ให้เจ้าหน้าที่ติดต่อใคร?
  Category step      คุณพบปัญหาเกี่ยวกับอะไร?
  Details step       เกิดปัญหาอะไรขึ้น?
  Review step        ตรวจสอบข้อมูลก่อนส่ง
  Submit             ส่งเรื่องแจ้งปัญหา
  Back               ย้อนกลับ
  Next               ถัดไป
  Success            แจ้งปัญหาสำเร็จ
  Unknown category   อื่น ๆ / ไม่แน่ใจ

## 15. First task for Codex CLI

**Start with Phase 1 only.** Inspect the repository, propose the initial
file tree and dependency versions, then implement a minimal running
stack with: 1. React + Vite + TypeScript frontend 2. Tailwind +
shadcn/ui setup 3. NestJS API with `/api/v1/health` 4. Prisma +
PostgreSQL connection and first migration 5. Docker Compose development
setup 6. A responsive Thai-language landing-page shell with `เริ่มแจ้งปัญหา`
and a smaller `สำหรับเจ้าหน้าที่ IT | เข้าสู่ระบบ` action

Do not invent a real organization name, department list, domain, or
server address. Use configurable placeholders. Do not start Phase 2
without confirming Phase 1 works.

**Product north star:** An employee who rarely uses computers should be
able to report an IT problem confidently, without asking someone how to
use the form.


## 16. Authoritative organization data: CDC and HDC

The organization has two Sites. Hierarchy: **Site → BU (Business Unit) → Subdepartment**. The leading BU numbers are internal identifiers, **never displayed to employees**. BU names are displayed exactly as written.

| Site | BU code (internal only) | BU display name | Subdepartments |
|---|---|---|---|
| CDC | 920 | CDC Fresh Food | Inventory Fresh; Inventory Frozen; Data Entry FV; Data Entry Frozen; Data Entry FD-FT; Data Entry Seafood; Asset Control Seafood; Operation FV; Operation Seafood; Operation FD-FT; Claim Fresh |
| CDC | 890 | CDC Dry Food | Inventory Dry; Data Entry; Asset Control Dry; Operation Dry; Claim Dry; Good Return |
| CDC | 995 | CDC Support | Automation; HR; Productivity & KPI |
| HDC | 894 | HDC | Operation; Support |

**Terminology:** `FV` means **Food & Vegetable**. The meaning of `FD-FT` is **not yet confirmed**; retain the literal `FD-FT` and do not invent an expansion. Preserve spelling, capitalization, and ordering of all department names.

**Database seed requirements:** Create 2 Sites, 4 BUs, and **22 subdepartments** exactly as above. Seed must be idempotent, using unique keys/upserts, and must not create duplicates when rerun. Store site, BU, and department as relational tables, not UI-hardcoded constants. Admin may manage active status and display order without deleting historical ticket relationships. Enforce Site → BU → Department consistency server-side.

## 17. Page-by-page frontend structure

**Do not create one giant file.** Each route must have a separate page component, with feature components extracted into separate files. Suggested layout:

```text
apps/web/src/
├── app/
│   ├── App.tsx
│   ├── router.tsx
│   └── providers.tsx
├── pages/
│   ├── LandingPage.tsx
│   ├── TicketWizardPage.tsx
│   ├── TicketSuccessPage.tsx
│   ├── ItLoginPage.tsx
│   ├── ItDashboardPage.tsx
│   ├── ItTicketsPage.tsx
│   ├── ItTicketDetailPage.tsx
│   ├── AdminUsersPage.tsx
│   ├── AdminSitesPage.tsx
│   ├── AdminBusinessUnitsPage.tsx
│   ├── AdminDepartmentsPage.tsx
│   ├── AdminCategoriesPage.tsx
│   └── NotFoundPage.tsx
├── features/
│   ├── ticket-wizard/
│   │   ├── components/
│   │   │   ├── SiteStep.tsx
│   │   │   ├── BusinessUnitStep.tsx
│   │   │   ├── DepartmentStep.tsx
│   │   │   ├── ContactStep.tsx
│   │   │   ├── CategoryStep.tsx
│   │   │   ├── ProblemStep.tsx
│   │   │   └── ReviewStep.tsx
│   │   ├── hooks/useTicketWizard.ts
│   │   ├── schemas/ticketWizard.schema.ts
│   │   └── api/ticketWizard.api.ts
│   ├── auth/
│   ├── tickets/
│   ├── dashboard/
│   └── organization/
├── components/{ui,layout}/
├── lib/
└── main.tsx
```

**Routes:**

| Path | Page | Access |
|---|---|---|
| `/` | LandingPage | Employee, no login |
| `/report` | TicketWizardPage | Employee, no login |
| `/report/success` | TicketSuccessPage | Employee, no login |
| `/it/login` | ItLoginPage | IT login |
| `/it/dashboard` | ItDashboardPage | IT/Admin |
| `/it/tickets` | ItTicketsPage | IT/Admin |
| `/it/tickets/:id` | ItTicketDetailPage | IT/Admin |
| `/it/admin/users` | AdminUsersPage | Admin |
| `/it/admin/sites` | AdminSitesPage | Admin |
| `/it/admin/business-units` | AdminBusinessUnitsPage | Admin |
| `/it/admin/departments` | AdminDepartmentsPage | Admin |
| `/it/admin/categories` | AdminCategoriesPage | Admin |

`App.tsx` only composes routing/providers; business logic stays in feature modules. Do not over-split trivial functions, but do not mix unrelated responsibilities. **No explanatory source-code comments**; use meaningful names, types, tests, and Markdown docs. Do not remove mandatory license notices.

## 18. Performance and UX requirements

- Route-based lazy loading for IT/Admin pages. The public landing page must not download chart, admin table, or dashboard modules.
- Each wizard question should be a separate component. The flow is **Site → BU → Subdepartment → Contact → Problem category → Details → Review → Success**. Only one focused question/group per screen. Preserve answers when navigating backward.
- Large Thai text, high contrast, at least 44×44 px touch targets, visible keyboard focus, accessible labels, 200% zoom support, and reduced-motion support.
- Show **BU names only**, not codes. Filter BUs by Site and subdepartments by BU. Clear child selections if a parent changes.
- Fetch organization options through small API endpoints and cache with TanStack Query. Never ship a giant static organization object inside page components.
- Split heavy components with `React.lazy`/router lazy loading; avoid oversized dependency bundles and excessive re-renders.
- Serve hashed JS/CSS assets with immutable cache headers, but revalidate `index.html`. Optimize fonts and images.
- Use server-side ticket pagination, filtering and sorting. Add database indexes for Site/BU/Department, assignee, status and created date; avoid Prisma N+1 queries.
- Prefer no polling or WebSockets in MVP. Use API calls only when needed and handle slow networks gracefully.
- Measure performance on representative office PCs and LAN: initial goals Lighthouse Performance ≥90, Accessibility ≥90, LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1. These are targets to validate, not guarantees.
- Keep UX senior-friendly. Avoid technical jargon, large multi-field forms, and dense layouts in employee-facing pages.

## 19. Updated Codex execution instructions

**Start with Phase 1 only**, and first show the implementation plan. Create independent page files, a minimal landing page, a separate IT login page shell, a NestJS health endpoint, Prisma models for Site/BU/Subdepartment, and an idempotent seed of the exact CDC/HDC structure. Include Docker Compose development setup, TypeScript strict mode, lint/format/test commands, and lazy route loading. Do not write source comments. Do not alter an existing Ubuntu/Nginx deployment without permission.

### New acceptance checks

- [ ] Homepage is employee ticket landing, with small secondary IT login button.
- [ ] Public ticket submission needs no login.
- [ ] Employee chooses Site, then BU name, then subdepartment, one focused screen at a time.
- [ ] CDC shows 3 BUs and HDC shows 1 BU.
- [ ] All 22 subdepartments match the supplied list exactly.
- [ ] BU codes 920, 890, 995, 894 are never visible on employee-facing pages.
- [ ] `FV` is understood as Food & Vegetable; `FD-FT` remains unexpanded.
- [ ] Each route has its own page file; IT/Admin routes are lazy-loaded.
- [ ] Generated source files contain no explanatory comments.
- [ ] Ticket creation, authorization, performance, and backup/restore have tests before production.
