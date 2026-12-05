# Deploy: GitHub, then Render (backend), then Netlify (frontend)

Netlify serves only the React frontend. The backend (FastAPI, Postgres, Redis, torch) runs on Render.
Netlify proxies `/api/*` to Render, so the browser sees one domain and the SameSite=Lax login cookie works.

## 0. Extract
Extract the zip into a NEW empty folder: C:\Users\rai67\Downloads\propagate
`dir C:\Users\rai67\Downloads\propagate` must list backend, frontend, netlify.toml, render.yaml.

## 1. GitHub
1. On github.com, create a new EMPTY repository (no README, no .gitignore), e.g. `propagate`.
2. In PowerShell:
```
cd C:\Users\rai67\Downloads\propagate
git init
git add .
git status
```
Check that `.env` and `venv` do NOT appear in the list. Then:
```
git commit -m "Propagate: deployable version"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/propagate.git
git push -u origin main
```

## 2. Render (backend)
1. render.com, New, Blueprint, connect the GitHub repo. It reads render.yaml and creates the API, Postgres and Redis.
2. When asked for FRONTEND_BASE_URL and CORS_ALLOWED_ORIGINS, enter any https URL for now (you will update them in step 4).
3. Wait for the deploy. Open https://YOUR-SERVICE.onrender.com/api/v1/health . Expected: {"status":"ok"}
Note: the "starter" plan is paid. The free plan has 512 MB RAM, which torch will probably exceed. Free Postgres expires after 30 days.

## 3. Netlify (frontend)
1. Edit netlify.toml: replace YOUR-RENDER-SERVICE with your Render hostname. Commit and push:
```
git add netlify.toml
git commit -m "Set backend URL"
git push
```
2. netlify.com, Add new site, Import an existing project, GitHub, pick the repo. Settings come from netlify.toml. Deploy.

## 4. Connect them
In Render, open the API service, Environment, and set FRONTEND_BASE_URL and CORS_ALLOWED_ORIGINS to your Netlify URL (https://your-site.netlify.app). Save; it redeploys.

## 5. Test
Open the Netlify URL, sign up, log in, run an analysis.

## Known limits
- Password-reset emails are not sent in production (no email provider is configured).
- Optional: add GEMINI_API_KEY in Render for real LLM explanations.
