from typing import Protocol

from openai import APIConnectionError, APIStatusError, AuthenticationError, OpenAI
from openai import OpenAIError, RateLimitError

from app.config import Settings
from app.services.errors import ConfigurationError, ProviderError


class EmbeddingProvider(Protocol):
    def embed(self, texts: list[str]) -> list[list[float]]: ...


class OpenAIEmbeddings:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def embed(self, texts: list[str]) -> list[list[float]]:
        if not self._settings.openai_api_key:
            raise ConfigurationError(
                "OpenAI is not configured. Set OPENAI_API_KEY in your local .env file."
            )

        try:
            client = OpenAI(api_key=self._settings.openai_api_key)
            vectors: list[list[float]] = []
            for start in range(0, len(texts), 64):
                response = client.embeddings.create(
                    model=self._settings.openai_embedding_model,
                    input=texts[start : start + 64],
                )
                batch = sorted(response.data, key=lambda item: item.index)
                if len(batch) != min(64, len(texts) - start):
                    raise ProviderError(
                        "OpenAI returned an incomplete embedding response."
                    )
                vectors.extend(item.embedding for item in batch)
            return vectors
        except AuthenticationError as error:
            raise ProviderError(
                "OpenAI rejected the configured API key. Check OPENAI_API_KEY.",
                status_code=502,
            ) from error
        except RateLimitError as error:
            raise ProviderError(
                "OpenAI rate limit or quota reached. Check your account and try again later.",
                status_code=503,
            ) from error
        except APIConnectionError as error:
            raise ProviderError(
                "Could not connect to OpenAI. Check the network and try again.",
                status_code=502,
            ) from error
        except APIStatusError as error:
            raise ProviderError(
                "OpenAI could not complete the embedding request.",
                status_code=502,
            ) from error
        except OpenAIError as error:
            raise ProviderError(
                "OpenAI could not complete the embedding request.", status_code=502
            ) from error
