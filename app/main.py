from fastapi import FastAPI

from app.api.routes import router
from app.config import Settings, get_settings
from app.services.answer_generation import AnswerProvider, OpenAIAnswerGenerator
from app.services.embeddings import EmbeddingProvider, OpenAIEmbeddings
from app.services.persistence import DocumentRepository, SupabaseRepository


def create_app(
    settings: Settings | None = None,
    embedding_provider: EmbeddingProvider | None = None,
    answer_provider: AnswerProvider | None = None,
    repository: DocumentRepository | None = None,
) -> FastAPI:
    application = FastAPI(
        title="Intelligent Academic Document Assistant",
        description="Ask grounded questions about uploaded research-paper PDFs.",
        version="0.1.0",
    )
    application.state.settings = settings or get_settings()
    application.state.embedding_provider = embedding_provider or OpenAIEmbeddings(
        application.state.settings
    )
    application.state.answer_provider = answer_provider or OpenAIAnswerGenerator(
        application.state.settings
    )
    application.state.repository = repository or SupabaseRepository(
        application.state.settings
    )
    application.include_router(router, prefix="/api")
    return application


app = create_app()
