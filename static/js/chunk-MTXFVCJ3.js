// static/src/api.ts
function handleFetchError(err) {
  if (err instanceof TypeError) {
    throw new Error("Cannot connect to server. Please make sure the backend is running.");
  }
  throw err;
}
async function fetchConfig() {
  try {
    const res = await fetch("/api/v1/config");
    if (!res.ok) throw new Error("Could not load app configuration");
    return res.json();
  } catch (err) {
    handleFetchError(err);
  }
}
async function sendAgentMessage(request) {
  try {
    const res = await fetch("/api/v1/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed");
    return data;
  } catch (err) {
    handleFetchError(err);
  }
}

export {
  fetchConfig,
  sendAgentMessage
};
