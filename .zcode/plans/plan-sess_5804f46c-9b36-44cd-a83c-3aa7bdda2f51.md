# Deploy Mass Laundry POS to Vercel — fix, lean out, re-theme, ship

**Decisions (confirmed):** Neon Postgres · one Vercel project (SPA + NestJS serverless function behind `/api/*`) · remove AI endpoints & scheduled reports/GCS · full Apple-design re-theme (light mode) · I run the deploy (you complete browser logins when prompted).

---

## Phase 0 — Repo hygiene & security
- Untrack committed secrets/artifacts (`git rm --cached`): `backend/.env`, `backend/.env.demo`, `frontend/.env`, `backend/prisma/dev.db`, `backend/storage/reports/*.xlsx`; verify `.gitignore` covers them.
- Kill the package-manager conflict: delete root + `frontend/` `yarn.lock`, drop `packageManager` field → npm-only (Vercel detects by lockfile).
- Add `.nvmrc` (Node 20).
- At deploy time generate fresh `JWT_SECRET` / registration codes; flag the old `ANTHROPIC_API_KEY` that sat in git history for revocation (optional history scrub noted in handoff).

## Phase 1 — Fix the broken functionality (verified firsthand)
The frontend/backend contracts drifted; core flows 400 today:
1. **`ReceiptForm.tsx`** — send the real `CreateReceiptDto` shape (`clientId`, `clientName`, `discountPercent`, items = `{serviceId, serviceName, itemType, quantity}` only; the server recomputes prices). Map `/services` correctly (`basePriceCents`, `unit.name`, duration fields). Remove the editable "Harga" input (server ignores client prices — show read-only price from the service instead of a lying input). Use the existing unused `receiptsApi.create()`.
2. **`AdminRegistration.tsx`** — drop the stray `username` field. **`EmployeeRegistration.tsx`** — send `{name, pin, phone, address}` only; read errors from NestJS's `response.data.message` (not FastAPI-style `detail`).
3. **`CustomizationManager.tsx`** — convert all four CRUD tabs to camelCase DTO payloads.
4. **Printing** — the after-create inline template reads snake_case keys the API never returns. Consolidate the 3 duplicated print templates (ReceiptForm inline / PrintReceipt / index.html) into one shared module built on the camelCase print payload.
5. **Money units** — standardize on whole-Rupiah integers in the `*Cents` columns (matches DTO docs, `Money`, Analytics, Excel export). Remove the `/100` divisions in `RecentReceipts`/`AuditDashboard`; fix demo-seed's `8000_00`-style literals.
6. Sweep every remaining caller (`ClientSelector`, `ClientManagement`, `AuditDashboard`, reports, settings) against backend DTOs.

## Phase 2 — Backend: serverless-ready, efficient, secure
1. **Remove** `ai/` module (+ `openai` dep, QWEN env vars), reports scheduler (+ `@nestjs/schedule`), scheduled-report endpoints, `StorageService` (+ `@google-cloud/storage` dep), `ScheduledReport` model.
2. **Prisma → `postgresql`** permanently; regenerate a single Postgres baseline migration (SQLite history is disposable). Add missing indexes: `ReceiptItem(receiptId)`, `Receipt(employeeId)`, `Receipt(createdAt)`.
3. **Serverless entry**: extract shared app bootstrap from `main.ts`; add `backend/src/serverless.ts` exporting a cached `@vendia/serverless-express` handler; root `api/index.ts` requires the compiled handler.
4. **Efficiency**: batch service lookups (`findMany … in`), `groupBy` for per-employee audit, `take` limits on unbounded audit queries, validate/clamp `limit` (1–200) and all date params (YYYY-MM-DD → 400 on garbage), clamp `excel-export` range to ≤ 366 days.
5. **Security**: `@nestjs/throttler` (strict on `/auth/*` + registration); employee self-registration now requires an `EMPLOYEE_REGISTRATION_CODE` (frontend modal gains the code field, same pattern as admin); `GET /employees` behind JWT (stop leaking staff PII); Prisma `P2002` → friendly 409.

## Phase 3 — Vercel configuration
- Root `vercel.json`: `buildCommand` = prisma generate + nest build + vite build (+ `prisma migrate deploy` at build with `DATABASE_URL` present), `outputDirectory: frontend/dist`, `/api/(.*)` → `api/index` function (1024 MB, `maxDuration: 60`), SPA fallback rewrite → `/index.html`. Verify Prisma engine bundling on the first deploy (add `includeFiles` if needed).
- `apiClient`: same-origin default when `VITE_BACKEND_URL` is unset (keeps localhost default in dev).
- Env vars: `DATABASE_URL`, `JWT_SECRET`, `ADMIN_REGISTRATION_CODE`, `EMPLOYEE_REGISTRATION_CODE`, `ALLOWED_ORIGINS`.

## Phase 4 — Frontend performance & cleanup
- `React.lazy` + Suspense for all 7 routes; Vite `manualChunks` (recharts, framer-motion, esc-pos/printing) — biggest bundle win.
- System font stack via re-theme → delete both Google Fonts loads (render-blocking ×2, offline-broken).
- `index.html`: replace 6 copies of the base64 logo with one `public/logo.svg` + real PNG manifest icons; remove emergent.sh badge CSS, PostHog snippet, `no-cache` metas; fix `user-scalable=no` (WCAG).
- Remove the no-op service worker + the "offline" install-banner claim.
- New `GET /reports/daily-range?from&to` (one grouped query) replaces the 7-parallel-requests week chart; optimistic status updates in `RecentReceipts`. No new deps.
- Delete dead `ServiceItemsManagement.tsx`; a11y fixes (sidebar `:focus-within`, `--ink-faint` contrast, tabs `aria-controls`, modal focus restore).

## Phase 5 — Apple-design re-theme (per apple-design skill)
- **Deference**: translucent chrome — `backdrop-filter: blur(20px) saturate(180%)` sidebar/topbar/bottom-nav with hairline edges and scroll-edge fades; flat calm surfaces replace `gradient-chrome`/`gradient-brand`/`shadow-glow`/`metric-tile` bloom; layered ambient shadows; one radius family (10/14/20); single accent.
- **Typography**: platform system stack (SF Pro on Apple — §15), size-specific tracking, weight-driven hierarchy, body 15→16px.
- **Motion**: critically damped springs by default (`bounce 0`, response ~0.3–0.4s), bounce only on momentum gestures, cross-fade route transitions; keep existing reduced-motion discipline; add `prefers-reduced-transparency` fallback for materials.
- Update `DESIGN.md` to the new language.

## Phase 6 — Verification (gate before deploy)
- Root install; backend unit + e2e green (add e2e: receipt create happy-path, catalog CRUD, auth); frontend vitest; both `tsc` builds.
- Demo seed + full local browser walkthrough of every flow (login → create receipt → status → print → clients → catalog → reports/Excel → audit → settings); fix what surfaces. Bundle-size before/after.

## Phase 7 — Deploy (I run it; you do browser logins once)
- Create Neon project → `DATABASE_URL`; import repo into Vercel (root directory = repo root), set env vars, deploy; seed prod DB (settings + bootstrap admin PIN); live smoke test on the URL.

**You get:** live URL, credentials checklist (incl. revoking the old leaked API key), and a summary of removed weight (deps: `openai`, `@google-cloud/storage`, `@nestjs/schedule`, Google Fonts; dead components; N+1 queries).