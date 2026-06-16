import type { AgentResponse, AgentStep, SummaryResult, AgentActionPay } from './types.js';

export const elements = {
  chatBox: document.getElementById('chat-box') as HTMLDivElement,
  chatInput: document.getElementById('chat-input') as HTMLInputElement,
  sendBtn: document.getElementById('send-btn') as HTMLButtonElement,
  walletBtn: document.getElementById('wallet-btn') as HTMLButtonElement,
  toastContainer: document.getElementById('toast-container') as HTMLDivElement,
};

export function setInputEnabled(enabled: boolean): void {
  elements.chatInput.disabled = !enabled;
  elements.sendBtn.disabled = !enabled;
}

export function clearInput(): void {
  elements.chatInput.value = '';
}

export function getInputValue(): string {
  return elements.chatInput.value.trim();
}

export function setWalletButton(status: 'disconnected' | 'connecting' | 'connected', accountId?: string): void {
  const btn = elements.walletBtn;
  if (status === 'connecting') {
    btn.textContent = 'Connecting...';
    btn.disabled = true;
    btn.className = 'text-sm bg-blue-600 hover:bg-blue-700 transition px-4 py-2 rounded-lg font-medium disabled:opacity-50';
  } else if (status === 'connected' && accountId) {
    btn.textContent = `✓ ${accountId.slice(0, 8)}...`;
    btn.disabled = true;
    btn.className = 'text-sm bg-green-700 hover:bg-green-800 transition px-4 py-2 rounded-lg font-medium disabled:opacity-50';
  } else {
    btn.textContent = 'Connect Wallet';
    btn.disabled = false;
    btn.className = 'text-sm bg-blue-600 hover:bg-blue-700 transition px-4 py-2 rounded-lg font-medium disabled:opacity-50';
  }
}

export function showToast(message: string, type: 'info' | 'success' | 'error' = 'info'): void {
  const el = document.createElement('div');
  el.className = `px-4 py-3 rounded-lg shadow-lg text-sm max-w-sm border-l-4 ${
    type === 'success'
      ? 'bg-green-700 border-green-500'
      : type === 'error'
        ? 'bg-red-700 border-red-500'
        : 'bg-slate-700 border-slate-500'
  } text-white`;
  el.textContent = message;
  elements.toastContainer.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.3s';
    setTimeout(() => el.remove(), 300);
  }, 4000);
}

export function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function createBubble(role: 'user' | 'assistant' | 'system'): HTMLDivElement {
  const div = document.createElement('div');
  div.className = role === 'user' ? 'flex justify-end' : 'flex justify-start';
  return div;
}

function createBubbleContent(role: 'user' | 'assistant' | 'system'): HTMLDivElement {
  const content = document.createElement('div');
  content.className =
    role === 'user'
      ? 'max-w-[85%] bg-blue-600 rounded-2xl rounded-br px-4 py-2.5 text-sm leading-relaxed'
      : role === 'system'
        ? 'max-w-[85%] bg-slate-700/50 rounded-xl px-4 py-2.5 text-sm leading-relaxed border border-slate-600'
        : 'max-w-[85%] bg-slate-700 rounded-2xl rounded-bl px-4 py-2.5 text-sm leading-relaxed';
  return content;
}

export function addBubble(role: 'user' | 'assistant' | 'system', html: string, animate = false): HTMLDivElement {
  const bubble = createBubble(role);
  if (animate) bubble.classList.add('animate-[fadeSlide_0.3s_ease]');
  const content = createBubbleContent(role);
  content.innerHTML = html;
  bubble.appendChild(content);
  elements.chatBox.appendChild(bubble);
  elements.chatBox.scrollTop = elements.chatBox.scrollHeight;
  return bubble;
}

export function renderSteps(steps: AgentStep[] | undefined): string {
  if (!steps?.length) return '';

  const items = steps.map((s) => {
    const icon = s.status === 'done' ? '✅' : s.status === 'error' ? '❌' : '🔄';
    const label =
      s.tool === 'extract_url'
        ? 'Extract URL'
        : s.tool === 'request_payment'
          ? 'Payment Request'
          : s.tool === 'generate_summary'
            ? 'Generate Summary'
            : s.tool === 'verify_payment'
              ? 'Verify Payment'
              : s.tool;
    const detail = s.detail ? `<span class="text-slate-500"> — ${escapeHtml(s.detail.slice(0, 100))}</span>` : '';
    return `<div class="text-xs text-slate-400">${icon} ${escapeHtml(label)}${detail}</div>`;
  });

  return `<div class="space-y-1 mb-2">${items.join('')}</div>`;
}

export function addLoadingBubble(): HTMLDivElement {
  return addBubble(
    'assistant',
    '<div class="flex items-center gap-2"><div class="animate-spin h-4 w-4 border-2 border-blue-400 border-t-transparent rounded-full"></div><span class="text-slate-400">Thinking...</span></div>',
  );
}

export function addPayButton(action: AgentActionPay, onPay: (txBytes: string) => Promise<void>): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'flex justify-start';

  const inner = document.createElement('div');
  inner.className = 'bg-slate-700 rounded-2xl rounded-bl px-4 py-3 text-sm';

  const text = document.createElement('p');
  text.className = 'text-slate-300 mb-3';
  text.innerHTML = `💳 Pay <strong>${action.amountHbar} HBAR</strong> to generate the AI summary`;

  const btn = document.createElement('button');
  btn.className =
    'w-full bg-purple-600 hover:bg-purple-700 transition text-white py-2.5 rounded-lg font-medium text-sm';
  btn.textContent = `Pay ${action.amountHbar} HBAR with HashPack`;

  let paying = false;
  btn.addEventListener('click', async () => {
    if (paying) return;
    paying = true;
    btn.disabled = true;
    btn.textContent = 'Signing...';
    try {
      await onPay(action.txBytes);
    } catch (err) {
      paying = false;
      btn.disabled = false;
      btn.textContent = 'Try Again';
      showToast(err instanceof Error ? err.message : 'Payment failed', 'error');
    }
  });

  inner.appendChild(text);
  inner.appendChild(btn);
  wrapper.appendChild(inner);
  elements.chatBox.appendChild(wrapper);
  wrapper.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  return wrapper;
}

function buildSummaryHtml(response: AgentResponse): string {
  const s = response.summary as SummaryResult;
  const words = response.wordCount || 0;

  return `
    <div class="border border-slate-600 rounded-xl overflow-hidden">
      <div class="bg-slate-700/50 px-4 py-2 flex items-center justify-between border-b border-slate-600">
        <span class="text-xs font-medium text-slate-300 uppercase">${escapeHtml(response.contentType || '')} summary</span>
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
            ${s.key_points.map((p) => `<li class="text-slate-300">${escapeHtml(p)}</li>`).join('')}
          </ul>
        </div>
        <div class="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-700">
          <span>Sentiment: ${escapeHtml(s.sentiment)}</span>
          <span>~${s.reading_time_minutes || '?'} min read</span>
          <span class="text-slate-600">${escapeHtml(response.txId?.slice(0, 16) || '')}...</span>
        </div>
      </div>
      <div class="flex border-t border-slate-600" id="summary-actions">
        <button data-action="copy" class="flex-1 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-700/50 transition border-r border-slate-600">📋 Copy</button>
        <button data-action="doc" class="flex-1 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-700/50 transition border-r border-slate-600">📄 DOC</button>
        <button data-action="pdf" class="flex-1 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-700/50 transition">📕 PDF</button>
      </div>
    </div>
  `;
}

export function addSummaryCard(response: AgentResponse, handlers: SummaryHandlers): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'flex justify-start animate-[fadeSlide_0.3s_ease]';
  const content = createBubbleContent('assistant');
  content.innerHTML = buildSummaryHtml(response);
  wrapper.appendChild(content);
  elements.chatBox.appendChild(wrapper);

  const actions = content.querySelector('#summary-actions');
  actions?.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const action = target.getAttribute('data-action');
    if (action === 'copy') handlers.onCopy();
    if (action === 'doc') handlers.onDoc();
    if (action === 'pdf') handlers.onPdf();
  });

  elements.chatBox.scrollTop = elements.chatBox.scrollHeight;
  return wrapper;
}

export interface SummaryHandlers {
  onCopy: () => void;
  onDoc: () => void;
  onPdf: () => void;
}
