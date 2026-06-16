// static/src/ui.ts
var elements = {
  chatBox: document.getElementById("chat-box"),
  chatInput: document.getElementById("chat-input"),
  sendBtn: document.getElementById("send-btn"),
  walletBtn: document.getElementById("wallet-btn"),
  toastContainer: document.getElementById("toast-container")
};
function setInputEnabled(enabled) {
  elements.chatInput.disabled = !enabled;
  elements.sendBtn.disabled = !enabled;
}
function clearInput() {
  elements.chatInput.value = "";
}
function getInputValue() {
  return elements.chatInput.value.trim();
}
function setWalletButton(status, accountId) {
  const btn = elements.walletBtn;
  if (status === "connecting") {
    btn.textContent = "Connecting...";
    btn.disabled = true;
    btn.className = "text-sm bg-blue-600 hover:bg-blue-700 transition px-4 py-2 rounded-lg font-medium disabled:opacity-50";
  } else if (status === "connected" && accountId) {
    btn.textContent = `\u2713 ${accountId.slice(0, 8)}...`;
    btn.disabled = true;
    btn.className = "text-sm bg-green-700 hover:bg-green-800 transition px-4 py-2 rounded-lg font-medium disabled:opacity-50";
  } else {
    btn.textContent = "Connect Wallet";
    btn.disabled = false;
    btn.className = "text-sm bg-blue-600 hover:bg-blue-700 transition px-4 py-2 rounded-lg font-medium disabled:opacity-50";
  }
}
function showToast(message, type = "info") {
  const el = document.createElement("div");
  el.className = `px-4 py-3 rounded-lg shadow-lg text-sm max-w-sm border-l-4 ${type === "success" ? "bg-green-700 border-green-500" : type === "error" ? "bg-red-700 border-red-500" : "bg-slate-700 border-slate-500"} text-white`;
  el.textContent = message;
  elements.toastContainer.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.3s";
    setTimeout(() => el.remove(), 300);
  }, 4e3);
}
function escapeHtml(input) {
  return String(input).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}
function createBubble(role) {
  const div = document.createElement("div");
  div.className = role === "user" ? "flex justify-end" : "flex justify-start";
  return div;
}
function createBubbleContent(role) {
  const content = document.createElement("div");
  content.className = role === "user" ? "max-w-[85%] bg-blue-600 rounded-2xl rounded-br px-4 py-2.5 text-sm leading-relaxed" : role === "system" ? "max-w-[85%] bg-slate-700/50 rounded-xl px-4 py-2.5 text-sm leading-relaxed border border-slate-600" : "max-w-[85%] bg-slate-700 rounded-2xl rounded-bl px-4 py-2.5 text-sm leading-relaxed";
  return content;
}
function addBubble(role, html, animate = false) {
  const bubble = createBubble(role);
  if (animate) bubble.classList.add("animate-[fadeSlide_0.3s_ease]");
  const content = createBubbleContent(role);
  content.innerHTML = html;
  bubble.appendChild(content);
  elements.chatBox.appendChild(bubble);
  elements.chatBox.scrollTop = elements.chatBox.scrollHeight;
  return bubble;
}
function renderSteps(steps) {
  if (!steps?.length) return "";
  const items = steps.map((s) => {
    const icon = s.status === "done" ? "\u2705" : s.status === "error" ? "\u274C" : "\u{1F504}";
    const label = s.tool === "extract_url" ? "Extract URL" : s.tool === "request_payment" ? "Payment Request" : s.tool === "generate_summary" ? "Generate Summary" : s.tool === "verify_payment" ? "Verify Payment" : s.tool;
    const detail = s.detail ? `<span class="text-slate-500"> \u2014 ${escapeHtml(s.detail.slice(0, 100))}</span>` : "";
    return `<div class="text-xs text-slate-400">${icon} ${escapeHtml(label)}${detail}</div>`;
  });
  return `<div class="space-y-1 mb-2">${items.join("")}</div>`;
}
function addLoadingBubble() {
  return addBubble(
    "assistant",
    '<div class="flex items-center gap-2"><div class="animate-spin h-4 w-4 border-2 border-blue-400 border-t-transparent rounded-full"></div><span class="text-slate-400">Thinking...</span></div>'
  );
}
function addPayButton(action, onPay) {
  const wrapper = document.createElement("div");
  wrapper.className = "flex justify-start";
  const inner = document.createElement("div");
  inner.className = "bg-slate-700 rounded-2xl rounded-bl px-4 py-3 text-sm";
  const text = document.createElement("p");
  text.className = "text-slate-300 mb-3";
  text.innerHTML = `\u{1F4B3} Pay <strong>${action.amountHbar} HBAR</strong> to generate the AI summary`;
  const btn = document.createElement("button");
  btn.className = "w-full bg-purple-600 hover:bg-purple-700 transition text-white py-2.5 rounded-lg font-medium text-sm";
  btn.textContent = `Pay ${action.amountHbar} HBAR with HashPack`;
  let paying = false;
  btn.addEventListener("click", async () => {
    if (paying) return;
    paying = true;
    btn.disabled = true;
    btn.textContent = "Signing...";
    try {
      await onPay(action.txBytes);
    } catch (err) {
      paying = false;
      btn.disabled = false;
      btn.textContent = "Try Again";
      showToast(err instanceof Error ? err.message : "Payment failed", "error");
    }
  });
  inner.appendChild(text);
  inner.appendChild(btn);
  wrapper.appendChild(inner);
  elements.chatBox.appendChild(wrapper);
  wrapper.scrollIntoView({ behavior: "smooth", block: "nearest" });
  return wrapper;
}
function buildSummaryHtml(response) {
  const s = response.summary;
  const words = response.wordCount || 0;
  return `
    <div class="border border-slate-600 rounded-xl overflow-hidden">
      <div class="bg-slate-700/50 px-4 py-2 flex items-center justify-between border-b border-slate-600">
        <span class="text-xs font-medium text-slate-300 uppercase">${escapeHtml(response.contentType || "")} summary</span>
        <span class="text-xs text-slate-400">${words.toLocaleString()} words</span>
      </div>
      <div class="p-4 space-y-3 text-sm">
        <div class="bg-green-900/30 border border-green-700/50 rounded-lg p-3">
          <p class="text-xs font-semibold text-green-300 mb-1">TL;DR</p>
          <p class="text-slate-200">${escapeHtml(s.tl_dr)}</p>
        </div>
        <div>
          <h4 class="text-xs font-semibold text-slate-400 mb-1 uppercase">Summary</h4>
          <p class="text-slate-300 leading-relaxed">${escapeHtml(s.summary)}</p>
        </div>
        <div>
          <h4 class="text-xs font-semibold text-slate-400 mb-1 uppercase">Key Points</h4>
          <ul class="list-disc pl-4 space-y-1">
            ${s.key_points.map((p) => `<li class="text-slate-300">${escapeHtml(p)}</li>`).join("")}
          </ul>
        </div>
        <div class="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-700">
          <span>Sentiment: ${escapeHtml(s.sentiment)}</span>
          <span>~${s.reading_time_minutes || "?"} min read</span>
          <span class="text-slate-600">${escapeHtml(response.txId?.slice(0, 16) || "")}...</span>
        </div>
      </div>
      <div class="flex border-t border-slate-600" id="summary-actions">
        <button data-action="copy" class="flex-1 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-700/50 transition border-r border-slate-600">\u{1F4CB} Copy</button>
        <button data-action="doc" class="flex-1 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-700/50 transition border-r border-slate-600">\u{1F4C4} DOC</button>
        <button data-action="pdf" class="flex-1 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-700/50 transition">\u{1F4D5} PDF</button>
      </div>
    </div>
  `;
}
function addSummaryCard(response, handlers) {
  const wrapper = document.createElement("div");
  wrapper.className = "flex justify-start animate-[fadeSlide_0.3s_ease]";
  const content = createBubbleContent("assistant");
  content.innerHTML = buildSummaryHtml(response);
  wrapper.appendChild(content);
  elements.chatBox.appendChild(wrapper);
  const actions = content.querySelector("#summary-actions");
  actions?.addEventListener("click", (e) => {
    const target = e.target;
    const action = target.getAttribute("data-action");
    if (action === "copy") handlers.onCopy();
    if (action === "doc") handlers.onDoc();
    if (action === "pdf") handlers.onPdf();
  });
  elements.chatBox.scrollTop = elements.chatBox.scrollHeight;
  return wrapper;
}

export {
  elements,
  setInputEnabled,
  clearInput,
  getInputValue,
  setWalletButton,
  showToast,
  escapeHtml,
  addBubble,
  renderSteps,
  addLoadingBubble,
  addPayButton,
  addSummaryCard
};
