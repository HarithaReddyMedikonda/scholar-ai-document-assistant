# Scholar Persistence and Document Management Report

## Implemented

- Supabase Storage retains original PDFs in a private bucket under a per-user UUID folder.
- Postgres stores document metadata, extracted page-aware chunks, and embeddings.
- FAISS indexes are rebuilt from persisted chunk embeddings when questions are asked; document embeddings are not regenerated when renaming or reopening chats.
- Documents can be listed, renamed, and deleted. A rename changes only the display name. Delete removes the file and cascades to vectors, conversations, and messages.
- Multiple conversations can be created for each document. User/assistant messages and citations are stored, and chat titles are initialized from the first user question.
- The frontend restores documents and existing messages after a refresh, provides per-document actions and a conversation history list, and confirms destructive deletes.
- FastAPI validates Supabase sessions, checks ownership on each document/chat operation, and forwards the user's access token to Supabase so RLS policies are applied.
- A migration creates the schema, indexes, RLS policies, and private storage bucket policies. Chunks are inserted in bounded batches while the document remains `processing`; successful uploads become `ready`, and failures trigger compensating cleanup.

## Files created or modified

### Added

- `app/services/persistence.py`
- `supabase/migrations/202611050001_persistent_documents_and_chats.sql`
- `tests/test_persistence.py`

### Modified

- `.env.example`
- `README.md`
- `FINAL_COMPLETION_REPORT.md`
- `app/config.py`
- `app/main.py`
- `app/api/routes.py`
- `frontend/src/App.tsx`
- `frontend/src/api/client.ts`
- `frontend/src/components/ChatPanel.tsx`
- `frontend/src/components/Sidebar.tsx`
- `frontend/src/styles.css`
- `tests/test_api.py`

No files were removed from the project.

## Database migration and Supabase setup required

Apply `supabase/migrations/202611050001_persistent_documents_and_chats.sql` to the intended Supabase project. It creates:

- `documents`, `document_chunks`, `conversations`, and `messages`
- User ownership policies and supporting indexes
- The private `scholar-documents` bucket and owner-folder storage policies

Configure backend `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and optionally `SUPABASE_STORAGE_BUCKET`. Configure frontend `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Keep service-role credentials out of the application. Ensure the Storage bucket's size limit matches `MAX_UPLOAD_SIZE_MB`.

The migration has not been applied to a live project from this environment. Inspect/reconcile any existing tables with these names before applying it to a project containing data.

## Tests and verification

- `python -m pytest -q` — 27 passed (backend and persistence workflow tests).
- `cd frontend && npm run build` — TypeScript check and Vite production build.

The automated API tests use an in-process repository and stub AI providers; repository adapter tests mock HTTP calls. These do not replace a live Supabase integration test. Live file persistence, RLS behavior, OAuth, and OpenAI calls require configured external services.

## Remaining manual steps and limitations

- Apply the SQL migration and configure Supabase environment variables.
- Configure Supabase auth redirect URLs and any Google OAuth provider settings required by the deployment.
- Configure a private storage bucket limit consistent with the backend upload size.
- Set valid OpenAI credentials to test live embedding and answer generation.
- Run the end-to-end persistence workflow against the configured Supabase project, including delete and cross-user RLS checks.

The in-process FAISS index is not itself durable; it is reconstructed from the persistent Postgres chunk embeddings on each question request. The original source PDF and chat/citation history are durable in Supabase. If the server exits unexpectedly in the middle of a batched upload, a visible `processing` document may remain; delete it from the workspace to clean up its file and partial chunks.
