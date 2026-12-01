import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import {
  checkHealth,
  createConversation,
  deleteDocument,
  getConversationMessages,
  listConversations,
  listDocuments,
  renameDocument,
  sendConversationMessage,
  uploadDocument,
  type Conversation,
  type Source,
  type StoredMessage,
  type UploadedDocument,
} from "./api/client";
import AuthPage from "./auth/AuthPage";
import AuthCallback from "./auth/AuthCallback";
import { useAuth } from "./auth/AuthProvider";
import { ForgotPasswordPage, ResetPasswordPage } from "./auth/PasswordPages";
import { supabase } from "./auth/supabase";
import ChatPanel, { type ConversationMessage } from "./components/ChatPanel";
import Sidebar from "./components/Sidebar";
import LandingPage from "./components/LandingPage";
import FleetPrototype from "./components/FleetPrototype";

export default function App() {
  useEffect(() => {
    const root = document.documentElement;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    if (reducedMotion || !finePointer) return;

    let animationFrame = 0;
    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      cancelAnimationFrame(animationFrame);
      animationFrame = requestAnimationFrame(() => {
        root.style.setProperty("--cursor-x", `${event.clientX}px`);
        root.style.setProperty("--cursor-y", `${event.clientY}px`);
        root.style.setProperty("--cursor-light-opacity", "1");
      });
    };
    const handlePointerLeave = () => root.style.setProperty("--cursor-light-opacity", "0");

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerleave", handlePointerLeave);
    return () => {
      cancelAnimationFrame(animationFrame);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerleave", handlePointerLeave);
      root.style.removeProperty("--cursor-x");
      root.style.removeProperty("--cursor-y");
      root.style.removeProperty("--cursor-light-opacity");
    };
  }, []);

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/fleet" element={<FleetPrototype />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/signup" element={<AuthPage mode="signup" />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/app" element={<ProtectedWorkspace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function ProtectedWorkspace() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <main className="auth-loading" role="status">Restoring your secure session…</main>;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Workspace />;
}

function Workspace() {
  const { user } = useAuth();
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [busyDocumentId, setBusyDocumentId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<"new-chat" | "rename" | "delete" | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [conversationLoading, setConversationLoading] = useState(false);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const selectionGeneration = useRef(0);

  useEffect(() => {
    let mounted = true;
    checkHealth().then((online) => {
      if (mounted) setServerOnline(online);
    });
    listDocuments().then((items) => {
      if (mounted) setDocuments(items);
    }).catch((error: unknown) => {
      if (mounted) setAccountError(error instanceof Error ? error.message : "Could not load your documents.");
    });
    return () => { mounted = false; };
  }, [user?.id]);

  const activeDocument = useMemo(
    () => documents.find((document) => document.document_id === activeId),
    [documents, activeId],
  );
  function toConversationMessage(message: StoredMessage): ConversationMessage {
    const sources: Source[] = message.sources ?? [];
    const insufficient = message.role === "assistant" &&
      message.content === "The document does not contain enough information to answer this question.";
    return {
      id: message.id,
      role: message.role,
      text: message.content,
      ...(message.role === "assistant" ? {
        result: { answer: message.content, sources, insufficient_evidence: insufficient },
      } : {}),
    };
  }

  async function openConversation(conversation: Conversation) {
    const generation = ++selectionGeneration.current;
    setBusyDocumentId(null);
    setBusyAction(null);
    setActiveId(conversation.document_id);
    setActiveConversationId(conversation.id);
    setMessages([]);
    setQuestionError(null);
    setActionNotice(null);
    setConversationLoading(true);
    try {
      const result = await getConversationMessages(conversation.id);
      if (generation !== selectionGeneration.current) return;
      setMessages(result.messages.map(toConversationMessage));
      setConversations((current) => current.map((item) =>
        item.id === result.conversation.id ? result.conversation : item,
      ));
    } catch (error) {
      if (generation === selectionGeneration.current) {
        setMessages([]);
        setQuestionError(error instanceof Error ? error.message : "Could not restore this chat.");
      }
    } finally {
      if (generation === selectionGeneration.current) setConversationLoading(false);
    }
  }

  async function openDocument(documentId: string) {
    const generation = ++selectionGeneration.current;
    setBusyDocumentId(null);
    setBusyAction(null);
    setActiveId(documentId);
    setActiveConversationId(null);
    setConversations([]);
    setMessages([]);
    setQuestionError(null);
    setActionNotice(null);
    setConversationLoading(true);
    try {
      const items = await listConversations(documentId);
      if (generation !== selectionGeneration.current) return;
      setConversations(items);
      if (items.length) {
        const selected = items[0];
        setActiveConversationId(selected.id);
        const result = await getConversationMessages(selected.id);
        if (generation !== selectionGeneration.current) return;
        setMessages(result.messages.map(toConversationMessage));
      } else {
        const created = await createConversation(documentId);
        if (generation !== selectionGeneration.current) return;
        setConversations([created]);
        setActiveConversationId(created.id);
      }
    } catch (error) {
      if (generation === selectionGeneration.current) {
        setQuestionError(error instanceof Error ? error.message : "Could not load this paper's chats.");
      }
    } finally {
      if (generation === selectionGeneration.current) setConversationLoading(false);
    }
  }

  async function startNewChat(documentId: string) {
    const generation = ++selectionGeneration.current;
    setActiveId(documentId);
    setActiveConversationId(null);
    setConversations([]);
    setMessages([]);
    setConversationLoading(true);
    setBusyDocumentId(documentId);
    setBusyAction("new-chat");
    setActionNotice(null);
    setQuestionError(null);
    try {
      const conversation = await createConversation(documentId);
      if (generation !== selectionGeneration.current) return;
      setActiveId(documentId);
      setActiveConversationId(conversation.id);
      setMessages([]);
      setConversations([conversation]);
      setActionNotice("New chat created.");
      try {
        const items = await listConversations(documentId);
        if (generation === selectionGeneration.current) setConversations(items);
      } catch {
        if (generation === selectionGeneration.current) {
          setActionNotice("New chat created; the history list could not be refreshed.");
        }
      }
    } catch (error) {
      if (generation === selectionGeneration.current) {
        setQuestionError(error instanceof Error ? error.message : "Could not create a new chat.");
      }
    } finally {
      if (generation === selectionGeneration.current) {
        setBusyDocumentId(null);
        setBusyAction(null);
        setConversationLoading(false);
      }
    }
  }

  const handleUpload = useCallback(async (file: File) => {
    setUploadError(null);
    if (!file.name.toLowerCase().endsWith(".pdf") || (file.type && file.type !== "application/pdf")) {
      setUploadError("This file type isn’t supported. Please choose a PDF document.");
      return;
    }
    setUploading(true);
    setProgress(0);
    try {
      const document = await uploadDocument(file, setProgress);
      setDocuments((current) => [document, ...current]);
      const generation = ++selectionGeneration.current;
      setActiveId(document.document_id);
      setActiveConversationId(null);
      setMessages([]);
      setConversationLoading(true);
      setServerOnline(true);
      try {
        const conversation = await createConversation(document.document_id);
        if (generation === selectionGeneration.current) {
          setConversations([conversation]);
          setActiveConversationId(conversation.id);
        }
      } catch (error) {
        if (generation === selectionGeneration.current) {
          setQuestionError(
            error instanceof Error
              ? `PDF uploaded, but a new chat could not be created: ${error.message}`
              : "PDF uploaded, but a new chat could not be created.",
          );
        }
      } finally {
        if (generation === selectionGeneration.current) setConversationLoading(false);
      }
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "The PDF could not be uploaded.");
      if (error instanceof Error && error.message.includes("reach the assistant server")) {
        setServerOnline(false);
      }
    } finally {
      setUploading(false);
      setProgress(0);
    }
  }, []);

  async function handleAsk(question: string) {
    if (!activeConversationId || sending) return;
    const conversationId = activeConversationId;
    const generation = selectionGeneration.current;
    setQuestionError(null);
    setSending(true);
    try {
      const response = await sendConversationMessage(conversationId, question);
      if (generation !== selectionGeneration.current) return;
      setMessages((current) => [
        ...current,
        toConversationMessage(response.user_message),
        toConversationMessage(response.assistant_message),
      ]);
      if (activeId) {
        try {
          const updated = await listConversations(activeId);
          if (generation === selectionGeneration.current) setConversations(updated);
        } catch {
          if (generation === selectionGeneration.current) {
            setQuestionError("Your answer was saved, but the chat list could not be refreshed.");
          }
        }
      }
      setServerOnline(true);
    } catch (error) {
      if (generation === selectionGeneration.current) {
        setQuestionError(error instanceof Error ? error.message : "Your question could not be answered.");
      }
      try {
        const restored = await getConversationMessages(conversationId);
        if (generation === selectionGeneration.current) {
          setMessages(restored.messages.map(toConversationMessage));
        }
      } catch {
        // Keep the original operation error visible.
      }
      if (error instanceof Error && error.message.includes("reach the assistant server")) {
        setServerOnline(false);
      }
    } finally {
      setSending(false);
    }
  }

  async function handleRename(document: UploadedDocument) {
    const currentName = document.display_name || document.filename;
    const nextName = window.prompt("Rename this paper", currentName)?.trim();
    if (!nextName || nextName === currentName) return;
    setBusyDocumentId(document.document_id);
    setBusyAction("rename");
    setActionNotice(null);
    setAccountError(null);
    try {
      const updated = await renameDocument(document.document_id, nextName);
      setDocuments((current) => current.map((item) =>
        item.document_id === document.document_id ? updated : item,
      ));
      setActionNotice("Paper renamed.");
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : "Could not rename this paper.");
    } finally {
      setBusyDocumentId(null);
      setBusyAction(null);
    }
  }

  async function handleDelete(document: UploadedDocument) {
    const confirmed = window.confirm(
      `Delete “${document.display_name || document.filename}”? Its PDF, indexed text, and all chats for this paper will also be deleted.`,
    );
    if (!confirmed) return;
    const generation = selectionGeneration.current;
    setBusyDocumentId(document.document_id);
    setBusyAction("delete");
    setActionNotice(null);
    setAccountError(null);
    try {
      await deleteDocument(document.document_id);
      setDocuments((current) => current.filter((item) => item.document_id !== document.document_id));
      if (activeId === document.document_id && generation === selectionGeneration.current) {
        selectionGeneration.current += 1;
        setActiveId(null);
        setActiveConversationId(null);
        setConversations([]);
        setMessages([]);
        selectionGeneration.current += 1;
      }
      setActionNotice("Paper and its conversations deleted.");
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : "Could not delete this paper.");
    } finally {
      setBusyDocumentId(null);
      setBusyAction(null);
    }
  }

  async function handleSignOut() {
    if (!supabase) return;
    setAccountError(null);
    const { error } = await supabase.auth.signOut();
    if (error) setAccountError(error.message);
  }

  function showPapersDashboard() {
    selectionGeneration.current += 1;
    setActiveId(null);
    setActiveConversationId(null);
    setConversations([]);
    setMessages([]);
    setConversationLoading(false);
    setQuestionError(null);
    setActionNotice(null);
  }

  return (
    <div className="app-shell">
      <Sidebar
        documents={documents}
        activeId={activeId}
        activeConversationId={activeConversationId}
        conversations={conversations}
        uploading={uploading}
        progress={progress}
        uploadError={uploadError}
        busyDocumentId={busyDocumentId}
        busyAction={busyAction}
        actionNotice={actionNotice}
        conversationLoading={conversationLoading}
        onWorkspaceHome={showPapersDashboard}
        onUpload={handleUpload}
        onSelect={(id) => void openDocument(id)}
        onCreateChat={(id) => void startNewChat(id)}
        onSelectConversation={(conversation) => void openConversation(conversation)}
        onRename={(document) => void handleRename(document)}
        onDelete={(document) => void handleDelete(document)}
      />
      <ChatPanel
        document={activeDocument}
        messages={messages}
        conversationLoading={conversationLoading}
        conversationAvailable={activeConversationId !== null}
        sending={sending}
        error={accountError ?? questionError}
        onAsk={handleAsk}
        onDismissError={() => {
          setQuestionError(null);
          setAccountError(null);
        }}
        userEmail={user?.email ?? ""}
        onSignOut={handleSignOut}
      />
      {serverOnline === false && (
        <div className="connection-banner" role="status">
          <span className="connection-dot" /> Unable to connect to the assistant server.
          <span>Check the backend and <code>VITE_API_BASE_URL</code>.</span>
        </div>
      )}
    </div>
  );
}
