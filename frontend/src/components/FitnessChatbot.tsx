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
import { ArrowRightIcon, CloseIcon, RefreshIcon, SparklesIcon } from './Icons';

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
  const { reloadFitnessData, pushToast, chatbotOpen, setChatbotOpen } = useApp();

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
      setChatbotOpen(false);
      setIsMinimized(false);
    }
  }, [setChatbotOpen, user?.id]);

  // Ensure restoring from minimized state whenever opened externally.
  useEffect(() => {
    if (chatbotOpen) {
      setIsMinimized(false);
    }
  }, [chatbotOpen]);

  // Keep latest message scrolled into view.
  useEffect(() => {
    if (chatbotOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, chatbotOpen, isMinimized]);

  useEffect(() => {
    if (chatbotOpen && !isMinimized) {
      inputRef.current?.focus();
    }
  }, [chatbotOpen, isMinimized]);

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
      {!chatbotOpen && (
        <button
          type="button"
          className="chatbot-fab"
          onClick={() => {
            setChatbotOpen(true);
            setIsMinimized(false);
          }}
          aria-label="Open FitPlanner AI Assistant"
        >
          <span className="chatbot-fab-icon" aria-hidden="true">
            <SparklesIcon size={18} />
          </span>
          <span className="chatbot-fab-label">AI Assistant</span>
        </button>
      )}

      {chatbotOpen && isMinimized && (
        <div className="chatbot-minimized" role="region" aria-label="FitPlanner AI Assistant minimized">
          <button
            type="button"
            className="chatbot-min-expand"
            onClick={() => setIsMinimized(false)}
          >
            <span className="chatbot-header-badge" aria-hidden="true">
              <SparklesIcon size={14} />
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
                setChatbotOpen(false);
                setIsMinimized(false);
              }}
              aria-label="Close chat window"
              title="Close"
            >
              <CloseIcon size={14} />
            </button>
          </div>
        </div>
      )}

      {chatbotOpen && !isMinimized && (
        <section
          className="chatbot-window"
          role="dialog"
          aria-label="FitPlanner AI Assistant"
        >
          <header className="chatbot-header">
            <div className="chatbot-header-info">
              <span className="chatbot-header-badge" aria-hidden="true">
                <SparklesIcon size={16} />
              </span>
              <div className="chatbot-header-text">
                <h2 className="chatbot-header-title">FitPlanner AI Assistant</h2>
                <p className="chatbot-header-sub">Studio coach &amp; schedule assistant</p>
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
                  <RefreshIcon size={14} />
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
                onClick={() => setChatbotOpen(false)}
                aria-label="Close chat window"
                title="Close"
              >
                <CloseIcon size={14} />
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
              aria-label="Send message"
            >
              <span>Send</span>
              <ArrowRightIcon size={14} />
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
