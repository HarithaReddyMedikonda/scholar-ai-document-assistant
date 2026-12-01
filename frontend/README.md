# Scholar frontend

A React, TypeScript, and Vite interface for the FastAPI Intelligent Academic Document Assistant. It includes a public product homepage and Supabase sign-in/sign-up, and calls the existing `/api/health`, `/api/documents`, and `/api/documents/{document_id}/questions` routes. It does not contain or need an OpenAI API key.

## Fleet prototype (frontend only)

The separate Waypoint fleet-management prototype is available at `/fleet`. From this directory, install the existing frontend dependencies if needed and start Vite:

```bash
npm install
npm run dev
```

Open the local Vite URL and go to `/fleet` (usually `http://localhost:5173/fleet`). The fleet prototype does not require the FastAPI backend, Supabase credentials, or environment configuration. All driver, shift, vehicle, trip, report, and history values are fabricated demo data held in page memory; no GPS, vehicle, identity, dispatch, telematics, Retool, or fleet-service integration is configured. The assignment, assumptions, interaction analysis, blank research templates, and Retool recreation steps are in [`../FLEET_PROTOTYPE_ASSIGNMENT.md`](../FLEET_PROTOTYPE_ASSIGNMENT.md).

Run the focused fleet interaction tests and frontend production build with:

```bash
npm run test -- tests/fleet-prototype.test.tsx
npm run build
```

## Requirements

- Node.js 20.19+ or 22.12+ and npm
- The backend installed and running (see the repository root README)

## Setup

From the repository root, start the backend in one terminal:

```bash
source .venv/bin/activate
uvicorn app.main:app --reload
```

In a second terminal:

```bash
cd frontend
npm install
[ -f .env ] || cp .env.example .env
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `frontend/.env` from your Supabase project’s API settings. Set the matching `SUPABASE_URL` and `SUPABASE_ANON_KEY` in the root `.env`; FastAPI uses them to validate each authenticated API request. The frontend key must be the public anon/publishable key, never a `service_role` or secret key.

In Supabase Dashboard → **Authentication → URL Configuration**, set the local **Site URL** to `http://127.0.0.1:5173` and add these **Redirect URLs**:

```text
http://127.0.0.1:5173/**
http://localhost:5173/**
```

These local-only wildcards allow the callback and the password-reset callback query string. If your deployment uses another domain, add its exact callback URL, such as `https://scholar.example.com/auth/callback`, and add the reset callback URL if it differs; set the production Site URL to that origin. In **Authentication → Email → Confirm signup**, keep the confirmation link pointing through Supabase’s `{{ .ConfirmationURL }}` so Supabase validates the one-time token before redirecting to the app callback. The app callback accepts Supabase’s implicit session tokens, PKCE `code`, and `token_hash` confirmation-template links. Password-reset emails return through the same callback and then continue to `/reset-password`.

The login and signup pages offer both email/password and Google sign-in. To enable Google, open **Supabase Dashboard → Authentication → Providers → Google**, turn on the provider, and enter the OAuth client ID and client secret from your Google Cloud OAuth client. In Google Cloud, add your Supabase project's `https://<project-ref>.supabase.co/auth/v1/callback` URL as an authorized redirect URI. In Supabase **Authentication → URL Configuration**, also allow the app's `/auth/callback` URL as described above. If Supabase reports `Unsupported provider: provider is not enabled`, the Google provider is still disabled or missing its credentials in that Supabase project. Keep email signup confirmation enabled under **Authentication → Settings**; after a user follows the Supabase confirmation link, the app verifies it and opens the workspace.

For local testing, use one origin consistently. If you open the app at `http://localhost:5173`, keep the matching localhost redirect allowlisted; if you use `http://127.0.0.1:5173`, use that same host for signup and email links. Restart Vite after changing frontend environment variables.

Open the local URL printed by Vite (usually `http://localhost:5173`). `VITE_API_BASE_URL` points at the existing FastAPI default `http://127.0.0.1:8000`; keep it aligned if your backend is configured to listen on another port. Vite proxies `/api` requests to this origin during development, so the browser does not need cross-origin access.

## Production build

```bash
cd frontend
npm run build
npm run preview
```

For production, configure the Supabase project’s allowed redirect URLs and `VITE_API_BASE_URL` before building. If the frontend and API use different origins, configure the backend to allow that frontend origin; alternatively, serve the frontend and proxy `/api` to FastAPI from the same origin, and build with `VITE_API_BASE_URL` unset. The Supabase anon/publishable key is intended for frontend use; never put private service-role or OpenAI keys in `VITE_` variables. Uploaded documents and question history are held in browser memory only. The backend also keeps its document index in memory, so uploaded files are unavailable after the backend restarts. PDFs are validated by the backend; scanned/image-only PDFs need OCR and are not currently supported.
