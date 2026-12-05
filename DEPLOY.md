# Deploy: GitHub, then Hugging Face Space (backend), then Netlify (frontend)

Netlify serves only the React frontend. The backend (FastAPI, Postgres, Redis, torch) runs in a free
Hugging Face Space (Docker). Netlify proxies `/api/*` to the Space, so the browser sees one domain and
the SameSite=Lax login cookie works.

Free-tier limits: the Space sleeps after about 48 hours without visits (first request wakes it, which
takes a minute or two), and the database lives inside the container, so accounts and history are
erased whenever the Space restarts. Fine for a demo, not for real users.

## 1. Push the code to GitHub (do this first, the Space pulls from it)
From C:\Users\rai67\Downloads\propagate_deploy :
```
git add .
git status
git commit -m "Add Hugging Face deploy files, remove em dashes"
git push
```

## 2. Hugging Face Space (backend)
1. Sign up free at huggingface.co.
2. New Space. Name: propagate-api. SDK: Docker, template: Blank. Hardware: CPU basic (free). Visibility: Public.
3. In the Space, open Files, then Add file, Create a new file. Create two files:
   - `Dockerfile`: paste the content of deploy/hf/space/Dockerfile
   - `README.md`: replace the default content with deploy/hf/space/README.md
4. Settings, Variables and secrets. Add variables FRONTEND_BASE_URL and CORS_ALLOWED_ORIGINS, both set to your
   Netlify URL (https://your-site.netlify.app). Optional secret: GEMINI_API_KEY.
5. Wait for the build (about 10 to 20 minutes, torch is large). Then open
   https://YOUR-HF-USERNAME-propagate-api.hf.space/api/v1/health . Expected: {"status":"ok"}
If the build fails at `git clone`, rename the GitHub repo to `propagate` (Settings) and update the URL in the Dockerfile.

## 3. Netlify (frontend)
Edit netlify.toml: replace YOUR-HF-USERNAME-propagate-api with your real Space hostname. Then:
```
git add netlify.toml
git commit -m "Set backend URL"
git push
```
Netlify rebuilds automatically.

## 4. Test
Open the Netlify URL, sign up, log in, run an analysis. If the Space was asleep, wait a minute and retry.

## Known limits
- Password-reset emails are not sent (no email provider is configured).
- Optional: GEMINI_API_KEY for real LLM explanations.
- render.yaml is an alternative paid setup (Render) and is not needed for the Hugging Face route.
