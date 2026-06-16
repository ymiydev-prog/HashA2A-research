import { sendAgentMessage } from './api.js';
import {
  elements,
  addBubble,
  addLoadingBubble,
  addPayButton,
  addSummaryCard,
  renderSteps,
  escapeHtml,
  showToast,
  setInputEnabled,
  clearInput,
  getInputValue,
  setWalletButton,
  type SummaryHandlers,
} from './ui.js';
import { connectWallet, getAccountId, isConnected, onStatusChange, signTransaction } from './wallet.js';
import type { AgentResponse } from './types.js';

let sessionId: string | undefined;
let sending = false;
let lastSummary: AgentResponse | null = null;

onStatusChange((status, accountId) => {
  setWalletButton(status, accountId);
});

elements.walletBtn.addEventListener('click', async () => {
  try {
    await connectWallet();
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Could not connect wallet', 'error');
  }
});

elements.sendBtn.addEventListener('click', sendMessage);
elements.chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendMessage();
});

async function sendMessage(): Promise<void> {
  if (sending) return;

  const msg = getInputValue();
  if (!msg) return;

  sending = true;
  setInputEnabled(false);
  clearInput();
  addBubble('user', escapeHtml(msg));
  const loading = addLoadingBubble();

  try {
    const response = await sendAgentMessage({
      message: msg,
      sessionId,
      payerAccountId: getAccountId(),
    });

    sessionId = response.sessionId;
    loading.remove();

    if (response.action?.type === 'pay') {
      addBubble('assistant', renderSteps(response.agentSteps) + escapeHtml(response.reply));
      addPayButton(response.action, handlePayment);
    } else if (response.action?.type === 'summary') {
      lastSummary = response;
      addBubble('assistant', renderSteps(response.agentSteps) + '✅ Payment verified! Here is the summary:', true);
      addSummaryCard(response, {
        onCopy: copyFull,
        onDoc: downloadDoc,
        onPdf: downloadPdf,
      });
    } else {
      addBubble('assistant', (response.agentSteps?.length ? renderSteps(response.agentSteps) : '') + escapeHtml(response.reply));
    }
  } catch (err) {
    loading.remove();
    const message = err instanceof Error ? err.message : 'Unknown error';
    addBubble('assistant', `❌ Error: ${escapeHtml(message)}`);
    showToast(message, 'error');
  } finally {
    sending = false;
    setInputEnabled(true);
  }
}

async function handlePayment(txBytes: string): Promise<void> {
  const signed = await signTransaction(txBytes);

  const response = await sendAgentMessage({
    sessionId,
    signedTxBytes: signed,
    message: '',
    payerAccountId: getAccountId(),
  });

  sessionId = response.sessionId;

  if (response.action?.type === 'summary') {
    lastSummary = response;
    addBubble('assistant', renderSteps(response.agentSteps) + '✅ Payment verified! Here is the summary:', true);
    addSummaryCard(response, {
      onCopy: copyFull,
      onDoc: downloadDoc,
      onPdf: downloadPdf,
    });
  } else {
    throw new Error(response.reply || 'Payment could not be verified');
  }
}

function buildSummaryDocument(): string {
  if (!lastSummary?.summary) return '';
  const s = lastSummary.summary;

  return [
    'TL;DR: ' + s.tl_dr,
    '',
    'Summary:',
    s.summary,
    '',
    'Key Points:',
    ...s.key_points.map((p) => '• ' + p),
    '',
    `Sentiment: ${s.sentiment} | ${s.reading_time_minutes} min read`,
  ].join('\n');
}

function buildSummaryHtml(): string {
  if (!lastSummary?.summary) return '';
  const r = lastSummary;
  const s = r.summary;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Research Agent – ${escapeHtml(r.title || 'Summary')}</title>
  <style>
    body{font-family:system-ui,sans-serif;max-width:800px;margin:40px auto;padding:0 20px;line-height:1.6;color:#1e293b}
    h1{color:#1e40af} h2{color:#334155;border-bottom:2px solid #e2e8f0;padding-bottom:6px;margin-top:32px}
    .meta{color:#64748b;font-size:0.85rem}
    .content{background:#f1f5f9;padding:16px;border-radius:8px;white-space:pre-wrap;max-height:400px;overflow-y:auto;font-size:0.9rem}
    .tldr{background:#d1fae5;padding:16px;border-radius:8px;font-weight:600}
    .tldr p{font-weight:400;margin-top:4px}
    .key{background:#fef9c3;padding:16px;border-radius:8px}
    hr{border:none;border-top:1px solid #e2e8f0;margin:24px 0}
  </style>
</head>
<body>
  <h1>${escapeHtml(r.title || 'Summary')}</h1>
  <p class="meta">${escapeHtml(r.contentType || '')} | ${(r.wordCount || 0).toLocaleString()} words | ${s.reading_time_minutes} min read</p>
  <p class="meta">TX: ${escapeHtml(r.txId || 'N/A')}</p><hr>
  <h2>Content</h2><div class="content">${escapeHtml(r.content || '')}</div><hr>
  <h2>TL;DR</h2><div class="tldr"><p>${escapeHtml(s.tl_dr)}</p></div>
  <h2>Summary</h2><p>${escapeHtml(s.summary)}</p>
  <h2>Key Points</h2><ul class="key">${s.key_points.map((p) => '<li>' + escapeHtml(p) + '</li>').join('')}</ul>
  <hr><p class="meta">Sentiment: ${escapeHtml(s.sentiment)} · Generated by Research Agent</p>
</body>
</html>`;
}

function copyFull(): void {
  const text = buildSummaryDocument();
  if (!text) return;
  navigator.clipboard.writeText(text).then(
    () => showToast('Copied!', 'success'),
    () => showToast('Copy failed', 'error'),
  );
}

function downloadDoc(): void {
  if (!lastSummary) return;
  const blob = new Blob([buildSummaryHtml()], { type: 'application/msword' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (lastSummary.title || 'summary').replace(/[^a-zA-Z0-9]/g, '_') + '.doc';
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('DOC downloaded', 'success');
}

function downloadPdf(): void {
  if (!lastSummary) return;
  const jsPDF = (window as unknown as { jspdf?: { jsPDF: unknown } }).jspdf?.jsPDF;
  if (!jsPDF || typeof jsPDF !== 'function') {
    fallbackPrint();
    return;
  }

  try {
    const doc = new (jsPDF as unknown as new (...args: unknown[]) => {
      html: (options: unknown) => Promise<void>;
      save: (name: string) => void;
    })('p', 'pt', 'a4');

    doc
      .html(buildSummaryHtml(), { margin: [40, 40, 40, 40], width: 515, windowWidth: 800 })
      .then(() => {
        doc.save((lastSummary?.title || 'summary').replace(/[^a-zA-Z0-9]/g, '_') + '.pdf');
        showToast('PDF downloaded', 'success');
      })
      .catch(() => fallbackPrint());
  } catch {
    fallbackPrint();
  }
}

function fallbackPrint(): void {
  const w = window.open('', '_blank');
  if (!w) {
    showToast('Allow popups to print', 'error');
    return;
  }
  w.document.write(buildSummaryHtml());
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 500);
}

addBubble('system', '👋 Welcome! Paste a URL or ask me anything. For example: <span class="text-blue-300">"transcribe and summarize this YouTube video"</span>');

if (!isConnected()) {
  showToast('Connect your HashPack wallet to start', 'info');
}
