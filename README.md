# HALO POINTS Railway Phase 1 (SEND ONLY)

## PART A: Backend folder tree

```text
backend/
  .env.example
  .gitignore
  package.json
  railway.json
  server.js
sql/
  schema.sql
userscript/
  HALO_POINTS_phase1_patch.js
README.md
```

## PART B: Backend files

See `backend/*` in this repository.

## PART C: SQL schema

Run:

```bash
psql "$DATABASE_URL" -f sql/schema.sql
```

## PART D: Userscript patch

Apply snippets from:

- `userscript/HALO_POINTS_phase1_patch.js`

This patch is SEND-ONLY and does not add restore/sync logic.

## PART E: Railway deployment steps

1. Configure git identity:

```bash
git config --global user.name "Novae0"
git config --global user.email "willowpau3@gmail.com"
```

2. Create repo and push:

```bash
git init
git add .
git commit -m "feat: HALO POINTS Railway phase 1 send-only backend and uploader patch"
git branch -M main
git remote add origin https://github.com/Novae0/halo-points-railway-phase1.git
git push -u origin main
```

3. In Railway:
- New Project -> Deploy from GitHub -> select `Novae0/halo-points-railway-phase1`
- Add PostgreSQL service.
- Set env vars in backend service:
  - `DATABASE_URL` (from Railway Postgres)
  - `AUTH_TOKENS` (long random token)
  - `PORT=3000`

4. Open Railway Postgres query editor and run `sql/schema.sql`.

5. Copy backend public URL (for userscript `halo_railway_url`).

## PART F: Test upload success

1. Health check:

```bash
curl https://YOUR-APP.up.railway.app/health
```

2. Upload test:

```bash
curl -X POST https://YOUR-APP.up.railway.app/api/upload \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "external_user_id":"123456",
    "script_version":"9.3.7",
    "payload_timestamp":"2026-05-02T00:00:00.000Z",
    "processed_logs":{},
    "debts_data":{},
    "rewards_data":{},
    "redemption_history":[],
    "panel_state":{"minimized":true,"rewardsCollapsed":true},
    "api_key_present":false,
    "source":"tampermonkey"
  }'
```

3. Verify insert:

```sql
SELECT h.id, u.external_user_id, h.uploaded_at, h.script_version, h.payload_size
FROM halo_uploads h
JOIN users u ON u.id = h.user_id
ORDER BY h.id DESC
LIMIT 10;
```
