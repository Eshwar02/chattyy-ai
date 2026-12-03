"use client";

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type Message = { id: string; role: "user" | "assistant"; content: string; time: string; feedback?: 1 | -1 | null };
type Conversation = { id: string; title: string; updatedAt: string; messages: Message[] };

const STORAGE_KEY = "orbit-chat-conversations-v1";
const prompts = [
  { icon: "✳", title: "Plan a project", text: "Help me break a big project into manageable steps" },
  { icon: "⌘", title: "Write something", text: "Help me write a thoughtful email to my team" },
  { icon: "◌", title: "Learn a topic", text: "Explain a complex idea in a simple way" },
  { icon: "↗", title: "Explore an idea", text: "I have an idea I want to think through with you" },
];

function makeId() { return crypto.randomUUID(); }
function isUuid(value: unknown): value is string { return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function timeLabel(date = new Date()) { return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }

export default function Home() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [chatError, setChatError] = useState("");
  const [ready, setReady] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) setConversations(parsed.map((item) => ({
          ...item,
          id: isUuid(item?.id) ? item.id : makeId(),
          messages: Array.isArray(item?.messages) ? item.messages.map((message: Message) => ({ ...message, id: isUuid(message?.id) ? message.id : makeId() })) : [],
        })) as Conversation[]);
      }
    } catch { localStorage.removeItem(STORAGE_KEY); }
    setReady(true);
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      fetch("/api/conversations").then((response) => response.ok ? response.json() : null).then((data) => {
        if (!data?.conversations) return;
        const cloud: Conversation[] = data.conversations.map((conversation: { id: string; title: string; updated_at: string; messages: { id: string; role: "user" | "assistant"; content: string; created_at: string }[] }) => ({
          id: conversation.id, title: conversation.title, updatedAt: conversation.updated_at,
          messages: conversation.messages.map((message: { id: string; role: "user" | "assistant"; content: string; created_at: string; feedback?: 1 | -1 | null }) => ({ id: message.id, role: message.role, content: message.content, time: new Date(message.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), feedback: message.feedback })),
        }));
        setConversations((local) => cloud.length ? cloud : local);
      }).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
  }, [conversations, ready]);

  const active = conversations.find((conversation) => conversation.id === activeId);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [active?.messages.length, isThinking]);

  useEffect(() => {
    const onShortcut = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); newChat(); }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  });

  function newChat() {
    setActiveId(null);
    setDraft("");
    setMenuOpen(false);
    inputRef.current?.focus();
  }

  async function removeConversation(conversation: Conversation) {
    if (!window.confirm(`Delete “${conversation.title}”?`)) return;
    setConversations((current) => current.filter((item) => item.id !== conversation.id));
    if (activeId === conversation.id) setActiveId(null);
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      await fetch(`/api/conversations/${conversation.id}`, { method: "DELETE" });
    }
  }

  async function renameConversation(conversation: Conversation) {
    const title = window.prompt("Rename conversation", conversation.title)?.trim();
    if (!title || title === conversation.title) return;
    setConversations((current) => current.map((item) => item.id === conversation.id ? { ...item, title } : item));
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      await fetch(`/api/conversations/${conversation.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title }) });
    }
  }

  async function rateMessage(message: Message, feedback: 1 | -1) {
    const next = message.feedback === feedback ? null : feedback;
    setConversations((current) => current.map((conversation) => ({ ...conversation, messages: conversation.messages.map((item) => item.id === message.id ? { ...item, feedback: next } : item) })));
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      await fetch(`/api/messages/${message.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ feedback: next }) });
    }
  }

  async function shareConversation() {
    if (!active) return;
    const snapshot = { title: active.title, messages: active.messages.map(({ role, content }) => ({ role, content })) };
    const url = `${location.origin}/share#${encodeURIComponent(JSON.stringify(snapshot))}`;
    try { await navigator.clipboard.writeText(url); window.alert("Read-only share link copied."); }
    catch { window.prompt("Copy this read-only share link", url); }
  }

  async function sendMessage(value = draft) {
    const content = value.trim();
    if (!content || isThinking) return;
    const now = new Date();
    const id = activeId ?? makeId();
    const userMessage: Message = { id: makeId(), role: "user", content, time: timeLabel(now) };
    const existing = conversations.find((conversation) => conversation.id === id);
    const nextConversation: Conversation = existing
      ? { ...existing, updatedAt: now.toISOString(), messages: [...existing.messages, userMessage] }
      : { id, title: content.length > 34 ? `${content.slice(0, 34)}…` : content, updatedAt: now.toISOString(), messages: [userMessage] };
    setConversations((current) => existing
      ? current.map((conversation) => conversation.id === id ? nextConversation : conversation)
      : [nextConversation, ...current]);
    setActiveId(id);
    setDraft("");
    setIsThinking(true);
    setChatError("");
    const answerId = makeId();
    const context = [...(existing?.messages ?? []), userMessage]
      .map(({ role, content: messageContent }) => ({ role, content: messageContent }));
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: context }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(result?.error || "Could not get a response. Please try again.");
      }
      if (!response.body) throw new Error("Streaming is unavailable in this browser. Please try again.");

      const answer: Message = { id: answerId, role: "assistant", content: "", time: timeLabel() };
      setConversations((current) => current.map((conversation) => conversation.id === id
        ? { ...conversation, messages: [...conversation.messages, answer] }
        : conversation));
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let answerText = "";
      while (true) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        const text = decoder.decode(chunk, { stream: true });
        answerText += text;
        setConversations((current) => current.map((conversation) => conversation.id === id
          ? { ...conversation, updatedAt: new Date().toISOString(), messages: conversation.messages.map((message) => message.id === answerId ? { ...message, content: message.content + text } : message) }
          : conversation));
      }
      const tail = decoder.decode();
      answerText += tail;
      if (tail) setConversations((current) => current.map((conversation) => conversation.id === id
        ? { ...conversation, messages: conversation.messages.map((message) => message.id === answerId ? { ...message, content: message.content + tail } : message) }
        : conversation));
      const finalMessages = [
        ...(existing?.messages ?? []).map(({ id: messageId, role, content: messageContent, feedback }) => ({ id: messageId, role, content: messageContent, ...(feedback ? { feedback } : {}) })),
        { id: userMessage.id, role: "user" as const, content },
        { id: answerId, role: "assistant" as const, content: answerText },
      ];
      if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
        const saved = await fetch("/api/conversations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, title: nextConversation.title, messages: finalMessages }) });
        if (!saved.ok) setChatError("Reply received, but cloud sync failed. Sign in again or check your connection.");
      }
    } catch (error) {
      setConversations((current) => current.map((conversation) => conversation.id === id
        ? { ...conversation, messages: conversation.messages.filter((message) => message.id !== answerId) }
        : conversation));
      setChatError(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally {
      setIsThinking(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); sendMessage(); }
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); }
  }

  return (
    <main className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""} ${navCollapsed ? "sidebar-collapsed" : ""}`}>
        <div className="sidebar-top">
          <a className="brand" href="#home" aria-label="ChatGPT home" onClick={(event) => { event.preventDefault(); newChat(); }}>ChatGPT</a>
          <button className="icon-button sidebar-search" aria-label="Search chats" title="Search chats"><SearchIcon /></button>
          <button className="icon-button sidebar-collapse" onClick={() => setNavCollapsed(!navCollapsed)} aria-label={navCollapsed ? "Expand navigation" : "Minimize navigation"} title={navCollapsed ? "Expand navigation" : "Minimize navigation"}><PanelIcon /></button>
          <button className="icon-button mobile-close" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><CloseIcon /></button>
        </div>

        <nav className="primary-nav" aria-label="Main navigation">
          <button className="nav-item selected" onClick={newChat}><ComposeIcon /><span>New chat</span></button>
          <button className="nav-item"><CalendarIcon /><span>Scheduled</span></button>
          <button className="nav-item"><LibraryIcon /><span>Library</span></button>
          <button className="nav-item"><PluginIcon /><span>Plugins</span></button>
          <button className="nav-item"><MoreIcon /><span>More</span></button>
        </nav>
        <div className="history-heading"><span className="nav-label">Pinned</span></div>
        <div className="conversation-list">
          {conversations.length ? conversations.map((conversation) => (
            <div key={conversation.id} className="conversation-entry">
              <button className={`conversation-item ${activeId === conversation.id ? "conversation-active" : ""}`} onClick={() => { setActiveId(conversation.id); setMenuOpen(false); }} onDoubleClick={() => renameConversation(conversation)} title="Double-click to rename">
                <span className="conversation-dot" /><span className="conversation-title">{conversation.title}</span>
              </button>
              <button className="delete-conversation" onClick={() => removeConversation(conversation)} aria-label={`Delete ${conversation.title}`} title="Delete conversation">×</button>
            </div>
          )) : <p className="sidebar-empty">Your conversations will appear here.</p>}
        </div>
        <div className="sidebar-bottom">
          <a className="profile-button" href="/login"><span className="avatar">↗</span><span className="profile-copy"><strong>Sign in</strong><small>Sync conversations</small></span></a>
        </div>
      </aside>

      {menuOpen && <button aria-label="Close navigation" className="sidebar-scrim" onClick={() => setMenuOpen(false)} />}

      <section className="main-panel">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button menu-toggle" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><MenuIcon /></button></div>
          {active && <button className="top-share" onClick={shareConversation}><ShareIcon /> <span>Share</span></button>}
          <a className="top-profile" href="/login" aria-label="Open profile" title="Profile"><UserIcon /></a>
        </header>

        {active?.messages.length ? <>
          <div className="messages-area">
            {active.messages.map((message) => <article key={message.id} className={`message message-${message.role}`}>
              <span className={`message-avatar ${message.role === "assistant" ? "assistant-avatar" : "user-avatar"}`}>{message.role === "assistant" ? <OrbitMark /> : "Y"}</span>
              <div className="message-body"><div className="message-meta"><strong>{message.role === "assistant" ? "Orbit" : "You"}</strong></div>{message.role === "assistant" ? <div className="chat-prose"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown></div> : <p>{message.content}</p>}{message.role === "assistant" && message.content && <div className="message-actions"><button aria-label="Copy response" title="Copy response" onClick={() => navigator.clipboard?.writeText(message.content)}><CopyIcon /></button><button aria-label="Good response" aria-pressed={message.feedback === 1} title="Good response" onClick={() => rateMessage(message, 1)}><ThumbIcon /></button><button aria-label="Poor response" aria-pressed={message.feedback === -1} title="Poor response" className="thumb-down" onClick={() => rateMessage(message, -1)}><ThumbIcon /></button></div>}</div>
            </article>)}
            {isThinking && <div className="thinking-row"><span className="message-avatar assistant-avatar"><OrbitMark /></span><div className="thinking-bubble"><span /><span /><span /></div><span className="thinking-label">Thinking through it</span></div>}
            {chatError && <div role="alert" className="chat-error">{chatError}</div>}
            <div ref={bottomRef} />
          </div>
        </> : <div className="welcome-area" id="home">
          <div className="welcome-content">
            <div className="welcome-mark"><OrbitMark /></div>
            <h1>Hey, Eshmass. Ready to dive in?</h1>
            {chatError && <div role="alert" className="chat-error">{chatError}</div>}
          </div>
        </div>}

        <div className="composer-wrap">
          <form className="composer" onSubmit={handleSubmit}>
            <label className="sr-only" htmlFor="message-input">Message Orbit</label>
            <button type="button" className="composer-plus" aria-label="Add attachment"><PlusIcon /></button>
            <textarea id="message-input" ref={inputRef} rows={1} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={handleKeyDown} placeholder="Ask anything, or share what you’re thinking…" />
            <div className="composer-bottom"><button type="button" className="think-control"><ThinkIcon /> Think</button><button type="button" className="mic-control" aria-label="Use microphone"><MicIcon /></button><button type="submit" className="send-button" disabled={!draft.trim() || isThinking} aria-label="Send message"><VoiceIcon /></button></div>
          </form>
          <p className="disclaimer">Orbit can make mistakes. Check important details.</p>
        </div>
      </section>
    </main>
  );
}

function OrbitMark() { return <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="16" cy="16" r="10.5" stroke="currentColor" strokeWidth="1.7"/><ellipse cx="16" cy="16" rx="14" ry="5.8" transform="rotate(-35 16 16)" stroke="currentColor" strokeWidth="1.7"/><circle cx="23.4" cy="7.7" r="2.3" fill="currentColor"/></svg>; }
function SearchIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="8.8" cy="8.8" r="5.8" stroke="currentColor" strokeWidth="1.5"/><path d="m13.2 13.2 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>; }
function PanelIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="2.5" y="3" width="15" height="14" rx="2" stroke="currentColor" strokeWidth="1.4"/><path d="M7.5 3.5v13" stroke="currentColor" strokeWidth="1.4"/></svg>; }
function CalendarIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="4.5" width="14" height="13" rx="2" stroke="currentColor" strokeWidth="1.5"/><path d="M6.5 2.8v3.4M13.5 2.8v3.4M3.5 8h13M7 12l1.8 1.8L13.5 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function LibraryIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="2.5" y="3" width="4" height="14" rx="1" stroke="currentColor" strokeWidth="1.4"/><rect x="8" y="3" width="4" height="14" rx="1" stroke="currentColor" strokeWidth="1.4"/><rect x="13.5" y="3" width="4" height="14" rx="1" stroke="currentColor" strokeWidth="1.4"/></svg>; }
function PluginIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.5"/><path d="M8 7.4c0-1.1.9-2 2-2s2 .9 2 2v.8h1.4c.7 0 1.2.5 1.2 1.2s-.5 1.2-1.2 1.2H12v1.5c0 .7-.5 1.2-1.2 1.2s-1.2-.5-1.2-1.2v-1.5H8.2c-.7 0-1.2-.5-1.2-1.2S7.5 8.2 8.2 8.2H8v-.8Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/></svg>; }
function UserIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 13.5v-2a8 8 0 0 1 16 0v2M3 14.5h3.5v4H5a2 2 0 0 1-2-2v-2Zm18 0h-3.5v4H19a2 2 0 0 0 2-2v-2Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M7 8.5a5 5 0 0 1 10 0M8 14h.01M16 14h.01" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>; }
function ThinkIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M7.5 3.5a3 3 0 0 0-3 3v.2a2.5 2.5 0 0 0-.4 4.6 3 3 0 0 0 3.4 4.7V3.5Zm5 0a3 3 0 0 1 3 3v.2a2.5 2.5 0 0 1 .4 4.6 3 3 0 0 1-3.4 4.7V3.5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/></svg>; }
function MicIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="7" y="2.5" width="6" height="10" rx="3" stroke="currentColor" strokeWidth="1.5"/><path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5m-3 0h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>; }
function VoiceIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 8v4m3-7v10m3-12v14m3-11v8m3-6v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>; }
function ComposeIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M11.5 4.5H5.75A1.75 1.75 0 0 0 4 6.25v8A1.75 1.75 0 0 0 5.75 16h8a1.75 1.75 0 0 0 1.75-1.75V9.5M12 4l4 4m-9 5 1.2-3.3L14.7 3a1.41 1.41 0 0 1 2 2l-7.3 6.5L6 13Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function ChatIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M16.5 9.5a6.5 6.5 0 0 1-6.5 6.5H4l1.3-2.4A6.5 6.5 0 1 1 16.5 9.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/><path d="M7 9.5h6M7 12h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>; }
function MenuIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3.5 5.5h13m-13 4.5h13m-13 4.5h13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>; }
function CloseIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>; }
function ArrowIcon() { return <svg viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M3.75 9h10.5m0 0L9 3.75M14.25 9 9 14.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function MoreIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="4" cy="10" r="1" fill="currentColor"/><circle cx="10" cy="10" r="1" fill="currentColor"/><circle cx="16" cy="10" r="1" fill="currentColor"/></svg>; }
function ShareIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 12.5V3m0 0L6.5 6.5M10 3l3.5 3.5M4 11.5v3A1.5 1.5 0 0 0 5.5 16h9a1.5 1.5 0 0 0 1.5-1.5v-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function ChevronIcon() { return <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4.5 6.5 3.5 3 3.5-3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function PlusIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 4v12m6-6H4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>; }
function ArrowUpIcon() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 16V4m0 0L5.5 8.5M10 4l4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function CopyIcon() { return <svg viewBox="0 0 18 18" fill="none" aria-hidden="true"><rect x="6" y="5" width="8" height="10" rx="1.5" stroke="currentColor" strokeWidth="1.3"/><path d="M11.5 3.5H4.75A1.25 1.25 0 0 0 3.5 4.75v8.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>; }
function ThumbIcon() { return <svg viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M7 8V4.5c0-.8.7-1.5 1.5-1.5.6 0 1.1.5 1.1 1.1V7h3.1a1.3 1.3 0 0 1 1.3 1.5l-.7 5a1.7 1.7 0 0 1-1.7 1.5H7m0-7H4.5v7H7m0-7v7" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round"/></svg>; }
