from __future__ import annotations

from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, status
from pydantic import BaseModel, Field

from app.api.auth import get_current_user
from app.services.answer_generation import (
    INSUFFICIENT_EVIDENCE_ANSWER,
    AnswerProvider,
)
from app.services.chunking import TextChunk, split_pages_into_chunks
from app.services.embeddings import EmbeddingProvider
from app.services.errors import ConfigurationError, DocumentError, ProviderError
from app.services.pdf_ingestion import extract_pdf_pages
from app.services.persistence import DocumentRepository, PersistenceError
from app.services.vector_store import SearchResult, VectorStore

router = APIRouter()


class UploadResponse(BaseModel):
    document_id: str
    filename: str
    original_filename: str
    display_name: str
    page_count: int
    chunk_count: int
    file_size: int
    created_at: str


class DocumentResponse(BaseModel):
    document_id: str
    filename: str
    original_filename: str
    display_name: str
    page_count: int
    chunk_count: int
    file_size: int
    status: str
    created_at: str


class RenameDocumentRequest(BaseModel):
    display_name: str = Field(min_length=1, max_length=255)


class QuestionRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)


class SourceResponse(BaseModel):
    page: int
    excerpt: str
    relevance_score: float


class QuestionResponse(BaseModel):
    answer: str
    sources: list[SourceResponse]
    insufficient_evidence: bool


class CreateConversationRequest(BaseModel):
    title: str = Field(default="New chat", min_length=1, max_length=120)


class ConversationResponse(BaseModel):
    id: str
    document_id: str
    title: str
    created_at: str
    updated_at: str


class MessageResponse(BaseModel):
    id: str
    role: str
    content: str
    sources: list[SourceResponse]
    created_at: str


class ConversationMessagesResponse(BaseModel):
    conversation: ConversationResponse
    messages: list[MessageResponse]


class SendMessageResponse(BaseModel):
    user_message: MessageResponse
    assistant_message: MessageResponse


def _token(request: Request) -> str:
    authorization = request.headers.get("authorization", "")
    return authorization.removeprefix("Bearer ").strip()


def _repo(request: Request) -> DocumentRepository:
    return request.app.state.repository


def _persistence_error(error: PersistenceError) -> HTTPException:
    return HTTPException(status_code=error.status_code, detail=str(error))


def _document_response(document: dict) -> dict:
    display_name = document.get("display_name") or document["original_filename"]
    return {
        "document_id": document.get("id", document.get("document_id")),
        "filename": display_name,
        "display_name": display_name,
        "original_filename": document["original_filename"],
        "page_count": document["page_count"],
        "chunk_count": document["chunk_count"],
        "file_size": document["file_size"],
        "status": document.get("status", "ready"),
        "created_at": document.get(
            "created_at", datetime.now(timezone.utc).isoformat()
        ),
    }


def _owned_document(request: Request, document_id: str, owner_id: str) -> dict:
    try:
        document = _repo(request).get_document(document_id, owner_id, _token(request))
    except PersistenceError as error:
        raise _persistence_error(error) from error
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    return document


def _vector_store(request: Request, document_id: str, owner_id: str) -> VectorStore:
    try:
        chunks = _repo(request).get_chunks(document_id, owner_id, _token(request))
        if not chunks:
            raise HTTPException(
                status_code=422, detail="This document has no indexed text available."
            )
        return VectorStore.from_embeddings(
            [
                TextChunk(text=row["chunk_text"], page_number=row["page_number"])
                for row in chunks
            ],
            [row["embedding"] for row in chunks],
        )
    except PersistenceError as error:
        raise _persistence_error(error) from error
    except (KeyError, TypeError, ValueError) as error:
        raise HTTPException(
            status_code=502, detail="Stored document index is invalid."
        ) from error


def _answer_question(
    request: Request, body: QuestionRequest, owner_id: str, document_id: str
) -> tuple[QuestionResponse, list[dict]]:
    document = _owned_document(request, document_id, owner_id)
    if document.get("status") != "ready":
        raise HTTPException(
            status_code=409, detail="This document is not ready for questions yet."
        )
    store = _vector_store(request, document_id, owner_id)
    settings = request.app.state.settings
    try:
        embeddings: EmbeddingProvider = request.app.state.embedding_provider
        question_vector = embeddings.embed([body.question])[0]
        results: list[SearchResult] = store.search(
            question_vector, settings.retrieval_top_k
        )
        relevant_results = [
            result for result in results if result.score >= settings.min_relevance_score
        ]
        if not relevant_results:
            answer = INSUFFICIENT_EVIDENCE_ANSWER
        else:
            answer_provider: AnswerProvider = request.app.state.answer_provider
            answer = answer_provider.answer(body.question, relevant_results)
    except ConfigurationError as error:
        raise HTTPException(status_code=503, detail=error.public_message) from error
    except ProviderError as error:
        raise HTTPException(status_code=error.status_code, detail=error.public_message) from error

    sources = [
        {
            "page": result.chunk.page_number,
            "excerpt": result.chunk.text,
            "relevance_score": round(result.score, 4),
        }
        for result in relevant_results
    ]
    return (
        QuestionResponse(
            answer=answer,
            sources=sources,
            insufficient_evidence=answer.strip() == INSUFFICIENT_EVIDENCE_ANSWER,
        ),
        sources,
    )


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/documents", response_model=list[DocumentResponse])
def list_documents(
    request: Request, owner_id: str = Depends(get_current_user)
) -> list[dict]:
    try:
        rows = _repo(request).list_documents(owner_id, _token(request))
        return [_document_response(row) for row in rows]
    except PersistenceError as error:
        raise _persistence_error(error) from error


@router.post(
    "/documents",
    response_model=UploadResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    request: Request,
    file: UploadFile,
    owner_id: str = Depends(get_current_user),
) -> dict:
    settings = request.app.state.settings
    filename = (file.filename or "").replace("\\", "/").rsplit("/", 1)[-1].strip()
    content_type = (file.content_type or "").lower()
    if len(filename) > 255:
        raise HTTPException(
            status_code=422, detail="The PDF filename must be 255 characters or fewer."
        )
    if not filename.lower().endswith(".pdf") or (
        content_type and content_type != "application/pdf"
    ):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Upload a PDF file with an application/pdf content type.",
        )
    pdf_bytes = await file.read(settings.max_upload_size_bytes + 1)
    if len(pdf_bytes) > settings.max_upload_size_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"PDF exceeds the {settings.max_upload_size_mb} MB upload limit.",
        )
    if not pdf_bytes.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="The uploaded file does not have a valid PDF signature.",
        )

    try:
        pages = extract_pdf_pages(pdf_bytes)
        chunks = split_pages_into_chunks(pages, settings.chunk_size, settings.chunk_overlap)
        embeddings: EmbeddingProvider = request.app.state.embedding_provider
        vectors = embeddings.embed([chunk.text for chunk in chunks])
        VectorStore.from_embeddings(chunks, vectors)
    except DocumentError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except ConfigurationError as error:
        raise HTTPException(status_code=503, detail=error.public_message) from error
    except ProviderError as error:
        raise HTTPException(status_code=error.status_code, detail=error.public_message) from error

    document_id = str(uuid4())
    document = {
        "id": document_id,
        "user_id": owner_id,
        "display_name": filename,
        "original_filename": filename,
        "file_size": len(pdf_bytes),
        "page_count": len(pages),
        "chunk_count": len(chunks),
        "status": "processing",
        "storage_path": f"{owner_id}/{document_id}.pdf",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    persisted_chunks = [
        {
            "id": str(uuid4()),
            "page_number": chunk.page_number,
            "chunk_text": chunk.text,
            "embedding": vector,
        }
        for chunk, vector in zip(chunks, vectors, strict=True)
    ]
    try:
        saved = _repo(request).create_document(
            document, persisted_chunks, pdf_bytes, _token(request)
        )
    except PersistenceError as error:
        raise _persistence_error(error) from error
    return _document_response(saved)


@router.patch("/documents/{document_id}", response_model=DocumentResponse)
def rename_document(
    document_id: str,
    body: RenameDocumentRequest,
    request: Request,
    owner_id: str = Depends(get_current_user),
) -> dict:
    _owned_document(request, document_id, owner_id)
    display_name = body.display_name.strip()
    if not display_name:
        raise HTTPException(status_code=422, detail="A document name is required.")
    try:
        result = _repo(request).rename_document(
            document_id, owner_id, display_name, _token(request)
        )
    except PersistenceError as error:
        raise _persistence_error(error) from error
    if not result:
        raise HTTPException(status_code=404, detail="Document not found.")
    return _document_response(result)


@router.delete("/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: str,
    request: Request,
    owner_id: str = Depends(get_current_user),
) -> None:
    document = _owned_document(request, document_id, owner_id)
    try:
        _repo(request).delete_document(document, owner_id, _token(request))
    except PersistenceError as error:
        raise _persistence_error(error) from error


@router.post(
    "/documents/{document_id}/conversations",
    response_model=ConversationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_conversation(
    document_id: str,
    body: CreateConversationRequest,
    request: Request,
    owner_id: str = Depends(get_current_user),
) -> dict:
    document = _owned_document(request, document_id, owner_id)
    if document.get("status") != "ready":
        raise HTTPException(
            status_code=409, detail="This document is not ready for a new chat."
        )
    title = body.title.strip()
    if not title:
        raise HTTPException(status_code=422, detail="A chat title is required.")
    try:
        return _repo(request).create_conversation(
            document_id, owner_id, title, _token(request)
        )
    except PersistenceError as error:
        raise _persistence_error(error) from error


@router.get(
    "/documents/{document_id}/conversations",
    response_model=list[ConversationResponse],
)
def list_conversations(
    document_id: str,
    request: Request,
    owner_id: str = Depends(get_current_user),
) -> list[dict]:
    _owned_document(request, document_id, owner_id)
    try:
        return _repo(request).list_conversations(
            owner_id, _token(request), document_id
        )
    except PersistenceError as error:
        raise _persistence_error(error) from error


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=ConversationMessagesResponse,
)
def get_conversation_messages(
    conversation_id: str,
    request: Request,
    owner_id: str = Depends(get_current_user),
) -> dict:
    try:
        repository = _repo(request)
        conversation = repository.get_conversation(
            conversation_id, owner_id, _token(request)
        )
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        messages = repository.list_messages(
            conversation_id, owner_id, _token(request)
        )
        return {"conversation": conversation, "messages": messages}
    except PersistenceError as error:
        raise _persistence_error(error) from error


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=SendMessageResponse,
)
def send_conversation_message(
    conversation_id: str,
    body: QuestionRequest,
    request: Request,
    owner_id: str = Depends(get_current_user),
) -> dict:
    repository = _repo(request)
    token = _token(request)
    try:
        conversation = repository.get_conversation(conversation_id, owner_id, token)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        existing_messages = repository.list_messages(
            conversation_id, owner_id, token
        )
        user_message = repository.add_user_message(
            conversation_id, owner_id, body.question, [], token
        )
        if not any(message["role"] == "user" for message in existing_messages):
            repository.rename_conversation(
                conversation_id,
                owner_id,
                body.question.strip()[:120] or "New chat",
                token,
            )
    except PersistenceError as error:
        raise _persistence_error(error) from error

    answer, sources = _answer_question(
        request,
        QuestionRequest(question=body.question),
        owner_id,
        conversation["document_id"],
    )
    try:
        assistant_message = repository.add_assistant_message(
            conversation_id,
            owner_id,
            answer.answer,
            sources,
            token,
        )
    except PersistenceError as error:
        raise _persistence_error(error) from error
    return {"user_message": user_message, "assistant_message": assistant_message}


@router.post("/documents/{document_id}/questions", response_model=QuestionResponse)
def ask_question(
    document_id: str,
    body: QuestionRequest,
    request: Request,
    owner_id: str = Depends(get_current_user),
) -> QuestionResponse:
    result, _ = _answer_question(request, body, owner_id, document_id)
    return result
