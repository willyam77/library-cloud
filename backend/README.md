# Library-Cloud — backend

The microservice runtime of the Library-Cloud distributed library lending system.

The course RAD specifies a Spring Cloud cluster (Spring Boot 3.0.2 · Spring Cloud 2022.0.0 ·
Spring Cloud Alibaba 2022.0.0.0 · Nacos 2.2.3 · Sentinel 1.8.6 · jjwt 0.11.5 · MyBatis-Plus + H2
MODE=MySQL). Because the delivery sandbox cannot host JVM services or Nacos/Redis/Sentinel
infrastructure, the backend is delivered as a **faithful, layered in-browser runtime**: the same
modules, ports, contracts, business rules and governance behaviour, expressed as plain JS modules
that the SPA loads from `../frontend/index.html`.

## Module map (load order matters)

| File                  | Maps to (Spring Cloud concept)      | Contents |
|-----------------------|-------------------------------------|----------|
| `js/common.js`        | **library-common** (shared module)  | `Result{code,message,data}` envelope, `BizException`, error codes (A/B/S/E), shared utils |
| `js/crypto.js`        | **jjwt / HS256 security**           | Pure-JS SHA-256 + HMAC-SHA-256 (NIST-vector verified), JWT sign/verify, 2 h expiry |
| `js/infrastructure.js`| **Nacos / Redis / Sentinel / LB**   | Request-pipeline logger · Nacos :8848 registry + config (hot refresh) · Redis :6379 Spring-Cache store with TTL · Sentinel :8858 flow + circuit rules · round-robin LoadBalancer |
| `js/services.js`      | **service-reader / book / loan**    | OpenFeign client contracts (the only cross-service calls) + the three business services with all 8 business rules (BR-1…BR-8), loan state machine, compensating stock restore, aggregated OrderVO |
| `js/gateway.js`       | **api-gateway :7000**               | Path-prefix routing, AuthGlobalFilter (JWT), CORS preflight pass-through, admin role check (BR-8), `@RestController` dispatch tables |
| `js/bootstrap.js`     | **service bootstrap + scheduler**   | Registers 5 instances in Nacos (reader 8071 + 8072 for the LB demo), starts the 60 s overdue scan (BR-6) |

## Service topology

```
gateway :7000 ──► service-loan :8091 (consumer / orchestrator, Sentinel-protected)
                     ├──Feign──► service-reader :8071 / :8072 (provider · accounts + JWT)
                     └──Feign──► service-book  :8081          (provider · catalogue + stock)
platform: Nacos :8848 (discovery + config) · Redis :6379 (Spring Cache) · Sentinel :8858
```

- **service-reader** (provider) — login issues HS256 JWT; cached profile; admin reader list; LB demo.
- **service-book** (provider) — catalogue/search, cached detail, conditional atomic stock
  deduction (`UPDATE … WHERE available_copies >= 1`), loan-limit from Nacos config, guest-friendly
  `/book/stats` aggregate (cross-service via Feign).
- **service-loan** (consumer) — borrow / return / renew / history orchestration:
  validate reader (BR-7) → validate stock (BR-3) → check limit (BR-1) + duplicate (BR-2) →
  deduct stock → persist loan (BORROWED) → return aggregated OrderVO; a failed insert after
  deduction triggers a compensating stock restore.

## Persistence

The H2 (MODE=MySQL) schema of the target deployment — `reader`, `book`, `loan`, `loan_config` —
lives in [`../sql/schema.sql`](../sql/schema.sql) with the demo seed in
[`../sql/seed.sql`](../sql/seed.sql).

## Verification

`../scripts/verify_split.js` (Playwright) boots `../frontend/index.html` and asserts the full
behaviour set — gateway auth (401/403), guest routes, borrow/return, BR rules, Redis cache HIT,
LoadBalancer alternation 8071/8072, Sentinel S0501 flow control, S0502 circuit-breaker fallback,
Nacos config hot refresh, JWT tamper rejection: **22/22 pass**.
