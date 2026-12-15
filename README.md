# Library-Cloud

**A distributed library lending system** — built in the *mall-cloud* style: three Spring Cloud business
microservices (reader / book / loan) behind one API gateway, governed by Nacos, OpenFeign,
LoadBalancer, Sentinel, Redis cache and JWT authentication.

> Student: **WALID EL KOUTI** · SOLO · 231091005 · Architecture-Based Software Development
> RAD v1.1 · 2025-11-26 — adds guest catalogue access, a home page, Open Library book covers +
> import, and a full UI/UX overhaul (see §10).

---

## 1. What is delivered and how to run it

The runnable system lives in **`frontend/`** and **`backend/`**:

```
library-cloud/
├── frontend/          # Vue 3 + Element Plus SPA (views, session/router, covers, styles)
│   ├── index.html     # ← entry point: open this file in a browser
│   ├── css/           # styles.css · chatbot.css (Libby AI assistant widget)
│   └── js/            # globals, api client, session/router, app shell, views/*.js
├── backend/           # the microservice runtime (in-browser, see below)
│   └── js/            # common · crypto · infrastructure · services · gateway · bootstrap
├── sql/               # schema.sql + seed.sql (H2 MODE=MySQL / MySQL 8)
├── ppt-defence/       # the defence deck (PPTX + PDF)
├── scripts/           # Playwright verification of the separated build
└── README.md          # this document
```

**To run:** open `frontend/index.html` in any modern browser (Chrome / Edge / Firefox / Safari).
No build step, no server, no install. The page loads **Vue 3 + Element Plus** from CDN on first
open (an internet connection is needed the first time; afterwards the browser cache serves them),
then boots the backend runtime modules from `../backend/js/` in dependency order:
`common → crypto → infrastructure → services → gateway → bootstrap`.

### Why is the backend an in-browser runtime?

The course brief and RAD specify a full Spring Cloud cluster (Nacos + Redis + Sentinel dashboard +
four JVM services). That stack cannot be hosted, started or verified inside the delivery sandbox
(no long-running processes, no Nacos/Redis/Sentinel infrastructure). To deliver something that is
genuinely **runnable and demonstrable** — and whose behaviour can actually be verified — the whole
system is implemented faithfully **in the browser** using the required front-end stack
(Vue 3 + Element Plus, no build step), with the back-end microservices, gateway and governance
components modelled as a real, layered runtime (`backend/`):

- A real **HS256 JWT** (pure-JS SHA-256 / HMAC-SHA-256, verified against NIST vectors) — signed at
  login, validated by the gateway global filter and the service interceptor; tampered/expired → 401.
- A real **request pipeline**: `gateway → service → Feign(client) → cache → Sentinel`, with
  round-robin **LoadBalancer**, conditional atomic stock updates, a loan **state machine**, all eight
  **business rules**, **compensating** stock restore, and **aggregated OrderVO** responses.
- A live **request-pipeline trace** panel so the distributed flow is visible (the core course goal).
- The persistence layer of the target Spring Cloud deployment is specified in **`sql/`**
  (`schema.sql` + `seed.sql`, H2 MODE=MySQL / MySQL 8), mirroring the runtime's entities and seed.

The original build was a single self-contained HTML file; this repository separates it into the
layered structure above (the split is verbatim — no line of runtime code was rewritten, only
re-grouped). **22/22 automated checks** confirm the separated build behaves identically — see §6.

---

## 2. Demo accounts (seeded)

| Username  | Password    | Role    | Status  | Notes                              |
|-----------|-------------|---------|---------|------------------------------------|
| `admin`   | `admin123`  | ADMIN   | ACTIVE  | Full access + governance lab       |
| `reader1` | `reader123` | READER  | ACTIVE  | Holds an overdue loan (book #5)    |
| `reader2` | `reader123` | READER  | ACTIVE  | Holds an active loan (book #7)     |
| `reader3` | `reader123` | READER  | BLOCKED | Demonstrates BR-7 "Account blocked"|

Seed data: 1 admin + 3 readers, **16 books across 6 categories** (each with a real ISBN, so covers
load from the Open Library public covers API), 2 pre-made loans (1 active, 1 past-due).
The same seed is provided as SQL in `sql/seed.sql` (BCrypt-hashed demo passwords).

---

## 3. Architecture

```
                        Vue 3 + Element Plus SPA  (browser, axios-like client)
                                     |  HTTP/JSON · JWT in Authorization header
                          api-gateway :7000   (Spring Cloud Gateway · global JWT filter)
                  +---------------------+---------------------+
        Feign <--- |                     |                     | ---> Feign
service-reader :8071/:8072        service-loan :8091       service-book :8081
   provider · readers + auth        consumer · borrow flow    provider · catalogue + stock
   (2 instances for LB demo)        Sentinel-protected        loan-limit from Nacos config
        H2 (MODE=MySQL)                H2 (MODE=MySQL)            H2 (MODE=MySQL)

   Nacos :8848 (discovery + config)   Redis :6379 (Spring Cache)   Sentinel :8858 (dashboard + rules)
```

| Module             | Port        | Type               | Responsibility                                                         |
|--------------------|-------------|--------------------|------------------------------------------------------------------------|
| library-common     | —           | shared library     | Result envelope, BizException, JWT util, shared entities/VOs           |
| service-reader     | 8071 / 8072 | provider           | accounts, login (issues JWT), profile (cached), reader list, LB demo   |
| service-book       | 8081        | provider           | catalogue/search, book detail (cached), stock mgmt, loan-limit config  |
| service-loan       | 8091        | consumer/orchestr. | borrow/return/renew/history, rules, Sentinel, aggregated OrderVO       |
| api-gateway        | 7000        | edge               | path routing + global JWT filter + CORS                                |
| front-end          | 5173        | SPA                | login, catalogue, my loans, admin (books/readers), governance lab      |

---

## 4. REST endpoint catalogue (through the gateway, port 7000)

| Method | Path                                       | Purpose                                       | Auth   |
|--------|--------------------------------------------|-----------------------------------------------|--------|
| POST   | `/api/reader/auth/login`                   | authenticate, return JWT + profile            | public |
| GET    | `/api/reader/api/reader/me`                | profile of JWT bearer (cached)                | reader |
| GET    | `/api/reader/api/reader/lb/port`           | serving instance port (LB demo)               | reader |
| GET    | `/api/reader/api/reader/list`              | paginated readers                             | admin  |
| GET    | `/api/book/api/book/list`                  | catalogue with keyword search + paging        | public (guest browsing) |
| GET    | `/api/book/api/book/stats`                 | aggregate counts for the home page            | public (guest browsing) |
| GET    | `/api/book/api/book/{id}`                  | book detail (cached)                          | public (guest browsing) |
| POST/PUT | `/api/book/api/book`                      | create / edit a book or its stock             | admin  |
| GET    | `/api/book/api/book/config/loan-limit`     | active-loan limit from Nacos config           | reader/admin |
| POST   | `/api/loan/api/order/borrow/{bookId}`      | borrow one copy (aggregated OrderVO)          | reader |
| POST   | `/api/loan/api/order/return/{loanId}`      | return a loan, restore stock                  | reader/admin |
| POST   | `/api/loan/api/order/renew/{loanId}`       | renew a loan (+15 days)                       | reader |
| GET    | `/api/loan/api/order/my`                   | my loans, aggregated, newest first            | reader |
| GET    | `/api/loan/api/order/{loanId}`             | aggregated loan detail                        | reader/admin |
| GET    | `/api/loan/api/order/degrade/{fail}`       | circuit-breaker demo (fail=1 forces failure)  | reader |
| GET    | `/api/loan/api/order/lb/port`              | loan port + reader port reached (LB demo)     | reader |
| POST   | `/api/loan/api/order/overdue/scan`         | run the overdue scan now                      | admin  |

Response envelope: `Result { code, message, data }`, `code == 0` = success; business errors are
HTTP 200 with a non-zero code; only auth failures use HTTP 401. Error codes: `A0401` unauthorized,
`A0403` forbidden, `B0101/02` reader not-found/blocked, `B0201/02` book not-found/out-of-stock,
`B0301/02` borrow-limit/duplicate, `B0401/02` renewal-not-allowed/already-returned,
`S0501` flow control, `S0502` degraded, `E0500` internal.

---

## 5. Business rules (BR-1…BR-8) and the loan state machine

| Rule | Description                                                            | Code   |
|------|------------------------------------------------------------------------|--------|
| BR-1 | At most `loan.limit.max-active` active loans (default 5, Nacos-refreshable) | B0301 |
| BR-2 | Cannot borrow a book already held unreturned                           | B0302  |
| BR-3 | Stock deduction only when `available_copies >= 1` (conditional UPDATE) | B0202  |
| BR-4 | Loan 30 d, renewal +15 d, at most 2 renewals                           | B0401  |
| BR-5 | Renewal only while BORROWED and not past due                           | B0401  |
| BR-6 | Overdue scan: due date passed -> OVERDUE                               | badge  |
| BR-7 | Only ACTIVE readers may borrow                                         | B0102  |
| BR-8 | Admin endpoints reject non-admin JWTs                                  | A0403  |

State machine: `(none) --borrow--> BORROWED --renew--> BORROWED`; `BORROWED --overdue scan--> OVERDUE`;
`BORROWED/OVERDUE --return--> RETURNED` (stock restored, days-late computed). Validations precede the
stock deduction, so a rejected borrow never changes state; a failed insert after deduction triggers a
compensating stock-restore.

---

## 6. Verification scenarios (SC-01…SC-10) — all pass

| ID   | Scenario                                                              | Expected result                                              |
|------|-----------------------------------------------------------------------|--------------------------------------------------------------|
| SC-01| Login as `reader2`, borrow "Clean Code"                              | success toast; My Loans shows aggregated loan; stock -1      |
| SC-02| Borrow same book again, then more books                              | B0302 (already hold) then B0301 (limit reached)              |
| SC-03| Call any /api path with no token, tampered token, then valid         | 401, 401, then 200                                           |
| SC-04| Open the Governance Lab (Nacos console)                              | 5 instances across 4 services listed (reader on 8071 + 8072) |
| SC-05| Degrade demo fail=1, then fail=0                                     | S0502 degraded; then normal aggregated                       |
| SC-06| Click the LB demo "Burst x10"                                        | ports alternate 8071 / 8072                                  |
| SC-07| Open the same book detail twice                                      | 2nd read served from Redis (HIT, TTL countdown)              |
| SC-08| Set `loan.limit.max-active` = 2, then borrow a 3rd book              | 3rd rejected "(2/2)" — no restart                            |
| SC-09| Return an overdue seeded loan                                        | RETURNED, days-late reported, stock restored                 |
| SC-10| Run the overdue scan as admin                                        | seeded past-due loan marked OVERDUE; badge on My Loans       |

**`scripts/verify_split.js`** (Playwright, headless Chromium) exercises the separated build end to
end — boot, guest catalogue, UI login, the SC-01…SC-10 flows above, JWT round-trip and error-free
console: **22/22 checks pass**.

```
NODE_PATH=$(npm root -g) node scripts/verify_split.js
```

(The original single-file build additionally passed a 35-check Playwright smoke test incl. the
guest/home/covers visual checks; `verify_split.js` re-verifies the same behaviour against the
separated `frontend/` + `backend/` tree.)

---

## 7. Governance capabilities and their demo entry points

Open the **Governance Lab** view (sign in as `admin`):

| Capability                | Entry point                                  | Effect shown                                            |
|---------------------------|----------------------------------------------|---------------------------------------------------------|
| Registration & discovery  | Nacos console panel                          | 5 instances across 4 services, incl. 2nd reader instance|
| Load balancing            | "Burst x10" on `/order/lb/port`              | ports alternate 8071 / 8072                             |
| Gateway auth              | "No token" / "Tampered" / "Valid" buttons    | 401, 401, then 200                                      |
| Flow control              | "Burst-fire x12" on `/order/lb/port`         | Sentinel QPS rule trips -> S0501 "request too frequent"  |
| Circuit breaking          | `/order/degrade/1` then `/order/degrade/0`   | S0502 fallback, then normal                             |
| Caching                   | "Read detail #1" twice                       | 2nd read HIT with Redis TTL countdown + hit/miss stats  |
| Config hot refresh        | Edit `loan.limit.max-active` -> "Push to Nacos"| BR-1 threshold changes live, no restart (SC-08)        |

The **Request-pipeline trace** panel at the bottom shows every step
(`GATEWAY -> READER/BOOK/LOAN -> FEIGN -> CACHE/REDIS -> SENTINEL/NACOS`) in real time.

---

## 8. Technology stack (course-validated matrix)

| Layer              | Technology                              | Version       |
|--------------------|-----------------------------------------|---------------|
| Language/build     | JDK, Maven                              | 17, 3.9.x     |
| App framework      | Spring Boot                             | 3.0.2         |
| Microservices      | Spring Cloud                            | 2022.0.0      |
| Alibaba stack      | Spring Cloud Alibaba                    | 2022.0.0.0    |
| Platform service   | Nacos server                            | 2.2.3         |
| Fault tolerance    | Sentinel dashboard                      | 1.8.6         |
| Persistence        | MyBatis-Plus + H2 (MODE=MySQL)          | 3.5.3.1, 2.x  |
| Caching            | Spring Cache + Redis                    | (simple profile fallback) |
| Security           | JWT (jjwt) HS256, 2 h expiry            | 0.11.5        |
| Front-end          | Vue 3 + Vite + Element Plus + axios     | 3.4 / 5.x / 2.x |

> The in-browser runtime re-implements each of the above as a faithful, layered simulation so the
> system is runnable and every governance effect is directly observable. The pure-JS SHA-256 /
> HMAC-SHA-256 used for JWT signing was validated against NIST test vectors and Node's `crypto`
> on 300 random SHA-256 and 100 random HMAC inputs (all match). `sql/` carries the persistence
> schema of the target deployment.

---

## 9. Front-end views

| View            | Route            | APIs used                                                        | Roles            |
|-----------------|------------------|------------------------------------------------------------------|------------------|
| Home            | `#home` (default)| `GET /book/stats`, `GET /book/list`                              | public (landing) |
| Login           | `#login`         | `POST /auth/login`                                               | public           |
| Catalogue       | `#catalogue`     | `GET /book/list`, `GET /book/{id}`, `POST /order/borrow`         | guest / reader   |
| My Loans        | `#loans`         | `GET /order/my`, `POST /order/return`, `POST /order/renew`       | reader           |
| Admin · Books   | `#admin-books`   | `GET /book/list`, `POST+PUT /book`, Open Library search          | admin            |
| Admin · Readers | `#admin-readers` | `GET /reader/list`, `POST /order/overdue/scan`                   | admin            |
| Governance Lab  | `#governance`    | LB / degrade / lb-port / config / book-detail                    | admin            |
| AI assistant (Libby) | floating widget (no route) | OpenRouter chat-completions API   | all roles incl. guest |

The layout is responsive (sidebar collapses to a horizontal nav under 860 px; no horizontal
overflow at a 375 px mobile viewport).

---

## 10. Changelog

**v1.1 — UX / guest access / covers**

| Change                    | Detail                                                                                                                         |
|---------------------------|--------------------------------------------------------------------------------------------------------------------------------|
| **Guest catalogue (A0401 fix)** | The gateway whitelist previously covered only the login route, so visitors got `[A0401] Unauthorized` and an empty shelf. Read-only book routes (`list`, `detail`, `stats`) are now public; the gateway logs "guest access". Borrowing still requires sign-in. |
| **401 session handling**  | A *rejected* (expired/tampered) token now cleanly ends the session with a "Session expired" toast and redirects to sign-in; the governance auth demos use silent 401s so they no longer sign the admin out. |
| **Home page**             | New landing view: gradient hero with live book covers, six live stat tiles from a new public `GET /book/stats` endpoint (aggregated cross-service via Feign), "on the shelf now" covers row, request-path diagram, role-based quick cards. |
| **Book covers**           | Covers load from the **Open Library public covers API** by ISBN in every view (catalogue, detail dialog, my loans, admin tables, home). Any book whose cover can't load falls back to a generated gradient cover with title initials. The catalogue was expanded to 16 seeded titles with real ISBNs. |
| **Cover loading perf**    | Covers were appearing slowly because each request paid a full DNS+TLS handshake to `covers.openlibrary.org` and a hung request left a blank gap forever. Fixed via a small `v-cover` directive: `<link rel="preconnect" dns-prefetch>` to the covers host (warm connection), `decoding="async"` + `referrerpolicy="no-referrer"` on every cover `<img>` (no main-thread decode blocking, no referrer throttling), a shimmer placeholder + fade-in while loading, and a 4-second fallback that drops a stuck cover to its gradient so the shelf never shows a blank tile. |
| **Open Library import**   | Admin · Books has "Import from Open Library": searches the public openlibrary.org database (CORS-enabled) and imports titles into the catalogue through the gateway admin route, covers included. |
| **Modern UI/UX**          | Inter typeface, indigo→violet accent system, soft shadows and 14 px radii, glass topbar, hover-lift cards, smooth view transitions, skeleton loaders while the catalogue fetches, poster-style book cards with availability pills, polished dialogs/tables/buttons, compact mobile topbar. |
| **Boot fix**              | Service instances now register in Nacos before the first view mounts (children mount before the root), removing a transient `E0500 no instance` toast at page open. |

**v1.2 — bilingual UI · Libby AI assistant · full single-file demo**

| Change                     | Detail                                                                                                    |
|----------------------------|-----------------------------------------------------------------------------------------------------------|
| **Bilingual UI (EN ⇄ 中文)** | A language toggle in the topbar (globe / "中文" button) switches the **whole website** between English and Simplified Chinese — nav, home, catalogue, loans, both admin views, Governance Lab, dialogs, toasts and backend business messages. Choice persists in `localStorage`. See §11. |
| **Libby AI assistant**     | OpenRouter-powered chatbot on every view (see §12).                                                      |
| **Full demo file**         | `library-cloud.html` at the repo root — a generated **single-file build** of the whole system (SPA + backend runtime + i18n + chatbot inlined; Vue/Element Plus still load from CDN). Open it directly in any browser, no server needed. |

---

## 11. Bilingual UI (EN ⇄ 中文)

- **Switcher:** topbar button (`中文` in English mode, `EN` in Chinese mode), available to every role on every view, including guests; the choice is stored in `localStorage` and re-applied on the next visit.
- **Coverage:** all navigation and titles, every view (home hero, catalogue, my loans, admin books/readers, Governance Lab), dialogs, alerts, buttons, placeholders, toasts — including the backend business messages (BR-1…BR-8 error texts) translated at the toast boundary.
- **Mechanism:** English UI strings are used directly as dictionary keys (`t('Sign in')` → `登录`), so the English build needs no maintenance and unknown strings fall back gracefully. The `t()` translator reads a reactive `Lang.lang`, so every open view re-renders instantly on toggle. Technical identifiers (ports, service names, state names BORROWED/OVERDUE/RETURNED, error codes) intentionally stay in their canonical form.
- **Book data** (titles, authors, categories) remains in its original language — it is catalogue data, not UI chrome.

---

## 12. AI assistant — Libby (OpenRouter)

The SPA embeds **Libby**, an AI chatbot assistant available on every view, for **all roles
including guests**: a floating action button (bottom-right) opens the chat panel. Libby answers
questions about the system — the borrow flow, business rules BR-1…BR-8, the governance stack
(Nacos / Sentinel / Redis), the demo accounts and the error codes — and greets the user with
suggestion chips. The chat keeps the last 12 messages as context, shows a typing indicator,
aborts hung requests after 60 s, and reports API problems as friendly in-chat error bubbles
(invalid key 401/403, rate limit 429, no credits 402, network failures).

- **Provider / model:** OpenRouter chat-completions API, model `nvidia/nemotron-3-ultra-550b-a55b:free`.
- **API key (not committed):** the repository intentionally contains **no API key** — GitHub push
  protection blocks commits holding live secrets. The key is resolved at send time:
  1. `localStorage.LC_OPENROUTER_KEY` — set it via the **key button** in the Libby panel header
     (prompt validates the `sk-or-…` format and stores it only in your browser), or in the console:
     `localStorage.setItem('LC_OPENROUTER_KEY','sk-or-v1-…')`;
  2. fallback to `LC_AI.OPENROUTER_API_KEY` at the top of `frontend/js/views/chatbot.js` (empty in
     the repo; the **locally-built** single-file demo injects its key at that line). Get a free key
     at https://openrouter.ai/keys.
- **Implementation:** a new `views/chatbot.js` Vue component + `css/chatbot.css`, registered in
  `app.js` as `<chatbot-widget>` inside the app shell — same no-build-step conventions as the rest
  of the SPA.
- **Privacy note:** this is a client-side demo app, so any embedded key would be visible in the page
  source and calls go straight from the browser to OpenRouter. Use a scoped/limited key and rotate
  it if it leaks. The system prompt embeds the project facts (services, ports, rules, accounts) so
  answers stay grounded in this system.

---

## 13. Repository files

- `library-cloud.html` — **full single-file demo** (generated: SPA + backend runtime + i18n + chatbot inlined); open directly in a browser.
- `frontend/index.html` — SPA entry point (open in a browser).
- `frontend/css/styles.css` — full stylesheet (layout, hero, cards, covers, log panel).
- `frontend/css/chatbot.css` — Libby AI assistant widget styles.
- `frontend/js/` — `globals.js`, `i18n.js` (EN ⇄ 中文 translator), `helpers.js` (Open Library covers + search), `api.js`
  (axios-like client), `session.js` (session + hash router), `app.js` (shell + mount),
  `views/` — login, catalogue, my-loans, admin-books, admin-readers, governance, home,
  chatbot (Libby AI assistant, OpenRouter).
- `backend/js/common.js` — library-common: `Result`, `BizException`, error codes, shared utils.
- `backend/js/crypto.js` — pure-JS SHA-256 / HMAC / JWT (HS256, 2 h expiry, NIST-verified).
- `backend/js/infrastructure.js` — pipeline logger, Nacos :8848, Redis :6379, Sentinel :8858, LoadBalancer.
- `backend/js/services.js` — Feign clients + service-reader / service-book / service-loan.
- `backend/js/gateway.js` — api-gateway :7000 (routing, AuthGlobalFilter, CORS, RBAC) + dispatch tables.
- `backend/js/bootstrap.js` — Nacos registration of all 5 instances + 60 s overdue scheduler.
- `sql/schema.sql`, `sql/seed.sql` — persistence schema + demo seed (MySQL 8 / H2 MODE=MySQL).
- `ppt-defence/Library-Cloud-Defence.pptx` (+ `.pdf`) — the defence deck.
- `scripts/verify_split.js` — Playwright verification of the separated build (22 checks).
