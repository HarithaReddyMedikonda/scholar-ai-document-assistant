import { getAccessToken } from "../auth/supabase";

const apiBaseUrl = import.meta.env.DEV
  ? ""
  : (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

export interface UploadedDocument {
  document_id: string;
  filename: string;
  display_name: string;
  original_filename: string;
  page_count: number;
  chunk_count: number;
  file_size: number;
  status: string;
  created_at: string;
}

export interface Conversation {
  id: string;
  document_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface Source {
  page: number;
  excerpt: string;
  relevance_score: number;
}

export interface QuestionResponse {
  answer: string;
  sources: Source[];
  insufficient_evidence: boolean;
}

export interface StoredMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: Source[];
  created_at: string;
}

export interface ApiError extends Error {
  status?: number;
}

async function readError(response: Response): Promise<ApiError> {
  let message = `Request failed (${response.status}).`;
  try {
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "detail" in body &&
      typeof body.detail === "string"
    ) {
      message = body.detail;
    }
  } catch {
    // Keep the HTTP status message when the server response is not JSON.
  }
  return Object.assign(new Error(message), { status: response.status });
}

export async function uploadDocument(
  file: File,
  onProgress: (percentage: number) => void,
): Promise<UploadedDocument> {
  const accessToken = await getAccessToken();
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${apiBaseUrl}/api/documents`);
    request.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    request.responseType = "json";
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });
    request.addEventListener("load", () => {
      if (request.status >= 200 && request.status < 300) {
        resolve(request.response as UploadedDocument);
      } else {
        const detail =
          typeof request.response?.detail === "string"
            ? request.response.detail
            : `Request failed (${request.status}).`;
        reject(Object.assign(new Error(detail), { status: request.status }));
      }
    });
    request.addEventListener("error", () => {
      reject(new Error("Could not reach the assistant server. Check that the backend is running."));
    });
    request.addEventListener("abort", () => reject(new Error("Upload was cancelled.")));
    const body = new FormData();
    body.append("file", file);
    request.send(body);
  });
}

export async function askQuestion(
  documentId: string,
  question: string,
): Promise<QuestionResponse> {
  const accessToken = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(
      `${apiBaseUrl}/api/documents/${encodeURIComponent(documentId)}/questions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ question }),
      },
    );
  } catch {
    throw new Error("Could not reach the assistant server. Check that the backend is running.");
  }
  if (!response.ok) throw await readError(response);
  return (await response.json()) as QuestionResponse;
}

async function authorizedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const accessToken = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      headers: {
        ...init.headers,
        Authorization: `Bearer ${accessToken}`,
        ...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      },
    });
  } catch {
    throw new Error("Could not reach the assistant server. Check that the backend is running.");
  }
  if (!response.ok) throw await readError(response);
  return response;
}

export async function listDocuments(): Promise<UploadedDocument[]> {
  return (await authorizedFetch("/api/documents")).json() as Promise<UploadedDocument[]>;
}

export async function renameDocument(
  documentId: string,
  displayName: string,
): Promise<UploadedDocument> {
  return (await authorizedFetch(`/api/documents/${encodeURIComponent(documentId)}`, {
    method: "PATCH",
    body: JSON.stringify({ display_name: displayName }),
  })).json() as Promise<UploadedDocument>;
}

export async function deleteDocument(documentId: string): Promise<void> {
  await authorizedFetch(`/api/documents/${encodeURIComponent(documentId)}`, {
    method: "DELETE",
  });
}

export async function listConversations(documentId: string): Promise<Conversation[]> {
  return (await authorizedFetch(
    `/api/documents/${encodeURIComponent(documentId)}/conversations`,
  )).json() as Promise<Conversation[]>;
}

export async function createConversation(documentId: string): Promise<Conversation> {
  return (await authorizedFetch(
    `/api/documents/${encodeURIComponent(documentId)}/conversations`,
    { method: "POST", body: JSON.stringify({ title: "New chat" }) },
  )).json() as Promise<Conversation>;
}

export async function getConversationMessages(
  conversationId: string,
): Promise<{ conversation: Conversation; messages: StoredMessage[] }> {
  return (await authorizedFetch(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
  )).json() as Promise<{ conversation: Conversation; messages: StoredMessage[] }>;
}

export async function sendConversationMessage(
  conversationId: string,
  question: string,
): Promise<{ user_message: StoredMessage; assistant_message: StoredMessage }> {
  return (await authorizedFetch(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
    { method: "POST", body: JSON.stringify({ question }) },
  )).json() as Promise<{ user_message: StoredMessage; assistant_message: StoredMessage }>;
}

export async function checkHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${apiBaseUrl}/api/health`);
    return response.ok;
  } catch {
    return false;
  }
}
