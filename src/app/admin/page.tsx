"use client";

import { useEffect, useState } from "react";

type Metrics = { days: number; total: number; successRate: number; averageDurationMs: number; models: string[]; daily: [string, number][] };

export default function AdminPage() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [message, setMessage] = useState("Loading analytics…");
  useEffect(() => { fetch("/api/analytics").then(async (response) => {
    const body = await response.json();
    if (!response.ok) throw new Error(body.error ?? "Could not load analytics.");
    setMetrics(body); setMessage("");
  }).catch((error) => setMessage(error instanceof Error ? error.message : "Could not load analytics.")); }, []);
  return <main className="analytics-page"><header><a href="/">← Back to chat</a><h1>Usage analytics</h1><p>Last 30 days · Admin access</p></header>{message && <p role="status" className="analytics-message">{message}</p>}{metrics && <><section className="analytics-cards"><article><span>AI requests</span><strong>{metrics.total}</strong></article><article><span>Successful</span><strong>{metrics.successRate}%</strong></article><article><span>Average response time</span><strong>{(metrics.averageDurationMs / 1000).toFixed(1)}s</strong></article></section><section className="analytics-section"><h2>Daily requests</h2>{metrics.daily.length ? <table><thead><tr><th>Date</th><th>Requests</th></tr></thead><tbody>{metrics.daily.map(([day, count]) => <tr key={day}><td>{day}</td><td>{count}</td></tr>)}</tbody></table> : <p>No recorded requests yet.</p>}<p>Models: {metrics.models.join(", ") || "None"}</p></section></>}</main>;
}
