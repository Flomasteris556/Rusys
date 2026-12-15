# RŪSYS – atvykimo registracija (self-hosted)

Zero-dependency Node.js app (Node 18+). Visitors scan a QR code, enter name + time. Staff see the list at `/darbuotojai` behind a code checked on the server.

## Run
    STAFF_CODE="your-secret-code" VISIT_KEY="some-random-string" node server.js

## Settings (environment variables)
| Variable | Meaning |
|---|---|
| `STAFF_CODE` | **Required.** Staff code, at least 6 characters. |
| `VISIT_KEY` | Optional. If set, only people using the link with `?k=<key>` can register. Put the full link in the QR code. |
| `PORT` | Default 3000. |
| `DATA_DIR` | Where `visits.jsonl` is kept. Default `./data`. **Must be on a persistent disk/volume.** |
| `RETENTION_DAYS` | Entries older than this are deleted automatically. Default 90, `0` = keep forever. |
| `TZ_NAME` | Default `Europe/Vilnius`. |
| `TRUST_PROXY` | Set to `1` when behind a proxy/host that sets `X-Forwarded-*` (most platforms), so rate limits and secure cookies work properly. |

## Deploy
Any host that runs Node or Docker works (VPS, Render, Railway, Fly.io…). Use HTTPS (most platforms provide it). Make sure the data folder is a persistent volume, otherwise the list is lost on restart. A `Dockerfile` is included (data in `/data`).

## QR code
After deploying, make a QR code of `https://YOUR-DOMAIN/` (or `https://YOUR-DOMAIN/?k=YOUR_VISIT_KEY`) with any QR generator and print it.
Staff page: `https://YOUR-DOMAIN/darbuotojai` (not linked from the public page).

## GitHub
- Do **not** commit `STAFF_CODE`, `VISIT_KEY` or the `data/` folder (`.gitignore` already excludes them). Set secrets as environment variables on your host.
- GitHub Pages cannot run this app (it needs a Node server). Deploy to Render, Railway, Fly.io or a VPS, connecting this repo.
- `.github/workflows/ci.yml` runs a syntax check and a smoke test on every push.

## Notes
- Staff can delete a single entry with the × button on `/darbuotojai`.
- No third-party requests (no Google Fonts etc.), which keeps visitors' IPs private.
- Data is stored in plain text in `visits.jsonl`; back it up if needed. Names are personal data, so keep the retention short.
