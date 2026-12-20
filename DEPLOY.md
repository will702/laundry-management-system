# Deploying Mass Laundry POS — Vercel + Neon

The app deploys as **one Vercel project with two services** (see `vercel.json`):

| Piece | Where | Notes |
|-------|-------|-------|
| Frontend (Vite SPA) | Vercel service `frontend` | Static + SPA fallback rewrite, same domain as the API. |
| Backend (NestJS API) | Vercel service `backend` | `backend/dist/serverless.js` function behind `/api/*`, region `pdx1`. |
| Database | **Neon Postgres** (`mass-laundry` project, `aws-us-west-2`) | Migrations run via `prisma migrate deploy` in the backend build. |

Production URL: **https://mass-laundry.vercel.app**

## Deploy

```bash
vercel deploy --prod
```

That's it — the build generates the Prisma client, builds both services, and
applies pending migrations. Environment variables live in the Vercel project
(`vercel env ls`):

- `DATABASE_URL` — Neon connection string (`?sslmode=require`)
- `JWT_SECRET` — strong random secret
- `ADMIN_REGISTRATION_CODE` — code for the admin registration modal
- `EMPLOYEE_REGISTRATION_CODE` — code for employee self-registration (unset = disabled)
- `ALLOWED_ORIGINS` — CORS allowlist (same-origin prod traffic doesn't need the domain, but keep it updated for the Capacitor app)

Local copies of these live in `backend/.env` (gitignored).

## Database operations

```bash
cd backend
npm run db:migrate:prod   # prisma migrate deploy
npm run db:seed           # settings + optional bootstrap admin (BOOTSTRAP_ADMIN_PIN)
npm run db:demo-seed      # full demo dataset (resets all data!)
```

## Notes

- **Money convention:** `*Cents` columns store whole Rupiah (Rp 8.000 = `8000`). Never divide by 100.
- **Function region** `pdx1` matches the Neon `aws-us-west-2` endpoint (~2 ms function↔DB).
- The old GCP path (Cloud Run + Cloud SQL + Firebase Hosting + GCS) was removed along with the in-process cron, scheduled reports, and the AI endpoints.
