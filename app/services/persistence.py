from __future__ import annotations

import logging
from typing import Any, Protocol
from urllib.parse import quote

import httpx

logger = logging.getLogger(__name__)


class PersistenceError(Exception):
    def __init__(
        self,
        message: str,
        status_code: int = 502,
        *,
        supabase_code: str | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.supabase_code = supabase_code


class DocumentRepository(Protocol):
    def create_document(
        self, document: dict[str, Any], chunks: list[dict[str, Any]], pdf_bytes: bytes, token: str
    ) -> dict[str, Any]: ...

    def list_documents(self, owner_id: str, token: str) -> list[dict[str, Any]]: ...

    def get_document(
        self, document_id: str, owner_id: str, token: str
    ) -> dict[str, Any] | None: ...

    def rename_document(
        self, document_id: str, owner_id: str, name: str, token: str
    ) -> dict[str, Any] | None: ...

    def get_chunks(
        self, document_id: str, owner_id: str, token: str
    ) -> list[dict[str, Any]]: ...

    def delete_document(
        self, document: dict[str, Any], owner_id: str, token: str
    ) -> None: ...

    def create_conversation(
        self, document_id: str, owner_id: str, title: str, token: str
    ) -> dict[str, Any]: ...

    def list_conversations(
        self, owner_id: str, token: str, document_id: str | None = None
    ) -> list[dict[str, Any]]: ...

    def get_conversation(
        self, conversation_id: str, owner_id: str, token: str
    ) -> dict[str, Any] | None: ...

    def list_messages(
        self, conversation_id: str, owner_id: str, token: str
    ) -> list[dict[str, Any]]: ...

    def add_user_message(
        self,
        conversation_id: str,
        owner_id: str,
        content: str,
        sources: list[dict[str, Any]],
        token: str,
    ) -> dict[str, Any]: ...

    def add_assistant_message(
        self,
        conversation_id: str,
        owner_id: str,
        content: str,
        sources: list[dict[str, Any]],
        token: str,
    ) -> dict[str, Any]: ...

    def rename_conversation(
        self, conversation_id: str, owner_id: str, title: str, token: str
    ) -> None: ...


class SupabaseRepository:
    def __init__(self, settings: Any) -> None:
        self._url = (settings.supabase_url or "").rstrip("/")
        self._anon_key = settings.supabase_anon_key or ""
        self._service_role_key = settings.supabase_service_role_key or ""
        self._bucket = settings.supabase_storage_bucket

    def _request(
        self,
        method: str,
        path: str,
        token: str,
        *,
        params: dict[str, str] | None = None,
        json: Any = None,
        content: bytes | None = None,
        headers: dict[str, str] | None = None,
        use_service_role: bool = False,
    ) -> httpx.Response:
        if not self._url or not self._anon_key:
            raise PersistenceError(
                "Supabase persistence is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY.",
                503,
            )
        api_key = self._anon_key
        access_token = token
        if use_service_role:
            if not self._service_role_key:
                raise PersistenceError(
                    "Trusted assistant-message persistence is not configured. "
                    "Set SUPABASE_SERVICE_ROLE_KEY on the backend.",
                    503,
                )
            api_key = self._service_role_key
            access_token = self._service_role_key
        request_headers = {
            "apikey": api_key,
            "Authorization": f"Bearer {access_token}",
        }
        request_headers.update(headers or {})
        try:
            response = httpx.request(
                method,
                f"{self._url}{path}",
                params=params,
                json=json,
                content=content,
                headers=request_headers,
                timeout=60.0,
            )
        except httpx.RequestError as error:
            raise PersistenceError("Supabase storage or database is unavailable.", 503) from error
        if response.status_code >= 400:
            try:
                body = response.json()
            except ValueError:
                body = {}
            error = body if isinstance(body, dict) else {}
            code = error.get("code") or error.get("statusCode")
            code = str(code) if code is not None else None
            service = "storage" if path.startswith("/storage/") else "postgrest"
            resource = (
                "object"
                if path.startswith("/storage/v1/object")
                else path.removeprefix("/rest/v1/").split("/", 1)[0]
            )
            logger.error(
                "Supabase persistence request failed service=%s method=%s resource=%s "
                "http_status=%s supabase_code=%s",
                service,
                method,
                resource,
                response.status_code,
                code or "unavailable",
            )
            if code == "NoSuchBucket":
                raise PersistenceError(
                    f"Supabase Storage bucket '{self._bucket}' was not found. "
                    "Apply the Scholar Supabase migration and confirm SUPABASE_STORAGE_BUCKET.",
                    503,
                    supabase_code=code,
                )
            if code == "PGRST205":
                raise PersistenceError(
                    "A required Scholar database table is missing from Supabase. "
                    "Apply supabase/migrations/202611050001_persistent_documents_and_chats.sql "
                    f"and retry. ({code})",
                    503,
                    supabase_code=code,
                )
            if code == "42501":
                raise PersistenceError(
                    "Supabase denied this database operation. Check the authenticated "
                    "user's grants and Row Level Security policies. (42501)",
                    403,
                    supabase_code=code,
                )
            if response.status_code in (401, 403):
                raise PersistenceError(
                    "Supabase denied access to this resource."
                    + (f" ({code})" if code else ""),
                    403,
                    supabase_code=code,
                )
            if response.status_code == 404:
                raise PersistenceError(
                    "Supabase resource not found."
                    + (f" ({code})" if code else ""),
                    404,
                    supabase_code=code,
                )
            diagnostic = f" ({code})" if code else ""
            raise PersistenceError(
                f"Supabase persistence request failed with HTTP {response.status_code}"
                f"{diagnostic}. Check the backend log for the operation details.",
                503 if response.status_code >= 500 or response.status_code == 429 else 502,
                supabase_code=code,
            )
        return response

    @staticmethod
    def _rows(response: httpx.Response) -> list[dict[str, Any]]:
        try:
            value = response.json()
        except ValueError as error:
            raise PersistenceError("Supabase returned an invalid response.") from error
        if isinstance(value, list):
            return value
        if isinstance(value, dict):
            return [value]
        raise PersistenceError("Supabase returned an invalid response.")

    def _storage_path(self, path: str) -> str:
        return f"/storage/v1/object/{quote(self._bucket, safe='')}/{quote(path, safe='/')}"

    def _delete_storage(self, path: str, token: str) -> None:
        try:
            self._request(
                "DELETE",
                f"/storage/v1/object/{quote(self._bucket, safe='')}",
                token,
                json={"prefixes": [path]},
            )
        except PersistenceError as error:
            if error.status_code != 404:
                raise

    def _upload_storage(self, path: str, contents: bytes, token: str) -> None:
        self._request(
            "POST",
            self._storage_path(path),
            token,
            content=contents,
            headers={"Content-Type": "application/pdf", "x-upsert": "true"},
        )

    def create_document(
        self,
        document: dict[str, Any],
        chunks: list[dict[str, Any]],
        pdf_bytes: bytes,
        token: str,
    ) -> dict[str, Any]:
        path = document["storage_path"]
        self._upload_storage(path, pdf_bytes, token)
        try:
            self._request(
                "POST",
                "/rest/v1/documents",
                token,
                json=document,
                headers={"Prefer": "return=minimal"},
            )
            batch_size = 64
            for start in range(0, len(chunks), batch_size):
                batch = [
                    {
                        **chunk,
                        "document_id": document["id"],
                        "user_id": document["user_id"],
                    }
                    for chunk in chunks[start : start + batch_size]
                ]
                self._request(
                    "POST",
                    "/rest/v1/document_chunks",
                    token,
                    json=batch,
                    headers={"Prefer": "return=minimal"},
                )
            self._request(
                "PATCH",
                "/rest/v1/documents",
                token,
                params={
                    "id": f"eq.{document['id']}",
                    "user_id": f"eq.{document['user_id']}",
                },
                json={"status": "ready"},
                headers={"Prefer": "return=minimal"},
            )
            return {**document, "status": "ready"}
        except PersistenceError as operation_error:
            cleanup_errors: list[PersistenceError] = []
            if operation_error.supabase_code != "PGRST205":
                try:
                    self._request(
                        "DELETE",
                        "/rest/v1/documents",
                        token,
                        params={
                            "id": f"eq.{document['id']}",
                            "user_id": f"eq.{document['user_id']}",
                        },
                        headers={"Prefer": "return=minimal"},
                    )
                except PersistenceError as cleanup_error:
                    if cleanup_error.status_code != 404:
                        cleanup_errors.append(cleanup_error)
            try:
                self._delete_storage(path, token)
            except PersistenceError as cleanup_error:
                cleanup_errors.append(cleanup_error)
            if cleanup_errors:
                raise PersistenceError(
                    f"{operation_error} Cleanup also failed; the document may remain in processing state.",
                    operation_error.status_code,
                    supabase_code=operation_error.supabase_code,
                ) from cleanup_errors[0]
            raise

    def list_documents(self, owner_id: str, token: str) -> list[dict[str, Any]]:
        response = self._request(
            "GET",
            "/rest/v1/documents",
            token,
            params={
                "select": "id,display_name,original_filename,file_size,page_count,chunk_count,status,created_at",
                "user_id": f"eq.{owner_id}",
                "order": "created_at.desc",
            },
        )
        return self._rows(response)

    def get_document(
        self, document_id: str, owner_id: str, token: str
    ) -> dict[str, Any] | None:
        response = self._request(
            "GET",
            "/rest/v1/documents",
            token,
            params={
                "select": "id,user_id,display_name,original_filename,file_size,page_count,chunk_count,status,storage_path,created_at",
                "id": f"eq.{document_id}",
                "user_id": f"eq.{owner_id}",
                "limit": "1",
            },
        )
        rows = self._rows(response)
        return rows[0] if rows else None

    def rename_document(
        self, document_id: str, owner_id: str, name: str, token: str
    ) -> dict[str, Any] | None:
        response = self._request(
            "PATCH",
            "/rest/v1/documents",
            token,
            params={
                "id": f"eq.{document_id}",
                "user_id": f"eq.{owner_id}",
            },
            json={"display_name": name},
            headers={"Prefer": "return=representation"},
        )
        rows = self._rows(response)
        return rows[0] if rows else None

    def get_chunks(
        self, document_id: str, owner_id: str, token: str
    ) -> list[dict[str, Any]]:
        response = self._request(
            "GET",
            "/rest/v1/document_chunks",
            token,
            params={
                "select": "id,page_number,chunk_text,embedding",
                "document_id": f"eq.{document_id}",
                "user_id": f"eq.{owner_id}",
                "order": "created_at.asc,id.asc",
            },
        )
        return self._rows(response)

    def delete_document(
        self, document: dict[str, Any], owner_id: str, token: str
    ) -> None:
        path = document["storage_path"]
        try:
            backup = self._request("GET", self._storage_path(path), token).content
        except PersistenceError as error:
            if error.status_code != 404:
                raise
            backup = None
        self._delete_storage(path, token)
        try:
            response = self._request(
                "DELETE",
                "/rest/v1/documents",
                token,
                params={
                    "id": f"eq.{document['id']}",
                    "user_id": f"eq.{owner_id}",
                },
                headers={"Prefer": "return=representation"},
            )
            if not self._rows(response):
                raise PersistenceError("Document not found.", 404)
        except PersistenceError as error:
            if backup is not None:
                try:
                    self._upload_storage(path, backup, token)
                except PersistenceError as restore_error:
                    raise PersistenceError(
                        "Document deletion failed after its PDF was removed; storage restoration also failed."
                    ) from restore_error
            raise error

    def create_conversation(
        self, document_id: str, owner_id: str, title: str, token: str
    ) -> dict[str, Any]:
        response = self._request(
            "POST",
            "/rest/v1/conversations",
            token,
            json={"document_id": document_id, "user_id": owner_id, "title": title},
            headers={"Prefer": "return=representation"},
        )
        rows = self._rows(response)
        if not rows:
            raise PersistenceError("Conversation could not be created.")
        return rows[0]

    def list_conversations(
        self,
        owner_id: str,
        token: str,
        document_id: str | None = None,
    ) -> list[dict[str, Any]]:
        params = {
            "select": "id,document_id,title,created_at,updated_at",
            "user_id": f"eq.{owner_id}",
            "order": "updated_at.desc",
        }
        if document_id:
            params["document_id"] = f"eq.{document_id}"
        return self._rows(
            self._request("GET", "/rest/v1/conversations", token, params=params)
        )

    def get_conversation(
        self, conversation_id: str, owner_id: str, token: str
    ) -> dict[str, Any] | None:
        response = self._request(
            "GET",
            "/rest/v1/conversations",
            token,
            params={
                "select": "id,user_id,document_id,title,created_at,updated_at",
                "id": f"eq.{conversation_id}",
                "user_id": f"eq.{owner_id}",
                "limit": "1",
            },
        )
        rows = self._rows(response)
        return rows[0] if rows else None

    def list_messages(
        self, conversation_id: str, owner_id: str, token: str
    ) -> list[dict[str, Any]]:
        response = self._request(
            "GET",
            "/rest/v1/messages",
            token,
            params={
                "select": "id,role,content,sources,created_at",
                "conversation_id": f"eq.{conversation_id}",
                "user_id": f"eq.{owner_id}",
                "order": "created_at.asc,id.asc",
            },
        )
        return self._rows(response)

    def _insert_message(
        self,
        conversation_id: str,
        owner_id: str,
        role: str,
        content: str,
        sources: list[dict[str, Any]],
        token: str,
        *,
        use_service_role: bool = False,
    ) -> dict[str, Any]:
        response = self._request(
            "POST",
            "/rest/v1/messages",
            token,
            json={
                "conversation_id": conversation_id,
                "user_id": owner_id,
                "role": role,
                "content": content,
                "sources": sources,
            },
            headers={"Prefer": "return=representation"},
            use_service_role=use_service_role,
        )
        rows = self._rows(response)
        if not rows:
            raise PersistenceError("Message could not be saved.")
        return rows[0]

    def add_user_message(
        self,
        conversation_id: str,
        owner_id: str,
        content: str,
        sources: list[dict[str, Any]],
        token: str,
    ) -> dict[str, Any]:
        return self._insert_message(
            conversation_id, owner_id, "user", content, sources, token
        )

    def add_assistant_message(
        self,
        conversation_id: str,
        owner_id: str,
        content: str,
        sources: list[dict[str, Any]],
        token: str,
    ) -> dict[str, Any]:
        if not self.get_conversation(conversation_id, owner_id, token):
            raise PersistenceError("Conversation not found.", 404)
        return self._insert_message(
            conversation_id,
            owner_id,
            "assistant",
            content,
            sources,
            token,
            use_service_role=True,
        )

    def rename_conversation(
        self, conversation_id: str, owner_id: str, title: str, token: str
    ) -> None:
        self._request(
            "PATCH",
            "/rest/v1/conversations",
            token,
            params={"id": f"eq.{conversation_id}", "user_id": f"eq.{owner_id}"},
            json={"title": title},
        )


class MemoryRepository:
    """Test-only repository; production app instances use SupabaseRepository."""

    def __init__(self) -> None:
        self.documents: dict[str, dict[str, Any]] = {}
        self.chunks: dict[str, list[dict[str, Any]]] = {}
        self.conversations: dict[str, dict[str, Any]] = {}
        self.messages: dict[str, list[dict[str, Any]]] = {}

    def create_document(
        self, document: dict[str, Any], chunks: list[dict[str, Any]], pdf_bytes: bytes, token: str
    ) -> dict[str, Any]:
        saved = {**document, "status": "ready"}
        self.documents[document["id"]] = saved
        self.chunks[document["id"]] = chunks
        return saved

    def list_documents(self, owner_id: str, token: str) -> list[dict[str, Any]]:
        return [
            self._public_doc(doc)
            for doc in self.documents.values()
            if doc["user_id"] == owner_id
        ]

    def get_document(self, document_id: str, owner_id: str, token: str) -> dict[str, Any] | None:
        document = self.documents.get(document_id)
        return document if document and document["user_id"] == owner_id else None

    def rename_document(self, document_id: str, owner_id: str, name: str, token: str) -> dict[str, Any] | None:
        document = self.get_document(document_id, owner_id, token)
        if document:
            document["display_name"] = name
        return document

    def get_chunks(self, document_id: str, owner_id: str, token: str) -> list[dict[str, Any]]:
        return self.chunks.get(document_id, []) if self.get_document(document_id, owner_id, token) else []

    def delete_document(self, document: dict[str, Any], owner_id: str, token: str) -> None:
        self.documents.pop(document["id"], None)
        self.chunks.pop(document["id"], None)
        conversation_ids = [
            key for key, value in self.conversations.items()
            if value["document_id"] == document["id"] and value["user_id"] == owner_id
        ]
        for key in conversation_ids:
            self.conversations.pop(key, None)
            self.messages.pop(key, None)

    def create_conversation(self, document_id: str, owner_id: str, title: str, token: str) -> dict[str, Any]:
        from datetime import datetime, timezone
        from uuid import uuid4

        now = datetime.now(timezone.utc).isoformat()
        conversation = {
            "id": str(uuid4()), "document_id": document_id, "user_id": owner_id,
            "title": title, "created_at": now, "updated_at": now,
        }
        self.conversations[conversation["id"]] = conversation
        self.messages[conversation["id"]] = []
        return conversation

    def list_conversations(self, owner_id: str, token: str, document_id: str | None = None) -> list[dict[str, Any]]:
        return [
            value for value in self.conversations.values()
            if value["user_id"] == owner_id and (document_id is None or value["document_id"] == document_id)
        ]

    def get_conversation(self, conversation_id: str, owner_id: str, token: str) -> dict[str, Any] | None:
        conversation = self.conversations.get(conversation_id)
        return conversation if conversation and conversation["user_id"] == owner_id else None

    def list_messages(self, conversation_id: str, owner_id: str, token: str) -> list[dict[str, Any]]:
        return list(self.messages.get(conversation_id, [])) if self.get_conversation(conversation_id, owner_id, token) else []

    def _add_message(
        self,
        conversation_id: str,
        owner_id: str,
        role: str,
        content: str,
        sources: list[dict[str, Any]],
        token: str,
    ) -> dict[str, Any]:
        if not self.get_conversation(conversation_id, owner_id, token):
            raise PersistenceError("Conversation not found.", 404)
        from datetime import datetime, timezone
        from uuid import uuid4

        message = {
            "id": str(uuid4()), "role": role, "content": content,
            "sources": sources, "created_at": datetime.now(timezone.utc).isoformat(),
        }
        self.messages[conversation_id].append(message)
        self.conversations[conversation_id]["updated_at"] = message["created_at"]
        return message

    def add_user_message(self, conversation_id: str, owner_id: str, content: str, sources: list[dict[str, Any]], token: str) -> dict[str, Any]:
        return self._add_message(conversation_id, owner_id, "user", content, sources, token)

    def add_assistant_message(self, conversation_id: str, owner_id: str, content: str, sources: list[dict[str, Any]], token: str) -> dict[str, Any]:
        return self._add_message(conversation_id, owner_id, "assistant", content, sources, token)

    def rename_conversation(self, conversation_id: str, owner_id: str, title: str, token: str) -> None:
        conversation = self.get_conversation(conversation_id, owner_id, token)
        if conversation:
            conversation["title"] = title

    @staticmethod
    def _public_doc(document: dict[str, Any]) -> dict[str, Any]:
        return {
            key: value for key, value in document.items()
            if key not in {"user_id", "storage_path"}
        }
