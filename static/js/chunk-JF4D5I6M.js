// static/src/api.ts
async function fetchConfig() {
  const res = await fetch("/api/v1/config");
  if (!res.ok) throw new Error("Could not load app configuration");
  return res.json();
}
async function sendAgentMessage(request) {
  const res = await fetch("/api/v1/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

export {
  fetchConfig,
  sendAgentMessage
};
