import { decodeBasicEntities, escapeHtml, safeUrl } from './helpers.js';

const MIYO_API_URL = 'https://profile-miyo-widget.vercel.app/api/chat';
const MIYO_STORAGE_KEY = 'miyoChatHistory';

function parseMarkdown(raw) {
  if (!raw) return '';

  let text = String(raw)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\uE000\uE001]/g, '');

  text = escapeHtml(text);

  const linkPlaceholders = [];
  const addLinkPlaceholder = (html) => {
    const idx = linkPlaceholders.length;
    linkPlaceholders.push(html);
    return `\uE000MIYOLINK${idx}\uE001`;
  };

  const linkRegex =
    /\[\s*([^\]\n]+?)\s*\]\s*\(\s*((?:https?:\/\/|mailto:|javascript:|data:|vbscript:)[^\)]*?)\s*\)/gi;
  text = text.replace(linkRegex, (_, title, rawUrl) => {
    const cleanUrl = safeUrl(decodeBasicEntities(rawUrl.replace(/\s+/g, '')));
    if (!cleanUrl) return title.trim();
    return addLinkPlaceholder(
      `<a href="${escapeHtml(cleanUrl)}" target="_blank" rel="noopener noreferrer" class="miyo-btn-link">${title.trim()}</a>`,
    );
  });

  text = text.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/gi, (m, prefix, url) => {
    const cleanUrl = safeUrl(decodeBasicEntities(url));
    if (!cleanUrl) return m;
    return `${prefix}${addLinkPlaceholder(
      `<a href="${escapeHtml(cleanUrl)}" target="_blank" rel="noopener noreferrer" class="miyo-btn-link">🔗 Kunjungi Tautan</a>`,
    )}`;
  });

  text = text.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__(.*?)__/g, '<strong>$1</strong>');
  text = text.replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>');
  text = text.replace(/(^|[^_])_([^_\n]+?)_(?!_)/g, '$1<em>$2</em>');
  text = text.replace(/\uE000MIYOLINK(\d+)\uE001/g, (_, idx) => linkPlaceholders[Number(idx)] ?? '');

  const lines = text.split('\n');
  let inUl = false;
  let inOl = false;
  const htmlParts = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (/^[-–—]\s*Miyo~?$/i.test(line)) {
      if (inUl) {
        htmlParts.push('</ul>');
        inUl = false;
      }
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
      htmlParts.push(`<div class="miyo-signature">${line}</div>`);
      continue;
    }

    const ulMatch = line.match(/^[*-]\s+(.+)$/);
    const olMatch = line.match(/^\d+\.\s+(.+)$/);

    if (ulMatch) {
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        htmlParts.push('<ul>');
        inUl = true;
      }
      const itemContent = ulMatch[1];
      htmlParts.push(
        `<li class="${itemContent.includes('miyo-btn-link') ? 'miyo-li-btn' : ''}">${itemContent}</li>`,
      );
    } else if (olMatch) {
      if (inUl) {
        htmlParts.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        htmlParts.push('<ol>');
        inOl = true;
      }
      htmlParts.push(`<li>${olMatch[1]}</li>`);
    } else {
      if (inUl) {
        htmlParts.push('</ul>');
        inUl = false;
      }
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
      if (line.length > 0) htmlParts.push(`<p>${line}</p>`);
    }
  }
  if (inUl) htmlParts.push('</ul>');
  if (inOl) htmlParts.push('</ol>');

  return htmlParts.join('');
}

export function initMiyoChat() {
  const triggerBtn = document.getElementById('miyo-trigger-btn');
  const unreadBadge = document.getElementById('miyo-unread-badge');
  const chatWindow = document.getElementById('miyo-window');
  const resetBtn = document.getElementById('miyo-reset-btn');
  const closeBtn = document.getElementById('miyo-close-btn');
  const chatForm = document.getElementById('miyo-chat-form');
  const chatInput = document.getElementById('miyo-input');
  const sendBtn = document.getElementById('miyo-send-btn');
  const chatBody = document.getElementById('miyo-body');
  const typingIndicator = document.getElementById('miyo-typing-indicator');
  const chipsContainer = document.getElementById('miyo-chips');
  const chipBtns = document.querySelectorAll('.miyo-chip-btn');

  if (!triggerBtn || !chatWindow || !chatForm || !chatInput || !sendBtn || !chatBody || !typingIndicator) {
    return;
  }

  let conversationHistory = [];
  let isSubmitting = false;

  const scrollToBottom = () => {
    chatBody.scrollTop = chatBody.scrollHeight;
  };

  const showTyping = (show) => {
    typingIndicator.classList.toggle('miyo-hidden', !show);
    if (show) scrollToBottom();
  };

  const appendUserMessage = (text) => {
    const msgDiv = document.createElement('div');
    msgDiv.className = 'miyo-msg miyo-msg-user';
    msgDiv.innerHTML = `<div class="miyo-bubble">${escapeHtml(text)}</div>`;
    chatBody.insertBefore(msgDiv, typingIndicator);
    scrollToBottom();
  };

  const appendBotMessage = (text) => {
    const msgDiv = document.createElement('div');
    msgDiv.className = 'miyo-msg miyo-msg-bot';
    msgDiv.innerHTML = `
      <img src="asset/img/2_20260925_193506_0001.png" alt="Miyo" class="miyo-msg-avatar" width="28" height="28" decoding="async" />
      <div class="miyo-bubble">${parseMarkdown(text)}</div>`;
    chatBody.insertBefore(msgDiv, typingIndicator);
    scrollToBottom();
  };

  const saveHistory = () => {
    try {
      sessionStorage.setItem(MIYO_STORAGE_KEY, JSON.stringify(conversationHistory));
    } catch {
      // Ignore sessionStorage errors.
    }
  };

  const restoreHistory = () => {
    try {
      const raw = sessionStorage.getItem(MIYO_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) return;

      const validItems = parsed.filter(
        (item) =>
          item &&
          typeof item === 'object' &&
          (item.role === 'user' || item.role === 'assistant') &&
          typeof item.content === 'string',
      );
      if (validItems.length === 0) return;

      conversationHistory = validItems;
      for (const item of validItems) {
        if (item.role === 'user') appendUserMessage(item.content);
        else appendBotMessage(item.content);
      }
      if (chipsContainer) chipsContainer.style.display = 'none';
    } catch {
      try {
        sessionStorage.removeItem(MIYO_STORAGE_KEY);
      } catch {
        // Ignore sessionStorage errors.
      }
    }
  };

  const submitQuery = async (userText) => {
    if (isSubmitting) return;
    isSubmitting = true;

    appendUserMessage(userText);
    conversationHistory.push({ role: 'user', content: userText });
    saveHistory();

    showTyping(true);
    sendBtn.disabled = true;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const res = await fetch(MIYO_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          history: conversationHistory.slice(-12),
        }),
        signal: controller.signal,
      });
      const data = await res.json();

      if (res.ok && data.reply) {
        appendBotMessage(data.reply);
        conversationHistory.push({ role: 'assistant', content: data.reply });
        saveHistory();
      } else {
        appendBotMessage(`⚠️ ${data.error || 'Miyo sedang tidak dapat menjawab saat ini.'}`);
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        appendBotMessage('⚠️ Permintaan ke Miyo melebihi batas waktu (15 detik). Silakan coba lagi.');
      } else {
        appendBotMessage('⚠️ Gagal terhubung ke Miyo. Pastikan endpoint Vercel sudah aktif.');
      }
    } finally {
      clearTimeout(timeoutId);
      showTyping(false);
      sendBtn.disabled = false;
      isSubmitting = false;
    }
  };

  restoreHistory();

  triggerBtn.addEventListener('click', () => {
    const isClosed = chatWindow.classList.contains('miyo-closed');
    chatWindow.classList.toggle('miyo-closed', !isClosed);
    if (isClosed) {
      if (unreadBadge) unreadBadge.style.display = 'none';
      setTimeout(() => chatInput.focus(), 250);
    }
  });

  resetBtn?.addEventListener('click', () => {
    conversationHistory = [];
    try {
      sessionStorage.removeItem(MIYO_STORAGE_KEY);
    } catch {
      // Ignore sessionStorage errors.
    }
    chatBody.querySelectorAll(".miyo-msg:not([data-miyo-greeting='true'])").forEach((el) => el.remove());
    if (chipsContainer) chipsContainer.style.display = '';
    showTyping(false);
    isSubmitting = false;
    sendBtn.disabled = false;
    chatInput.focus();
  });

  closeBtn?.addEventListener('click', () => chatWindow.classList.add('miyo-closed'));

  document.addEventListener('keydown', (e) => {
    const lightbox = document.getElementById('image-lightbox');
    const cvModal = document.getElementById('cv-modal');
    if (lightbox && !lightbox.hidden) return;
    if (cvModal && !cvModal.hidden) return;
    if (e.key === 'Escape' && !chatWindow.classList.contains('miyo-closed')) {
      chatWindow.classList.add('miyo-closed');
    }
  });

  chipBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isSubmitting) return;
      const query = btn.getAttribute('data-query');
      if (query) {
        if (chipsContainer) chipsContainer.style.display = 'none';
        submitQuery(query);
      }
    });
  });

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    const message = chatInput.value.trim();
    if (!message) return;
    chatInput.value = '';
    if (chipsContainer) chipsContainer.style.display = 'none';
    submitQuery(message);
  });
}
