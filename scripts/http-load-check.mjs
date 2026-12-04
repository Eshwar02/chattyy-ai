const target = new URL(process.env.LOAD_TARGET || "http://127.0.0.1:3000");
const remoteAllowed = process.env.ALLOW_REMOTE_LOAD === "true";
if (!remoteAllowed && !["localhost", "127.0.0.1", "::1"].includes(target.hostname)) {
  throw new Error("Load check is local-only by default. Set ALLOW_REMOTE_LOAD=true only for a target you control.");
}

async function run({ requests, concurrency }) {
  const latencies = new Array(requests);
  const statuses = {};
  let next = 0;
  const started = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (true) {
      const index = next++;
      if (index >= requests) return;
      const requestStarted = performance.now();
      try {
        const response = await fetch(new URL("/login", target));
        await response.arrayBuffer();
        statuses[response.status] = (statuses[response.status] ?? 0) + 1;
      } catch {
        statuses.error = (statuses.error ?? 0) + 1;
      }
      latencies[index] = performance.now() - requestStarted;
    }
  }));
  const elapsedMs = performance.now() - started;
  latencies.sort((a, b) => a - b);
  const result = {
    requests,
    concurrency,
    elapsedMs: Math.round(elapsedMs),
    requestsPerSecond: Math.round(requests / (elapsedMs / 1000) * 10) / 10,
    statuses,
    p50Ms: Math.round(latencies[Math.floor(requests * 0.5)] * 10) / 10,
    p95Ms: Math.round(latencies[Math.floor(requests * 0.95)] * 10) / 10,
    maxMs: Math.round(latencies[requests - 1] * 10) / 10,
  };
  console.log(JSON.stringify(result));
  if (statuses[200] !== requests) process.exitCode = 1;
}

const smoke = await fetch(new URL("/login", target));
if (!smoke.ok) throw new Error(`/login returned HTTP ${smoke.status}`);
await smoke.arrayBuffer();
await run({ requests: 400, concurrency: 40 });
await run({ requests: 1000, concurrency: 200 });
