// ---------------------------------------------------------------------------
// Floating FitPlanner AI Assistant Chatbot (rendered on every authenticated
// page via Layout.tsx). Maintains session chat history, supports minimize/close,
// typing indicators, and safe markdown-like formatting.
// ---------------------------------------------------------------------------

import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import { sendChatMessage } from '../api/client';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type { ChatMessage } from '../types';
import { uid } from '../utils/id';

const WELCOME_MESSAGE =
  "Hi! I'm your personal fitness assistant. I can help you plan workouts, understand exercises, track your progress and answer fitness questions. What would you like to achieve today?";

const STARTER_PROMPTS = [
  'How many workouts did I complete this week?',
  'Which muscles does a bench press target?',
  'I want to build muscle with only dumbbells',
  'Suggest an alternative to squats',
];

function createWelcomeMessage(): ChatMessage {
  return {
    id: uid('chat'),
    role: 'assistant',
    text: WELCOME_MESSAGE,
    createdAt: new Date().toISOString(),
  };
}

/** Render inline **bold** segments safely without raw HTML injection. */
function renderInlineText(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function FormattedMessage({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: Array<{ type: 'p'; text: string } | { type: 'ul'; items: string[] }> = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      const last = blocks[blocks.length - 1];
      if (last && last.type === 'ul') {
        last.items.push(bulletMatch[1]);
      } else {
        blocks.push({ type: 'ul', items: [bulletMatch[1]] });
      }
    } else {
      blocks.push({ type: 'p', text: trimmed });
    }
  }

  return (
    <div className="chatbot-msg-content">
      {blocks.map((block, idx) =>
        block.type === 'ul' ? (
          <ul key={idx} className="chatbot-msg-list">
            {block.items.map((item, i) => (
              <li key={i}>{renderInlineText(item)}</li>
            ))}
          </ul>
        ) : (
          <p key={idx}>{renderInlineText(block.text)}</p>
        ),
      )}
    </div>
  );
}

export function FitnessChatbot() {
  const { user } = useAuth();
  const { reloadFitnessData, pushToast } = useApp();

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [createWelcomeMessage()]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const prevUserIdRef = useRef<string | null>(user?.id ?? null);

  // Reset session conversation whenever the authenticated account changes.
  useEffect(() => {
    const currentId = user?.id ?? null;
    if (prevUserIdRef.current !== currentId) {
      prevUserIdRef.current = currentId;
      setMessages([createWelcomeMessage()]);
      setInput('');
      setError('');
      setIsOpen(false);
      setIsMinimized(false);
    }
  }, [user?.id]);

  // Keep latest message scrolled into view.
  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, isOpen, isMinimized]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      inputRef.current?.focus();
    }
  }, [isOpen, isMinimized]);

  async function submitMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: uid('chat'),
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    const historyForRequest = messages
      .filter((m, idx) => idx > 0 || m.role === 'user')
      .slice(-14)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setError('');
    setSending(true);

    try {
      const res = await sendChatMessage(trimmed, historyForRequest);
      const assistantMsg: ChatMessage = {
        id: uid('chat'),
        role: 'assistant',
        text: res.reply,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (res.planUpdated) {
        await reloadFitnessData();
        pushToast('success', 'Your FitPlanner schedule has been updated.');
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach FitPlanner AI Assistant right now.';
      setError(message);
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitMessage(input);
  }

  function handleClearSession() {
    setMessages([createWelcomeMessage()]);
    setError('');
  }

  if (!user) return null;

  return (
    <div className="chatbot-root">
      {!isOpen && (
        <button
          type="button"
          className="chatbot-fab"
          onClick={() => {
            setIsOpen(true);
            setIsMinimized(false);
          }}
          aria-label="Open FitPlanner AI Assistant"
        >
          <span className="chatbot-fab-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 3C6.48 3 2 6.92 2 11.75c0 2.34 1.05 4.46 2.77 6.03-.24 1.48-.89 2.76-1.56 3.57-.2.24-.01.61.3.57 1.88-.24 3.63-.95 4.89-1.69 1.11.34 2.33.52 3.6.52 5.52 0 10-3.92 10-8.75S17.52 3 12 3Z"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <circle cx="8.5" cy="11.75" r="1.15" fill="currentColor" />
              <circle cx="12" cy="11.75" r="1.15" fill="currentColor" />
              <circle cx="15.5" cy="11.75" r="1.15" fill="currentColor" />
            </svg>
          </span>
          <span className="chatbot-fab-label">AI Assistant</span>
        </button>
      )}

      {isOpen && isMinimized && (
        <div className="chatbot-minimized" role="region" aria-label="FitPlanner AI Assistant minimized">
          <button
            type="button"
            className="chatbot-min-expand"
            onClick={() => setIsMinimized(false)}
          >
            <span className="chatbot-header-badge" aria-hidden="true">
              AI
            </span>
            <span className="chatbot-header-title">FitPlanner AI Assistant</span>
          </button>
          <div className="chatbot-header-actions">
            <button
              type="button"
              className="chatbot-icon-btn"
              onClick={() => setIsMinimized(false)}
              aria-label="Restore chat window"
              title="Restore"
            >
              ▢
            </button>
            <button
              type="button"
              className="chatbot-icon-btn"
              onClick={() => {
                setIsOpen(false);
                setIsMinimized(false);
              }}
              aria-label="Close chat window"
              title="Close"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {isOpen && !isMinimized && (
        <section
          className="chatbot-window"
          role="dialog"
          aria-label="FitPlanner AI Assistant"
        >
          <header className="chatbot-header">
            <div className="chatbot-header-info">
              <span className="chatbot-header-badge" aria-hidden="true">
                AI
              </span>
              <div className="chatbot-header-text">
                <h2 className="chatbot-header-title">FitPlanner AI Assistant</h2>
                <p className="chatbot-header-sub">Personal workout &amp; progress coach</p>
              </div>
            </div>
            <div className="chatbot-header-actions">
              {messages.length > 1 && (
                <button
                  type="button"
                  className="chatbot-icon-btn"
                  onClick={handleClearSession}
                  aria-label="Clear chat history"
                  title="New chat"
                >
                  ↺
                </button>
              )}
              <button
                type="button"
                className="chatbot-icon-btn"
                onClick={() => setIsMinimized(true)}
                aria-label="Minimize chat window"
                title="Minimize"
              >
                —
              </button>
              <button
                type="button"
                className="chatbot-icon-btn"
                onClick={() => setIsOpen(false)}
                aria-label="Close chat window"
                title="Close"
              >
                ✕
              </button>
            </div>
          </header>

          <div className="chatbot-messages" role="log" aria-live="polite">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`chatbot-bubble-row chatbot-bubble-row-${msg.role}`}
              >
                <div className={`chatbot-bubble chatbot-bubble-${msg.role}`}>
                  <FormattedMessage text={msg.text} />
                </div>
              </div>
            ))}

            {messages.length === 1 && !sending && (
              <div className="chatbot-starters">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="chatbot-starter-btn"
                    onClick={() => void submitMessage(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className="chatbot-bubble-row chatbot-bubble-row-assistant">
                <div
                  className="chatbot-bubble chatbot-bubble-assistant chatbot-typing"
                  aria-label="FitPlanner AI Assistant is typing"
                >
                  <span className="chatbot-dot" />
                  <span className="chatbot-dot" />
                  <span className="chatbot-dot" />
                </div>
              </div>
            )}

            {error && (
              <div className="chatbot-error" role="alert">
                {error}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <form className="chatbot-form" onSubmit={handleFormSubmit}>
            <input
              ref={inputRef}
              type="text"
              className="chatbot-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about workouts, muscles, progress…"
              maxLength={2000}
              disabled={sending}
              aria-label="Chat message"
            />
            <button
              type="submit"
              className="chatbot-send-btn"
              disabled={sending || !input.trim()}
            >
              Send
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
