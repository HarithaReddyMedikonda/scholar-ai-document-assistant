import { useEffect, useRef, useState, type FormEvent } from "react";
import type { QuestionResponse, UploadedDocument } from "../api/client";
import Icon from "./Icon";
import SourceList from "./SourceList";

export interface ConversationMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  result?: QuestionResponse;
}

interface Props {
  document: UploadedDocument | undefined;
  messages: ConversationMessage[];
  conversationLoading: boolean;
  conversationAvailable: boolean;
  sending: boolean;
  error: string | null;
  onAsk: (question: string) => void;
  onDismissError: () => void;
  userEmail: string;
  onSignOut: () => void;
}

const suggestions = [
  "What is the central research question?",
  "Summarize the methodology",
  "What are the key findings?",
];

export default function ChatPanel({
  document,
  messages,
  conversationLoading,
  conversationAvailable,
  sending,
  error,
  onAsk,
  onDismissError,
  userEmail,
  onSignOut,
}: Props) {
  const [question, setQuestion] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (messages.length || sending) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages, sending]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = question.trim();
    if (!value || sending || conversationLoading || !conversationAvailable || !document) return;
    setQuestion("");
    onAsk(value);
    if (inputRef.current) inputRef.current.style.height = "auto";
  }

  return (
    <main className="chat-main">
      <header className="topbar">
        <div className="breadcrumbs">
          <span>Workspace</span><Icon name="chevron" size={15} />
          <strong>{document?.filename ?? "New conversation"}</strong>
        </div>
        <div className="workspace-account">
          <div className="topbar-status"><span className="status-dot" /> Private workspace</div>
          <span className="workspace-account-email" title={userEmail}>{userEmail}</span>
          <button className="workspace-signout" type="button" onClick={onSignOut}>Sign out</button>
        </div>
      </header>

      <div className={`conversation${messages.length ? " has-messages" : ""}`}>
        {!document ? (
          <section className="welcome">
            <span className="welcome-eyebrow"><Icon name="spark" size={15} /> YOUR RESEARCH, UNDERSTOOD</span>
            <h1>A thoughtful reading<br />partner for your papers.</h1>
            <p>Bring your research into focus. Upload an academic paper and ask questions grounded in its pages.</p>
            <div className="welcome-note">
              <span className="note-icon"><Icon name="book" size={18} /></span>
              <span><strong>Start with a paper</strong><br />Drop a PDF into your workspace to begin.</span>
              <span className="note-arrow"><Icon name="arrow" size={17} /></span>
            </div>
            <div className="welcome-foot"><span className="welcome-line" /> A CLEARER WAY TO READ <span className="welcome-line" /></div>
          </section>
        ) : conversationLoading ? (
          <div className="conversation-loading" role="status">Restoring your conversation…</div>
        ) : messages.length === 0 ? (
          <section className="document-welcome">
            <div className="paper-avatar"><Icon name="file" size={23} /></div>
            <span className="welcome-eyebrow">PAPER READY TO EXPLORE</span>
            <h1>Let’s get into it.</h1>
            <p className="paper-ready-name">{document.filename}</p>
            <p className="paper-summary">{document.page_count} pages indexed and ready for your questions. Every answer is grounded in the text, with page references to guide you back.</p>
            <div className="suggestion-heading">A FEW PLACES TO START</div>
            <div className="suggestions">
              {suggestions.map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => onAsk(suggestion)} disabled={sending || conversationLoading || !conversationAvailable}>
                  <span>{suggestion}</span><Icon name="arrow" size={16} />
                </button>
              ))}
            </div>
          </section>
        ) : (
          <div className="message-list" aria-live="polite">
            {messages.map((message) => (
              <article key={message.id} className={`message message-${message.role}`}>
                {message.role === "assistant" && (
                  <div className="assistant-mark"><Icon name="spark" size={15} /></div>
                )}
                <div className="message-content">
                  <div className="message-label">{message.role === "user" ? "YOU" : "SCHOLAR"}</div>
                  <p className="message-text">{message.text}</p>
                  {message.result?.insufficient_evidence && (
                    <div className="evidence-notice">
                      <Icon name="alert" size={17} />
                      <span><strong>Not enough evidence in this paper</strong><br />Try asking about a specific topic discussed in the document.</span>
                    </div>
                  )}
                  {message.result && <SourceList sources={message.result.sources} />}
                </div>
              </article>
            ))}
            {sending && (
              <div className="typing-state" role="status">
                <span className="assistant-mark"><Icon name="spark" size={15} /></span>
                <span className="typing-copy">Reading your paper<span className="typing-dots"><i /><i /><i /></span></span>
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      <div className="composer-wrap">
        {error && (
          <div className="chat-error" role="alert">
            <Icon name="alert" size={16} /><span>{error}</span>
            <button type="button" aria-label="Dismiss error" onClick={onDismissError}><Icon name="close" size={15} /></button>
          </div>
        )}
        <form className={`composer${!document || !conversationAvailable ? " composer-disabled" : ""}`} onSubmit={submit}>
          <textarea
            ref={inputRef}
            value={question}
            onChange={(event) => {
              setQuestion(event.target.value);
              event.target.style.height = "auto";
              event.target.style.height = `${Math.min(event.target.scrollHeight, 144)}px`;
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={!document ? "Upload a paper to begin asking questions" : conversationAvailable ? "Ask a question about your paper…" : "Create a chat to ask questions"}
            aria-label="Ask a question about your paper"
            maxLength={4000}
            rows={1}
            disabled={!document || !conversationAvailable || sending || conversationLoading}
          />
          <button
            type="submit"
            className="send-button"
            aria-label="Send question"
            disabled={!document || !conversationAvailable || !question.trim() || sending || conversationLoading}
          >
            <Icon name="send" size={17} />
          </button>
        </form>
        <p className="composer-caption">Answers are generated from your paper. Always verify important details in the original source.</p>
      </div>
    </main>
  );
}
