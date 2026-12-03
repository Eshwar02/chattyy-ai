"use client";

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./share.module.css";

type SharedChat = { title: string; messages: { role: "user" | "assistant"; content: string }[] };

export default function SharedChatPage() {
  const [chat, setChat] = useState<SharedChat | null>(null);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    try {
      const raw = decodeURIComponent(location.hash.slice(1));
      const parsed = JSON.parse(raw) as SharedChat;
      if (!parsed || typeof parsed.title !== "string" || !Array.isArray(parsed.messages) ||
        !parsed.messages.every((message) => (message.role === "user" || message.role === "assistant") && typeof message.content === "string")) {
        throw new Error("Invalid shared chat");
      }
      setChat(parsed);
    } catch { setInvalid(true); }
  }, []);

  return <main className={styles.page}>
    <header className={styles.top}><strong>Orbit</strong><span>Shared conversation · Read only</span><a href="/login">Sign in</a></header>
    {chat ? <section className={styles.content}>
      <h1>{chat.title}</h1>
      {chat.messages.map((message, index) => <article className={styles.message} key={index}>
        <strong>{message.role === "assistant" ? "ChatGPT" : "You"}</strong>
        {message.role === "assistant" ? <div className="chat-prose"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown></div> : <p>{message.content}</p>}
      </article>)}
    </section> : <div className={styles.empty}>{invalid ? "This share link is invalid or incomplete." : "Loading shared conversation…"}</div>}
  </main>;
}
