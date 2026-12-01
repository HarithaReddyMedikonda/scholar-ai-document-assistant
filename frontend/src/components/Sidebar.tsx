import type { Conversation, UploadedDocument } from "../api/client";
import BrandLink from "./BrandLink";
import Icon from "./Icon";
import ThemeToggle from "./ThemeToggle";
import UploadDropzone from "./UploadDropzone";

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUploadDate(value: string): string {
  if (!value) return "Upload date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Upload date unavailable"
    : `Added ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date)}`;
}

interface Props {
  documents: UploadedDocument[];
  activeId: string | null;
  activeConversationId: string | null;
  conversations: Conversation[];
  uploading: boolean;
  progress: number;
  uploadError: string | null;
  busyDocumentId: string | null;
  busyAction: "new-chat" | "rename" | "delete" | null;
  actionNotice: string | null;
  conversationLoading: boolean;
  onWorkspaceHome: () => void;
  onUpload: (file: File) => void;
  onSelect: (id: string) => void;
  onCreateChat: (id: string) => void;
  onSelectConversation: (conversation: Conversation) => void;
  onRename: (document: UploadedDocument) => void;
  onDelete: (document: UploadedDocument) => void;
}

export default function Sidebar(props: Props) {
  const active = props.documents.find((document) => document.document_id === props.activeId);
  return (
    <aside className="sidebar">
      <div className="sidebar-brand-row">
        <BrandLink
          className="brand"
          isWorkspaceActive={active !== undefined}
          onWorkspaceHome={props.onWorkspaceHome}
        >
          <span className="brand-mark"><Icon name="spark" size={21} /></span>
          <span>scholar<span className="brand-period">.</span></span>
        </BrandLink>
        <ThemeToggle className="theme-toggle-sidebar" />
      </div>

      <div className="workspace-label">YOUR WORKSPACE</div>
      <UploadDropzone
        uploading={props.uploading}
        progress={props.progress}
        error={props.uploadError}
        onFile={props.onUpload}
      />

      <div className="section-heading">
        <span>YOUR PAPERS</span>
        <span className="paper-count">{props.documents.length}</span>
      </div>

      {props.documents.length ? (
        <nav className="document-list" aria-label="Your papers">
          {props.documents.map((document) => (
            <div className="document-row" key={document.document_id}>
              <button
                className={`document-item${document.document_id === props.activeId ? " active" : ""}`}
                type="button"
                aria-current={document.document_id === props.activeId ? "page" : undefined}
                onClick={() => props.onSelect(document.document_id)}
              >
                <span className="document-icon"><Icon name="file" size={17} /></span>
                <span className="document-details">
                  <strong title={document.display_name || document.filename}>
                    {document.display_name || document.filename}
                  </strong>
                  <span>{document.page_count} pages <i>·</i> {formatFileSize(document.file_size)}</span>
                  <span>{formatUploadDate(document.created_at)}</span>
                  {document.status !== "ready" && <span>{document.status === "failed" ? "Processing failed" : "Processing…"}</span>}
                </span>
              </button>
              <div className="document-actions">
                <button type="button" disabled={props.busyDocumentId === document.document_id}
                  onClick={() => props.onCreateChat(document.document_id)}>
                  {props.busyDocumentId === document.document_id && props.busyAction === "new-chat" ? "Creating…" : "New chat"}
                </button>
                <button type="button" disabled={props.busyDocumentId === document.document_id}
                  onClick={() => props.onRename(document)} aria-label={`Rename ${document.filename}`}>
                  {props.busyDocumentId === document.document_id && props.busyAction === "rename" ? "Saving…" : "Rename"}
                </button>
                <button type="button" disabled={props.busyDocumentId === document.document_id}
                  onClick={() => props.onDelete(document)} aria-label={`Delete ${document.filename}`}>
                  {props.busyDocumentId === document.document_id && props.busyAction === "delete" ? "Deleting…" : "Delete"}
                </button>
              </div>
            </div>
          ))}
        </nav>
      ) : (
        <div className="sidebar-empty">
          <div className="sidebar-empty-icon"><Icon name="book" size={19} /></div>
          <p>Your library is ready</p>
          <span>Upload a paper to start building your research workspace.</span>
        </div>
      )}

      {props.actionNotice && <p className="action-notice" role="status">{props.actionNotice}</p>}
      {active && (
        <section className="history-section" aria-label="Conversation history">
          <div className="section-heading history-heading">
            <span>CHATS</span>
            <button type="button" onClick={() => props.onCreateChat(active.document_id)}
              disabled={props.busyDocumentId === active.document_id}>+ New</button>
          </div>
          {props.conversationLoading ? (
            <p className="history-empty" role="status">Loading chats…</p>
          ) : props.conversations.length ? (
            <nav className="conversation-list" aria-label={`Chats for ${active.filename}`}>
              {props.conversations.map((conversation) => (
                <button
                  type="button"
                  key={conversation.id}
                  className={`conversation-item${conversation.id === props.activeConversationId ? " active" : ""}`}
                  aria-current={conversation.id === props.activeConversationId ? "page" : undefined}
                  onClick={() => props.onSelectConversation(conversation)}
                >
                  <span>{conversation.title}</span>
                </button>
              ))}
            </nav>
          ) : (
            <p className="history-empty">No chats yet. Start a new chat for this paper.</p>
          )}
        </section>
      )}

      <div className="sidebar-foot">
        <span className="privacy-mark"><Icon name="check" size={14} /></span>
        <span>Documents and chats are stored<br />securely in your account.</span>
      </div>
      {active && <span className="sr-only">Selected {active.filename}</span>}
    </aside>
  );
}
