# Intelligent Academic Document Assistant

A document assistant for uploading research-paper PDFs and asking questions answered from retrieved document excerpts with page citations. The frontend includes a public Scholar homepage and a Supabase-authenticated research workspace.

## Architecture and data flow

```text
PDF upload
  -> API validates filename, media type, signature, and size
  -> pypdf extracts text separately for each page
  -> configurable chunker creates overlapping page-aware excerpts
  -> OpenAI embedding API creates vectors
  -> private Supabase Storage retains the original PDF
  -> Supabase Postgres stores document metadata, extracted chunks, and embeddings

Question
  -> load persisted embeddings and rebuild a document-scoped FAISS index
  -> embed the question and cosine-similarity search
  -> minimum relevance threshold rejects weak matches
  -> OpenAI chat model answers using retrieved excerpts only
  -> persist user/assistant messages and page citations in Postgres
```

Uploaded PDFs, document metadata, extracted chunks/embeddings, conversations, messages, and citations persist in Supabase. Chunk embeddings are written in bounded batches while the document remains in `processing` state, then marked `ready`; a failure triggers cleanup, and a crash-mid-upload may leave a processing record that remains visible and can be deleted. FAISS indexes are rebuilt from stored embeddings when a question is asked; this does not call the embedding provider again for stored document chunks. Per-process indexes and chats are not the source of truth.

Renaming updates only the document display name. Deleting a document removes its private storage object and deletes its database row; Postgres cascades deletion to chunks, conversations, and messages. The API uses the user's validated Supabase access token for Storage and PostgREST operations, and RLS enforces ownership independently of API-level checks.

## Providers and cost

- **Embeddings:** OpenAI `text-embedding-3-small` through the official OpenAI Python SDK. Requires `OPENAI_API_KEY`; API usage is billed by OpenAI.
- **Answer generation:** OpenAI chat completions, using `OPENAI_MODEL` (default `gpt-4o-mini`). Requires the same key and is billed by token usage.
- **Local components:** pypdf, FAISS, FastAPI, and pytest run locally. FAISS does not require a separate service.

OpenAI pricing and model availability can change; check the [official API pricing page](https://openai.com/api/pricing/) before use. Set `OPENAI_MODEL` to a chat model available to your account. This project never logs the API key and returns safe provider error messages rather than raw SDK errors.

## Setup on macOS

Python 3.10 or newer is recommended. From the project root:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
[ -f .env ] || cp .env.example .env
```

Set your OpenAI key in the root `.env`. Create a Supabase project, set the backend `SUPABASE_URL` and `SUPABASE_ANON_KEY`, and configure the same project URL and public anon/publishable key in `frontend/.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The backend also needs `SUPABASE_SERVICE_ROLE_KEY` to persist trusted assistant responses after the client-message policy is tightened. Store it only in the backend's secret environment; never expose it to Vite or the browser. Never paste private keys into chat or commit `.env`; it is ignored by Git.

### Supabase schema and storage setup

1. Apply [`supabase/migrations/202611050001_persistent_documents_and_chats.sql`](supabase/migrations/202611050001_persistent_documents_and_chats.sql), then [`supabase/migrations/202611070001_prevent_client_assistant_messages.sql`](supabase/migrations/202611070001_prevent_client_assistant_messages.sql), to the Supabase project's SQL database (for example, with the Supabase CLI linked to the intended project or the SQL Editor).
2. The first migration creates the private `scholar-documents` bucket, four ownership-scoped tables (`documents`, `document_chunks`, `conversations`, `messages`), indexes, and RLS policies. The second keeps authenticated message inserts owner-scoped and limits them to the `user` role. Assistant messages are written by FastAPI using the backend-only service-role key, after verifying the conversation with the user's JWT. Keep RLS enabled; never configure the service-role key in the frontend.
3. If you choose a bucket name other than `scholar-documents`, set backend `SUPABASE_STORAGE_BUCKET` to that exact bucket name and update the migration's bucket/policy identifiers consistently before applying it.
4. Configure the bucket size limit to match `MAX_UPLOAD_SIZE_MB` (default 20 MB). Keep the bucket private. The included object policies restrict reads, writes, updates, and deletes to the authenticated user's UUID folder.

The first migration is intended for a new Scholar schema. If the project already contains tables with these names, inspect them and reconcile the schema before applying; do not drop existing user data. The migrations replace only the specifically named message insert policy and are safe to reapply for their own objects, but do not automatically alter incompatible pre-existing table definitions. Applying these files in your Supabase project remains a manual deployment step.

Run the API:

```bash
uvicorn app.main:app --reload
```

In another terminal, start the frontend:

```bash
cd frontend
[ -f .env ] || cp .env.example .env
npm install
npm run dev
```

Open `http://127.0.0.1:8000/docs` for the interactive API docs. Check `GET /api/health`; then use `POST /api/documents` to upload a PDF. The authenticated frontend uses document-scoped conversation endpoints for persistent chat.

## API behavior

### Authentication

The public homepage and `/api/health` do not require an account. Sign-up and sign-in are handled by Supabase Auth; the `/app` workspace and document APIs require a valid Supabase access token. FastAPI validates that token with the configured Supabase project and uses the user's token for ownership-scoped reads, document/Storage operations, and user-message inserts. Assistant-message inserts use the backend-only service-role key after the API verifies conversation ownership. Configure Supabase email confirmation and allowed redirect URLs for your deployment.

For email/password signup, enable **Authentication → Providers → Email → Confirm email** in Supabase. The frontend displays a confirmation screen when Supabase returns without a session and blocks signup if Supabase is configured to create a session without email confirmation. Supabase obfuscates some duplicate-signup responses; those are shown as a generic “Check your email” state rather than revealing whether an address is registered. An explicit existing-account error is shown as “This account already exists. Please log in.” with a login link.

Configure Supabase Dashboard → **Authentication → URL Configuration**:

- Set **Site URL** to your real production site origin (for example, your configured `https://<your-domain>`), not a placeholder or the Supabase project URL.
- Add exact allowed **Redirect URLs** for the production callback (`https://<your-domain>/auth/callback`) and password-reset callback (`https://<your-domain>/auth/callback?next=/reset-password`).
- For local development, add the callback URLs for the actual Vite origin/port in use (such as `http://localhost:5173/auth/callback` and `http://localhost:5173/auth/callback?next=/reset-password`). Vite may select a different port if its default is occupied; add that exact origin too. When `VITE_AUTH_REDIRECT_URL` is unset, Scholar uses `window.location.origin` including the active port. Set `VITE_AUTH_REDIRECT_URL` to the production app origin in the production frontend environment.
- In **Authentication → Email Templates → Confirm signup**, keep the confirmation link as `{{ .ConfirmationURL }}` so Supabase validates the one-time token and then redirects to Scholar. Do not replace it with a direct `{{ .SiteURL }}` link.

Scholar's `/auth/callback` exchanges PKCE codes with Supabase, establishes the returned session, and handles expired, invalid, and already-used links. Resend actions use a cooldown and return a non-enumerating status. Google OAuth continues to use the same callback and does not require the email confirmation flow.

### Upload

`POST /api/documents` accepts multipart form data named `file`. It checks the `.pdf` filename suffix, optional `application/pdf` media type, PDF signature, and `MAX_UPLOAD_SIZE_MB` limit (default 20 MB). Encrypted, malformed, and text-empty/scanned PDFs receive a clear `422` response. Scanned documents need OCR before they contain extractable text.

The authenticated document APIs are:

- `GET /api/documents` — list the current user's documents
- `PATCH /api/documents/{document_id}` with `{"display_name":"..."}` — rename without reprocessing
- `DELETE /api/documents/{document_id}` — delete the PDF and cascade-clean document vectors and related chats
- `POST /api/documents/{document_id}/conversations` — create an independent chat
- `GET /api/documents/{document_id}/conversations` — list chats for that document
- `GET /api/conversations/{conversation_id}/messages` — restore a chat and citations
- `POST /api/conversations/{conversation_id}/messages` with `{"question":"..."}` — persist the question and grounded answer

Successful response:

```json
{
  "document_id": "generated-id",
  "filename": "paper.pdf",
  "page_count": 12,
  "chunk_count": 48
}
```

### Ask a question

`POST /api/documents/{document_id}/questions` accepts:

```json
{"question": "What method did the authors use?"}
```

The response includes `answer`, `sources` (page, excerpt, and similarity score), and `insufficient_evidence`. If retrieval scores do not reach `MIN_RELEVANCE_SCORE`, the API returns an explicit insufficient-evidence answer without calling the chat model. Similarity thresholds are configurable heuristics, not a guarantee of factual correctness. A missing API key returns `503`; provider authentication, network, quota, and API errors are surfaced with safe messages.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | unset | OpenAI API key (set locally in `.env`) |
| `OPENAI_MODEL` | `gpt-4o-mini` | Chat model for answer generation |
| `OPENAI_EMBEDDING_MODEL` | `text-embedding-3-small` | Embedding model |
| `SUPABASE_URL` | unset | Supabase project URL used by the backend to validate sessions |
| `SUPABASE_ANON_KEY` | unset | Supabase public anon/publishable key used by the backend |
| `SUPABASE_SERVICE_ROLE_KEY` | unset | Backend-only key for trusted assistant-message inserts; never expose to frontend |
| `SUPABASE_STORAGE_BUCKET` | `scholar-documents` | Private Supabase Storage bucket for original PDFs |
| `MAX_UPLOAD_SIZE_MB` | `20` | Maximum accepted PDF size |
| `CHUNK_SIZE` | `1000` | Maximum chunk length in characters |
| `CHUNK_OVERLAP` | `150` | Character overlap between same-page chunks |
| `RETRIEVAL_TOP_K` | `5` | Maximum chunks returned from search |
| `MIN_RELEVANCE_SCORE` | `0.20` | Minimum cosine similarity for evidence |

Frontend environment names are `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and optionally `VITE_API_BASE_URL`. Never configure a service-role key in the frontend or expose it to browsers.
`VITE_AUTH_REDIRECT_URL` is optional locally (defaults to the current browser origin) and should be set to the production app origin in the production frontend environment.

## Tests

Activate the virtual environment and run:

```bash
pytest
```

Tests cover chunk boundaries/overlap, PDF rejection, FAISS ordering, API ownership, document rename/delete, and independent conversation histories using an in-process test repository and stubbed AI providers. They do not make paid OpenAI calls or validate a live Supabase project; live persistence requires applying the migration and configuring credentials.

Frontend auth and theme tests run from the frontend folder with:

```bash
npm test
npm run build
```

## Evaluation

The `evaluation/` folder contains a small documented question set and a script to measure expected-page retrieval and citation consistency. Add paper-specific page numbers to `evaluation/questions.json` before running:

```bash
python -m evaluation.run_evaluation --pdf /absolute/path/to/paper.pdf
```

This makes API calls and reports observations for the selected PDF; it does not claim accuracy in advance or prove semantic entailment. See [evaluation/README.md](evaluation/README.md) for limitations and instructions.

## Project completion status

The repository includes persistent document, vector, and chat storage integration. To enable it, apply the migration and configure the required Supabase and OpenAI environment variables. A final completion report is available at [FINAL_COMPLETION_REPORT.md](FINAL_COMPLETION_REPORT.md).
