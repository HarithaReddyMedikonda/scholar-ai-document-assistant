import httpx
import pytest

from app.config import Settings
from app.services.persistence import PersistenceError, SupabaseRepository


def test_document_persistence_uploads_pdf_and_commits_chunk_batches(monkeypatch) -> None:
    calls = []

    def fake_request(method, url, **kwargs):
        calls.append((method, url, kwargs))
        return httpx.Response(200, json={"id": "document-id"})

    monkeypatch.setattr("app.services.persistence.httpx.request", fake_request)
    repository = SupabaseRepository(
        Settings(
            supabase_url="https://project.supabase.co",
            supabase_anon_key="public-key",
        )
    )
    document = {
        "id": "document-id",
        "user_id": "user-id",
        "storage_path": "user-id/document-id.pdf",
        "status": "processing",
    }

    chunks = [
        {"id": f"chunk-{index}", "chunk_text": f"text-{index}"}
        for index in range(65)
    ]
    saved = repository.create_document(document, chunks, b"%PDF-data", "user-token")

    assert saved["id"] == "document-id"
    assert calls[0][0] == "POST"
    assert calls[0][1].endswith("/storage/v1/object/scholar-documents/user-id/document-id.pdf")
    assert calls[0][2]["headers"]["Authorization"] == "Bearer user-token"
    assert calls[0][2]["content"] == b"%PDF-data"
    assert calls[1][1].endswith("/rest/v1/documents")
    assert calls[1][2]["json"]["status"] == "processing"
    chunk_calls = [call for call in calls if call[1].endswith("/rest/v1/document_chunks")]
    assert [len(call[2]["json"]) for call in chunk_calls] == [64, 1]
    assert chunk_calls[0][2]["json"][0]["document_id"] == "document-id"
    assert chunk_calls[0][2]["json"][0]["user_id"] == "user-id"
    assert calls[-1][0] == "PATCH"
    assert calls[-1][2]["json"] == {"status": "ready"}


def test_delete_removes_storage_object_before_database_record(monkeypatch) -> None:
    calls = []

    def fake_request(method, url, **kwargs):
        calls.append((method, url, kwargs))
        if method == "GET":
            return httpx.Response(200, content=b"%PDF-data")
        if method == "DELETE" and "/storage/v1/object/" in url:
            return httpx.Response(200, json={"message": "removed"})
        return httpx.Response(200, json=[{"id": "document-id"}])

    monkeypatch.setattr("app.services.persistence.httpx.request", fake_request)
    repository = SupabaseRepository(
        Settings(
            supabase_url="https://project.supabase.co",
            supabase_anon_key="public-key",
        )
    )
    repository.delete_document(
        {
            "id": "document-id",
            "user_id": "user-id",
            "storage_path": "user-id/document-id.pdf",
        },
        "user-id",
        "user-token",
    )

    storage_delete = next(i for i, call in enumerate(calls) if call[0] == "DELETE")
    database_delete = next(i for i, call in enumerate(calls) if "/rest/v1/documents" in call[1])
    assert storage_delete < database_delete
    assert calls[storage_delete][2]["json"] == {
        "prefixes": ["user-id/document-id.pdf"]
    }


def test_failed_chunk_batch_cleans_up_metadata_and_pdf(monkeypatch) -> None:
    calls = []

    def fake_request(method, url, **kwargs):
        calls.append((method, url, kwargs))
        if method == "POST" and url.endswith("/rest/v1/document_chunks"):
            return httpx.Response(500)
        if method == "DELETE":
            return httpx.Response(200, json={"message": "removed"})
        return httpx.Response(200)

    monkeypatch.setattr("app.services.persistence.httpx.request", fake_request)
    repository = SupabaseRepository(
        Settings(
            supabase_url="https://project.supabase.co",
            supabase_anon_key="public-key",
        )
    )

    with pytest.raises(PersistenceError, match="HTTP 500"):
        repository.create_document(
            {
                "id": "document-id",
                "user_id": "user-id",
                "storage_path": "user-id/document-id.pdf",
                "status": "processing",
            },
            [{"id": "chunk-id"}],
            b"%PDF-data",
            "user-token",
        )

    assert any(call[0] == "DELETE" and "/rest/v1/documents" in call[1] for call in calls)
    assert any(call[0] == "DELETE" and "/storage/v1/object/" in call[1] for call in calls)


def test_missing_storage_bucket_has_actionable_error_and_safe_log(monkeypatch, caplog) -> None:
    def fake_request(method, url, **kwargs):
        return httpx.Response(
            400,
            json={
                "statusCode": "404",
                "error": "Bucket not found",
                "message": "Bucket not found",
                "code": "NoSuchBucket",
            },
        )

    monkeypatch.setattr("app.services.persistence.httpx.request", fake_request)
    repository = SupabaseRepository(
        Settings(
            supabase_url="https://project.supabase.co",
            supabase_anon_key="public-key",
        )
    )

    with pytest.raises(PersistenceError) as error:
        repository._upload_storage("user-id/document-id.pdf", b"%PDF-data", "user-token")

    assert error.value.supabase_code == "NoSuchBucket"
    assert "Apply the Scholar Supabase migration" in str(error.value)
    assert "http_status=400 supabase_code=NoSuchBucket" in caplog.text
    assert "user-token" not in caplog.text


def test_missing_database_table_has_actionable_migration_error(monkeypatch) -> None:
    def fake_request(method, url, **kwargs):
        return httpx.Response(
            404,
            json={
                "code": "PGRST205",
                "message": "Could not find the table 'public.documents' in the schema cache",
            },
        )

    monkeypatch.setattr("app.services.persistence.httpx.request", fake_request)
    repository = SupabaseRepository(
        Settings(
            supabase_url="https://project.supabase.co",
            supabase_anon_key="public-key",
        )
    )

    with pytest.raises(PersistenceError) as error:
        repository.list_documents("user-id", "user-token")

    assert error.value.status_code == 503
    assert error.value.supabase_code == "PGRST205"
    assert "202611050001_persistent_documents_and_chats.sql" in str(error.value)


def test_missing_document_table_preserves_schema_error_during_upload_cleanup(monkeypatch) -> None:
    calls = []

    def fake_request(method, url, **kwargs):
        calls.append((method, url, kwargs))
        if method == "POST" and url.endswith("/rest/v1/documents"):
            return httpx.Response(
                404,
                json={
                    "code": "PGRST205",
                    "message": "Could not find the table 'public.documents' in the schema cache",
                },
            )
        return httpx.Response(200, json={"message": "removed"})

    monkeypatch.setattr("app.services.persistence.httpx.request", fake_request)
    repository = SupabaseRepository(
        Settings(
            supabase_url="https://project.supabase.co",
            supabase_anon_key="public-key",
        )
    )

    with pytest.raises(PersistenceError) as error:
        repository.create_document(
            {
                "id": "document-id",
                "user_id": "user-id",
                "storage_path": "user-id/document-id.pdf",
                "status": "processing",
            },
            [],
            b"%PDF-data",
            "user-token",
        )

    assert error.value.supabase_code == "PGRST205"
    assert "202611050001_persistent_documents_and_chats.sql" in str(error.value)
    assert not any(
        call[0] == "DELETE" and "/rest/v1/documents" in call[1]
        for call in calls
    )
    assert any(call[0] == "DELETE" and "/storage/v1/object/" in call[1] for call in calls)


def test_get_conversation_selects_creation_and_update_timestamps(monkeypatch) -> None:
    call = {}

    def fake_request(method, url, **kwargs):
        call.update(method=method, url=url, **kwargs)
        return httpx.Response(
            200,
            json=[
                {
                    "id": "conversation-id",
                    "user_id": "user-id",
                    "document_id": "document-id",
                    "title": "Chat",
                    "created_at": "2026-11-06T12:00:00+00:00",
                    "updated_at": "2026-11-06T12:05:00+00:00",
                }
            ],
        )

    monkeypatch.setattr("app.services.persistence.httpx.request", fake_request)
    repository = SupabaseRepository(
        Settings(
            supabase_url="https://project.supabase.co",
            supabase_anon_key="public-key",
        )
    )

    conversation = repository.get_conversation(
        "conversation-id", "user-id", "user-token"
    )

    assert call["params"]["select"] == (
        "id,user_id,document_id,title,created_at,updated_at"
    )
    assert conversation is not None
    assert conversation["created_at"] == "2026-11-06T12:00:00+00:00"
    assert conversation["updated_at"] == "2026-11-06T12:05:00+00:00"


def test_user_message_insert_uses_user_jwt_and_fixes_role(monkeypatch) -> None:
    call = {}

    def fake_request(method, url, **kwargs):
        call.update(method=method, url=url, **kwargs)
        return httpx.Response(201, json=[{"id": "message-id", "role": "user"}])

    monkeypatch.setattr("app.services.persistence.httpx.request", fake_request)
    repository = SupabaseRepository(
        Settings(
            supabase_url="https://project.supabase.co",
            supabase_anon_key="public-key",
            supabase_service_role_key="server-only-key",
        )
    )

    message = repository.add_user_message(
        "conversation-id", "user-id", "Question", [], "user-token"
    )

    assert message["role"] == "user"
    assert call["headers"]["Authorization"] == "Bearer user-token"
    assert call["headers"]["apikey"] == "public-key"
    assert call["json"]["role"] == "user"
    with pytest.raises(TypeError):
        repository.add_user_message(
            "conversation-id",
            "user-id",
            "Question",
            [],
            "user-token",
            role="assistant",
        )


def test_assistant_message_requires_owned_conversation_and_uses_server_key(monkeypatch) -> None:
    calls = []

    def fake_request(method, url, **kwargs):
        calls.append((method, url, kwargs))
        if method == "GET":
            return httpx.Response(
                200,
                json=[
                    {
                        "id": "conversation-id",
                        "user_id": "user-id",
                        "document_id": "document-id",
                    }
                ],
            )
        return httpx.Response(
            201, json=[{"id": "message-id", "role": "assistant"}]
        )

    monkeypatch.setattr("app.services.persistence.httpx.request", fake_request)
    repository = SupabaseRepository(
        Settings(
            supabase_url="https://project.supabase.co",
            supabase_anon_key="public-key",
            supabase_service_role_key="server-only-key",
        )
    )

    message = repository.add_assistant_message(
        "conversation-id", "user-id", "Answer", [], "user-token"
    )

    assert message["role"] == "assistant"
    assert calls[0][0] == "GET"
    assert calls[0][2]["headers"]["Authorization"] == "Bearer user-token"
    assert calls[1][0] == "POST"
    assert calls[1][2]["headers"]["Authorization"] == "Bearer server-only-key"
    assert calls[1][2]["headers"]["apikey"] == "server-only-key"
    assert calls[1][2]["json"]["role"] == "assistant"


def test_assistant_message_fails_closed_without_service_role_key(monkeypatch) -> None:
    def fake_request(method, url, **kwargs):
        return httpx.Response(
            200,
            json=[
                {
                    "id": "conversation-id",
                    "user_id": "user-id",
                    "document_id": "document-id",
                }
            ],
        )

    monkeypatch.setattr("app.services.persistence.httpx.request", fake_request)
    repository = SupabaseRepository(
        Settings(
            supabase_url="https://project.supabase.co",
            supabase_anon_key="public-key",
        )
    )

    with pytest.raises(PersistenceError, match="SUPABASE_SERVICE_ROLE_KEY"):
        repository.add_assistant_message(
            "conversation-id", "user-id", "Answer", [], "user-token"
        )


def test_assistant_message_does_not_use_server_key_for_unowned_conversation(
    monkeypatch,
) -> None:
    calls = []

    def fake_request(method, url, **kwargs):
        calls.append((method, url, kwargs))
        return httpx.Response(200, json=[])

    monkeypatch.setattr("app.services.persistence.httpx.request", fake_request)
    repository = SupabaseRepository(
        Settings(
            supabase_url="https://project.supabase.co",
            supabase_anon_key="public-key",
            supabase_service_role_key="server-only-key",
        )
    )

    with pytest.raises(PersistenceError, match="Conversation not found"):
        repository.add_assistant_message(
            "conversation-id", "user-two", "Answer", [], "user-token"
        )

    assert len(calls) == 1
    assert calls[0][0] == "GET"
    assert calls[0][2]["headers"]["Authorization"] == "Bearer user-token"


def test_message_insert_policy_rejects_assistant_role_for_authenticated_users() -> None:
    from pathlib import Path

    migration = (
        Path(__file__).parents[1]
        / "supabase/migrations/202611070001_prevent_client_assistant_messages.sql"
    ).read_text()

    assert "for insert" in migration.lower()
    assert "to authenticated" in migration.lower()
    assert "role = 'user'" in migration
    assert "user_id = (select auth.uid())" in migration
    assert "c.user_id = (select auth.uid())" in migration
