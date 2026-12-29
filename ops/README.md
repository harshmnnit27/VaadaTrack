# Running VaadaTrack

## Validate a release

From the repository root run `./ops/smoke.sh` with Docker Compose and Node 22. It builds both images in a separate project, uses a disposable MongoDB instance and dummy credentials, and checks Nginx, readiness, cache behaviour, registration and account access. It binds only to loopback on port 13060 by default. It removes its project and volumes on exit. Registration uses the application’s OTP service with a local delivery callback. The test checks missing, valid and reused codes without sending email. No real AI calls are made. CI runs the same check after unit tests.

## Before a public release

Run these commands from the repository root with Node 22 and Docker Compose. Use a separate production environment file outside the checkout. Keep its path exported for all subsequent Compose commands.

```sh
export BACKEND_ENV_FILE=/path/to/production.env
npm ci --prefix backend --omit=dev
npm run check:production
docker compose build
docker compose run --rm --no-deps backend node utils/preflight.js --online
```

The first check inspects the effective Compose environment locally, including browser origins, database URI, JWT settings, AI key presence and SMTP configuration. Set `FRONTEND_URL` to your public HTTPS origin without a path. Use a database hostname reachable from inside Docker. The local HTTP development origin will fail the public release check by design.

The online check uses the selected backend image to ping MongoDB and authenticate to SMTP without sending mail. Neither check verifies inbox delivery, database write permissions or AI provider access. If a check fails, fix the reported setting or connectivity problem and rerun before releasing. Avoid printing or saving the resolved Compose configuration because it contains secrets.

## Deploy a single instance

1. Supply a host-only backend environment file using the keys in `backend/.env.example`. Set `BACKEND_ENV_FILE` if it lives outside the checkout. Use a separate database and secrets for each environment. Changing the JWT secret invalidates existing sessions.
2. Set the exact public origin including scheme and any nonstandard port. Use comma-separated `ALLOWED_ORIGINS` for additional browser origins. The Docker frontend uses the same origin for the API.
3. Place a TLS reverse proxy on the same host in front of the loopback web port. Pass through the Host header, allow 25 MB request bodies and disable buffering for streaming. Compose keeps the API internal. The included Nginx replaces forwarded addresses and Express trusts one hop. With an additional upstream proxy, client IP limits can be shared. Configure trusted real-IP handling for that proxy before scaling traffic.
4. Record the previous release and take a database snapshot. Run `docker compose config -q`, then `docker compose up -d --build --wait`. Check `docker compose ps` and `curl -fsS http://127.0.0.1:3000/api/health`. Verify account login, one chat reply and a PDF citation with public test data. The first embedding request needs model download access. Model files persist in the models volume.
5. Roll back by rebuilding the prior release with the same runtime configuration. Check the prior release's schema compatibility first. Keep database recovery independent of application rollback.

## After a release

Run `npm run check:site -- https://your-public-domain.example` against the final HTTPS origin. The probe follows no redirects and performs only GET requests. It checks browser routing, the script bundle, static caching, install and offline assets, API liveness, database readiness and anonymous access restrictions. It exits with a nonzero status on failure. Use the same command after rollback. A passing probe still requires a manual registration and password reset with a controlled inbox to confirm delivery.

## Observe and recover

- Probe `/api/live` for process availability and `/api/health` for MongoDB connection state. An unhealthy container needs investigation. Compose restart policies act on process exits.
- **Admin → Monitoring** refreshes process counters every 30 seconds via `/api/metrics`. Requests include health probes. Correlate the response header `X-Request-ID` with the production API's JSON logs. Configure log retention and external uptime alerts in the hosting environment.
- Public party lists and overview totals cache for up to 30 seconds. Successful relevant writes invalidate both entries. Caches, rate limits, the serial indexing queue and counters are local to each API process. Shared limits and durable job storage are needed before operating multiple replicas.
- Shutdown drains requests and indexing for up to 45 seconds. If the process is killed, check manifests left in processing and use the admin reindex action. Use a database snapshot schedule covering all collections, including manifestoPDFs.files and manifestoPDFs.chunks. Restore into an isolated database periodically and verify a document, its PDF, status history and account data before relying on a backup.

## Existing Vercel and Render deployment

The public frontend is https://vaada-track-ten.vercel.app and uses https://vaadatrack.onrender.com/api. Run `npm run check:live` from the repository root to check both hosts, including the API response headers for the frontend origin. The probe stops at the first failed check.

Use `frontend` as the Vercel project root with `REACT_APP_API_URL=https://vaadatrack.onrender.com/api`. The frontend Vercel configuration contains the API origin in its browser policy. Keep both settings in sync when changing hosts. Set `FRONTEND_URL=https://vaada-track-ten.vercel.app` in the Render service environment. Local environment files do not update hosting settings. The Compose production check validates local settings only.
