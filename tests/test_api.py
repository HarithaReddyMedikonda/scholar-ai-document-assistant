from io import BytesIO

from fastapi.testclient import TestClient
from pypdf import PdfWriter

from app.api.auth import get_current_user
from app.config import Settings
from app.main import create_app
from app.services.answer_generation import INSUFFICIENT_EVIDENCE_ANSWER
from app.services.embeddings import OpenAIEmbeddings
from app.services.persistence import MemoryRepository, PersistenceError
from app.services.vector_store import SearchResult


class FakeEmbeddings:
    def embed(self, texts: list[str]) -> list[list[float]]:
        return [[1.0, 0.0] for _ in texts]


class OrthogonalEmbeddings:
    def embed(self, texts: list[str]) -> list[list[float]]:
        return [[0.0, 1.0] for _ in texts]


class FakeAnswers:
    def __init__(self, answer: str = "The study reports its method [Page 1].") -> None:
        self.calls = 0
        self.answer_text = answer

    def answer(self, question: str, evidence: list[SearchResult]) -> str:
        self.calls += 1
        return self.answer_text


def text_pdf_bytes() -> bytes:
    # A real PDF is used for signature and parser handling; extraction is patched below.
    writer = PdfWriter()
    writer.add_blank_page(width=72, height=72)
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


def make_client(
    min_score: float = 0.2, answer: str = "The study reports its method [Page 1]."
) -> tuple[TestClient, FakeAnswers]:
    answer_provider = FakeAnswers(answer)
    app = create_app(
        settings=Settings(
            openai_api_key="test-key",
            min_relevance_score=min_score,
        ),
        embedding_provider=FakeEmbeddings(),
        answer_provider=answer_provider,
        repository=MemoryRepository(),
    )
    client = TestClient(app)
    client.app.dependency_overrides[get_current_user] = lambda: "user-one"
    return client, answer_provider


def test_health_endpoint() -> None:
    client, _ = make_client()
    assert client.get("/api/health").json() == {"status": "ok"}


def test_upload_rejects_non_pdf_file() -> None:
    client, _ = make_client()
    response = client.post(
        "/api/documents",
        files={"file": ("notes.txt", b"not pdf", "text/plain")},
    )
    assert response.status_code == 415


def test_upload_rejects_invalid_pdf_signature() -> None:
    client, _ = make_client()
    response = client.post(
        "/api/documents",
        files={"file": ("paper.pdf", b"not a PDF", "application/pdf")},
    )
    assert response.status_code == 415


def test_upload_reports_missing_openai_configuration(monkeypatch) -> None:
    from app.api import routes

    monkeypatch.setattr(routes, "extract_pdf_pages", lambda pdf: ["study methods"])
    client, _ = make_client()
    client.app.state.embedding_provider = OpenAIEmbeddings(Settings(openai_api_key=""))
    response = client.post(
        "/api/documents",
        files={"file": ("paper.pdf", text_pdf_bytes(), "application/pdf")},
    )
    assert response.status_code == 503
    assert "OPENAI_API_KEY" in response.json()["detail"]


def test_question_returns_sources_and_skips_answer_when_evidence_is_insufficient(
    monkeypatch,
) -> None:
    from app.api import routes

    monkeypatch.setattr(routes, "extract_pdf_pages", lambda pdf: ["study methods"])
    client, answer_provider = make_client(min_score=0.99)
    upload = client.post(
        "/api/documents",
        files={"file": ("paper.pdf", text_pdf_bytes(), "application/pdf")},
    )
    assert upload.status_code == 201
    document_id = upload.json()["document_id"]
    client.app.state.embedding_provider = OrthogonalEmbeddings()

    response = client.post(
        f"/api/documents/{document_id}/questions",
        json={"question": "What method was used?"},
    )

    assert response.status_code == 200
    assert response.json()["insufficient_evidence"] is True
    assert response.json()["sources"] == []
    assert answer_provider.calls == 0


def test_question_includes_grounding_sources(monkeypatch) -> None:
    from app.api import routes

    monkeypatch.setattr(routes, "extract_pdf_pages", lambda pdf: ["study methods"])
    client, _ = make_client()
    upload = client.post(
        "/api/documents",
        files={"file": ("paper.pdf", text_pdf_bytes(), "application/pdf")},
    )
    document_id = upload.json()["document_id"]

    response = client.post(
        f"/api/documents/{document_id}/questions",
        json={"question": "What method was used?"},
    )

    assert response.status_code == 200
    assert response.json()["answer"].endswith("[Page 1].")
    assert response.json()["sources"][0]["page"] == 1
    assert response.json()["sources"][0]["excerpt"] == "study methods"
    assert response.json()["insufficient_evidence"] is False


def test_model_insufficient_evidence_answer_sets_response_flag(monkeypatch) -> None:
    from app.api import routes

    monkeypatch.setattr(routes, "extract_pdf_pages", lambda pdf: ["study methods"])
    client, _ = make_client(answer=INSUFFICIENT_EVIDENCE_ANSWER)
    upload = client.post(
        "/api/documents",
        files={"file": ("paper.pdf", text_pdf_bytes(), "application/pdf")},
    )
    document_id = upload.json()["document_id"]

    response = client.post(
        f"/api/documents/{document_id}/questions",
        json={"question": "What method was used?"},
    )

    assert response.json()["insufficient_evidence"] is True


def test_missing_document_returns_404() -> None:
    client, _ = make_client()
    response = client.post(
        "/api/documents/missing/questions", json={"question": "Question"}
    )
    assert response.status_code == 404


def test_document_questions_require_a_bearer_token() -> None:
    app = create_app(
        settings=Settings(
            supabase_url="https://scholar.example",
            supabase_anon_key="test-anon-key",
        ),
        embedding_provider=FakeEmbeddings(),
        answer_provider=FakeAnswers(),
        repository=MemoryRepository(),
    )
    response = TestClient(app).post(
        "/api/documents/missing/questions",
        json={"question": "Question"},
    )
    assert response.status_code == 401


def test_supabase_validates_bearer_token(monkeypatch) -> None:
    from app.api import auth

    app = create_app(
        settings=Settings(
            supabase_url="https://scholar.example",
            supabase_anon_key="test-anon-key",
        ),
        embedding_provider=FakeEmbeddings(),
        answer_provider=FakeAnswers(),
        repository=MemoryRepository(),
    )
    call = {}

    def fake_get(url, headers, timeout):
        call.update(url=url, headers=headers, timeout=timeout)

        class UserResponse:
            status_code = 200

            @staticmethod
            def json():
                return {"id": "user-one"}

        return UserResponse()

    monkeypatch.setattr(auth.httpx, "get", fake_get)
    response = TestClient(app).post(
        "/api/documents/missing/questions",
        headers={"Authorization": "Bearer access-token"},
        json={"question": "Question"},
    )

    assert response.status_code == 404
    assert call["url"] == "https://scholar.example/auth/v1/user"
    assert call["headers"]["Authorization"] == "Bearer access-token"
    assert call["headers"]["apikey"] == "test-anon-key"


def test_user_cannot_query_another_users_document(monkeypatch) -> None:
    from app.api import routes

    monkeypatch.setattr(routes, "extract_pdf_pages", lambda pdf: ["study methods"])
    client, _ = make_client()
    upload = client.post(
        "/api/documents",
        files={"file": ("paper.pdf", text_pdf_bytes(), "application/pdf")},
    )
    document_id = upload.json()["document_id"]
    client.app.dependency_overrides[get_current_user] = lambda: "user-two"

    response = client.post(
        f"/api/documents/{document_id}/questions",
        json={"question": "What method was used?"},
    )

    assert response.status_code == 404


def test_document_can_be_renamed_without_changing_original_filename(monkeypatch) -> None:
    from app.api import routes

    monkeypatch.setattr(routes, "extract_pdf_pages", lambda pdf: ["study methods"])
    client, _ = make_client()
    uploaded = client.post(
        "/api/documents",
        files={"file": ("paper.pdf", text_pdf_bytes(), "application/pdf")},
    )
    document_id = uploaded.json()["document_id"]

    renamed = client.patch(
        f"/api/documents/{document_id}", json={"display_name": "Methods paper"}
    )
    listed = client.get("/api/documents")

    assert renamed.status_code == 200
    assert renamed.json()["display_name"] == "Methods paper"
    assert renamed.json()["original_filename"] == "paper.pdf"
    assert listed.json()[0]["filename"] == "Methods paper"


def test_conversations_persist_independent_messages_and_sources(monkeypatch) -> None:
    from app.api import routes

    monkeypatch.setattr(routes, "extract_pdf_pages", lambda pdf: ["study methods"])
    client, _ = make_client()
    uploaded = client.post(
        "/api/documents",
        files={"file": ("paper.pdf", text_pdf_bytes(), "application/pdf")},
    )
    document_id = uploaded.json()["document_id"]
    first = client.post(f"/api/documents/{document_id}/conversations", json={}).json()
    second = client.post(f"/api/documents/{document_id}/conversations", json={}).json()

    sent = client.post(
        f"/api/conversations/{first['id']}/messages",
        json={"question": "What method was used?", "role": "assistant"},
    )
    restored_first = client.get(
        f"/api/conversations/{first['id']}/messages"
    ).json()
    restored_second = client.get(
        f"/api/conversations/{second['id']}/messages"
    ).json()

    assert sent.status_code == 200
    assert len(restored_first["messages"]) == 2
    assert [message["role"] for message in restored_first["messages"]] == [
        "user",
        "assistant",
    ]
    assert restored_first["messages"][1]["sources"][0]["page"] == 1
    assert restored_first["conversation"]["title"] == "What method was used?"
    assert restored_first["conversation"]["created_at"]
    assert restored_first["conversation"]["updated_at"]
    assert restored_second["messages"] == []


def test_deleting_document_cascades_its_conversations_and_messages(monkeypatch) -> None:
    from app.api import routes

    monkeypatch.setattr(routes, "extract_pdf_pages", lambda pdf: ["study methods"])
    client, _ = make_client()
    uploaded = client.post(
        "/api/documents",
        files={"file": ("paper.pdf", text_pdf_bytes(), "application/pdf")},
    )
    document_id = uploaded.json()["document_id"]
    conversation = client.post(
        f"/api/documents/{document_id}/conversations", json={}
    ).json()
    client.post(
        f"/api/conversations/{conversation['id']}/messages",
        json={"question": "What method was used?"},
    )

    deleted = client.delete(f"/api/documents/{document_id}")

    assert deleted.status_code == 204
    assert client.get("/api/documents").json() == []
    assert client.get(f"/api/conversations/{conversation['id']}/messages").status_code == 404


def test_user_cannot_rename_or_create_chats_for_another_users_document(monkeypatch) -> None:
    from app.api import routes

    monkeypatch.setattr(routes, "extract_pdf_pages", lambda pdf: ["study methods"])
    client, _ = make_client()
    uploaded = client.post(
        "/api/documents",
        files={"file": ("paper.pdf", text_pdf_bytes(), "application/pdf")},
    )
    document_id = uploaded.json()["document_id"]
    first = client.post(
        f"/api/documents/{document_id}/conversations", json={}
    ).json()
    client.app.dependency_overrides[get_current_user] = lambda: "user-two"

    sent = client.post(
        f"/api/conversations/{first['id']}/messages",
        json={"question": "Can I access this chat?"},
    )
    renamed = client.patch(
        f"/api/documents/{document_id}", json={"display_name": "Not mine"}
    )
    conversation = client.post(
        f"/api/documents/{document_id}/conversations", json={}
    )
    deleted = client.delete(f"/api/documents/{document_id}")

    assert sent.status_code == 404
    assert renamed.status_code == 404
    assert conversation.status_code == 404
    assert deleted.status_code == 404


def test_upload_displays_actionable_missing_bucket_error(monkeypatch) -> None:
    from app.api import routes

    monkeypatch.setattr(routes, "extract_pdf_pages", lambda pdf: ["study methods"])
    client, _ = make_client()

    def fail_upload(*args, **kwargs):
        raise PersistenceError(
            "Supabase Storage bucket 'scholar-documents' was not found. "
            "Apply the Scholar Supabase migration and confirm SUPABASE_STORAGE_BUCKET.",
            503,
            supabase_code="NoSuchBucket",
        )

    client.app.state.repository.create_document = fail_upload
    response = client.post(
        "/api/documents",
        files={"file": ("paper.pdf", text_pdf_bytes(), "application/pdf")},
    )

    assert response.status_code == 503
    assert "bucket 'scholar-documents' was not found" in response.json()["detail"]
    assert "Apply the Scholar Supabase migration" in response.json()["detail"]
