import { decodeBasicEntities, escapeHtml, safeUrl } from './helpers.js';

const MIYO_API_URL = 'https://profile-miyo-widget.vercel.app/api/chat';
const MIYO_STORAGE_KEY = 'miyoChatHistory';
const MIYO_POS_KEY = 'miyoPositionV2';
const DRAG_THRESHOLD_PX = 6;
const EDGE_MARGIN = 12;
const TOP_MARGIN = 76;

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
  const triggerContainer = document.getElementById('miyo-trigger-container');
  const triggerBtn = document.getElementById('miyo-trigger-btn');
  const triggerCat = document.getElementById('miyo-trigger-cat');
  const trailCanvas = document.getElementById('miyo-trail-canvas');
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

  if (!triggerContainer || !triggerBtn || !chatWindow || !chatForm || !chatInput || !sendBtn || !chatBody || !typingIndicator) {
    return;
  }

  let conversationHistory = [];
  let isSubmitting = false;

  // --- Draggable Awan Kinton positioning ---
  const triggerSize = () => ({
    w: triggerContainer.offsetWidth || 108,
    h: triggerContainer.offsetHeight || 105,
  });

  const clampPos = (x, y) => {
    const { w, h } = triggerSize();
    const maxX = Math.max(EDGE_MARGIN, window.innerWidth - w - EDGE_MARGIN);
    const maxY = Math.max(TOP_MARGIN, window.innerHeight - h - EDGE_MARGIN);
    return {
      x: Math.min(maxX, Math.max(EDGE_MARGIN, x)),
      y: Math.min(maxY, Math.max(TOP_MARGIN, y)),
    };
  };

  const getDefaultPos = () => {
    const { h } = triggerSize();
    const x = Math.max(EDGE_MARGIN, Math.round(window.innerWidth * 0.02));
    const y = Math.round(window.innerHeight * 0.30 - h / 2);
    return clampPos(x, y);
  };

  let pos = getDefaultPos();
  try {
    const savedRaw = sessionStorage.getItem(MIYO_POS_KEY);
    if (savedRaw) {
      const saved = JSON.parse(savedRaw);
      if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
        pos = clampPos(saved.x, saved.y);
      }
    }
  } catch {
    // Ignore sessionStorage errors.
  }

  const positionChatWindow = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const { w: tw, h: th } = triggerSize();
    const ww = chatWindow.offsetWidth || Math.min(340, vw - 24);
    const wh = chatWindow.offsetHeight || Math.min(440, vh - 110);

    const isLeftHalf = pos.x + tw / 2 < vw / 2;
    let left = isLeftHalf ? pos.x : pos.x + tw - ww;
    left = Math.min(Math.max(EDGE_MARGIN, left), Math.max(EDGE_MARGIN, vw - ww - EDGE_MARGIN));

    const spaceAbove = pos.y - TOP_MARGIN - 10;
    const spaceBelow = vh - (pos.y + th) - EDGE_MARGIN - 10;
    let top;
    let originY = 'bottom';

    if (spaceAbove >= wh || spaceAbove >= spaceBelow) {
      top = Math.max(TOP_MARGIN, pos.y - wh - 10);
      originY = 'bottom';
    } else {
      top = Math.min(vh - wh - EDGE_MARGIN, pos.y + th + 10);
      top = Math.max(TOP_MARGIN, top);
      originY = 'top';
    }

    const originX = isLeftHalf ? 'left' : 'right';
    chatWindow.style.left = `${Math.round(left)}px`;
    chatWindow.style.top = `${Math.round(top)}px`;
    chatWindow.style.transformOrigin = `${originX} ${originY}`;
  };

  const applyPos = (nextX, nextY) => {
    pos = clampPos(nextX, nextY);
    triggerContainer.style.transform = `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0)`;
    if (!chatWindow.classList.contains('miyo-closed')) {
      positionChatWindow();
    }
  };

  const savePos = () => {
    try {
      sessionStorage.setItem(MIYO_POS_KEY, JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y) }));
    } catch {
      // Ignore sessionStorage errors.
    }
  };

  applyPos(pos.x, pos.y);

  // --- Demand-driven photorealistic cloud-vapor drag trail ---
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const trailCtx = trailCanvas && !prefersReducedMotion ? trailCanvas.getContext('2d') : null;
  const CLOUD_SPRITE_URLS = {
    light: [
      'asset/clouds/curtain-cloud-light-0.webp',
      'asset/clouds/curtain-cloud-light-1.webp',
      'asset/clouds/curtain-cloud-light-2.webp',
    ],
    dark: [
      'asset/clouds/curtain-cloud-dark-0.webp',
      'asset/clouds/curtain-cloud-dark-1.webp',
      'asset/clouds/curtain-cloud-dark-2.webp',
    ],
  };
  const cloudSprites = { light: [], dark: [] };
  let spritesInitialized = false;
  let trailParticles = [];
  let trailRafId = 0;
  let lastTrailFrame = 0;
  let trailVw = window.innerWidth;
  let trailVh = window.innerHeight;
  const MAX_TRAIL_PARTICLES = 48;
  const TRAIL_SPAWN_DISTANCE = 20;

  const ensureSpritesLoaded = () => {
    if (spritesInitialized || !trailCtx) return;
    spritesInitialized = true;
    ['light', 'dark'].forEach((tone) => {
      cloudSprites[tone] = CLOUD_SPRITE_URLS[tone].map((src) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = src;
        return img;
      });
    });
  };

  const resizeTrailCanvas = () => {
    if (!trailCanvas || !trailCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    trailVw = window.innerWidth;
    trailVh = window.innerHeight;
    trailCanvas.width = Math.round(trailVw * dpr);
    trailCanvas.height = Math.round(trailVh * dpr);
    trailCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  resizeTrailCanvas();

  const pickCloudSprite = () => {
    const isDark = document.documentElement.classList.contains('dark');
    const useAccent = Math.random() < (isDark ? 0.22 : 0.20);
    const pool = cloudSprites[isDark ? (useAccent ? 'light' : 'dark') : useAccent ? 'dark' : 'light'];
    if (!pool || pool.length === 0) return null;
    const ready = pool.filter((img) => img.complete && img.naturalWidth > 0);
    if (ready.length === 0) return null;
    return ready[Math.floor(Math.random() * ready.length)];
  };

  const stepTrail = (now) => {
    if (!trailCtx) {
      trailRafId = 0;
      return;
    }
    const dt = lastTrailFrame ? Math.min(48, Math.max(8, now - lastTrailFrame)) : 16.7;
    lastTrailFrame = now;

    trailCtx.clearRect(0, 0, trailVw, trailVh);

    const alive = [];
    for (const p of trailParticles) {
      p.age += dt;
      if (p.age >= p.life) continue;
      const t = p.age / p.life;
      const easeOut = 1 - Math.pow(1 - t, 2.2);

      // Gentle drag deceleration & buoyant rise
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.x += p.vx * (dt / 1000);
      p.y += (p.vy - 12) * (dt / 1000);
      p.rotation += p.vRot * (dt / 1000);

      // Smooth fade-in then long wispy fade-out (0 -> 0.56 -> 0)
      const opacity = t < 0.16 ? (t / 0.16) * p.maxAlpha : p.maxAlpha * Math.pow(1 - (t - 0.16) / 0.84, 1.55);
      const scale = p.startScale + (p.endScale - p.startScale) * easeOut;
      const drawW = p.size * scale;
      const drawH = drawW * p.aspect;

      trailCtx.save();
      trailCtx.globalAlpha = Math.max(0, Math.min(1, opacity));
      trailCtx.translate(p.x, p.y);
      trailCtx.rotate(p.rotation);
      trailCtx.drawImage(p.img, -drawW / 2, -drawH / 2, drawW, drawH);
      trailCtx.restore();

      alive.push(p);
    }

    trailParticles = alive;
    if (trailParticles.length > 0) {
      trailRafId = requestAnimationFrame(stepTrail);
    } else {
      trailCtx.clearRect(0, 0, trailVw, trailVh);
      trailRafId = 0;
      lastTrailFrame = 0;
    }
  };

  const spawnVaporPuffs = (vx, vy, moveDist) => {
    if (!trailCtx) return;
    const { w, h } = triggerSize();
    const len = Math.hypot(vx, vy) || 1;
    const nx = vx / len;
    const ny = vy / len;
    const count = moveDist > 38 ? 2 : 1;

    for (let i = 0; i < count; i += 1) {
      const img = pickCloudSprite();
      if (!img) continue;
      if (trailParticles.length >= MAX_TRAIL_PARTICLES) {
        trailParticles.shift();
      }
      const jitterX = (Math.random() - 0.5) * 26;
      const jitterY = (Math.random() - 0.5) * 14;
      trailParticles.push({
        img,
        x: pos.x + w * 0.5 - nx * 14 + jitterX,
        y: pos.y + h * 0.72 - ny * 4 + jitterY,
        vx: -nx * (18 + Math.random() * 28) + (Math.random() - 0.5) * 18,
        vy: -ny * (10 + Math.random() * 18) - Math.random() * 10,
        size: 56 + Math.random() * 30,
        aspect: img.naturalHeight / img.naturalWidth,
        startScale: 0.45,
        endScale: 1.32 + Math.random() * 0.24,
        rotation: (Math.random() - 0.5) * 0.5,
        vRot: (Math.random() - 0.5) * 0.24,
        maxAlpha: 0.46 + Math.random() * 0.12,
        age: 0,
        life: 550 + Math.random() * 310,
      });
    }

    if (!trailRafId && trailParticles.length > 0) {
      lastTrailFrame = 0;
      trailRafId = requestAnimationFrame(stepTrail);
    }
  };

  let dragState = null;
  let suppressNextClick = false;

  const setCatTilt = (deg) => {
    if (!triggerCat) return;
    if (deg === null) {
      triggerCat.style.transform = '';
      return;
    }
    triggerCat.style.transform = `scale(1.04) rotate(${deg.toFixed(2)}deg)`;
  };

  triggerBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    ensureSpritesLoaded();
    dragState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      originX: pos.x,
      originY: pos.y,
      accumDist: 0,
      tiltDeg: 0,
      dragging: false,
    };
    triggerBtn.setPointerCapture?.(e.pointerId);
  });

  triggerBtn.addEventListener('pointermove', (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    const stepDx = e.clientX - dragState.lastX;
    const stepDy = e.clientY - dragState.lastY;
    dragState.lastX = e.clientX;
    dragState.lastY = e.clientY;

    if (!dragState.dragging && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      dragState.dragging = true;
      triggerBtn.classList.add('is-dragging');
    }
    if (dragState.dragging) {
      applyPos(dragState.originX + dx, dragState.originY + dy);

      if (!prefersReducedMotion) {
        const targetTilt = Math.max(-14, Math.min(14, stepDx * 0.85));
        dragState.tiltDeg += (targetTilt - dragState.tiltDeg) * 0.35;
        setCatTilt(dragState.tiltDeg);
      }

      const stepDist = Math.hypot(stepDx, stepDy);
      dragState.accumDist += stepDist;
      if (dragState.accumDist >= TRAIL_SPAWN_DISTANCE) {
        spawnVaporPuffs(stepDx, stepDy, dragState.accumDist);
        dragState.accumDist = 0;
      }
    }
  });

  const endDrag = (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    if (dragState.dragging) {
      suppressNextClick = true;
      savePos();
      setTimeout(() => {
        suppressNextClick = false;
      }, 60);
    }
    triggerBtn.classList.remove('is-dragging');
    setCatTilt(null);
    try {
      triggerBtn.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore release errors.
    }
    dragState = null;
  };

  triggerBtn.addEventListener('pointerup', endDrag);
  triggerBtn.addEventListener('pointercancel', endDrag);

  window.addEventListener('resize', () => {
    resizeTrailCanvas();
    applyPos(pos.x, pos.y);
  });

  // --- Chat messaging & persistence ---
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
      <img src="asset/img/miyo-kinton.webp" alt="Miyo" class="miyo-msg-avatar" width="24" height="24" decoding="async" />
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
    if (suppressNextClick) {
      suppressNextClick = false;
      return;
    }
    const isClosed = chatWindow.classList.contains('miyo-closed');
    if (isClosed) {
      positionChatWindow();
      chatWindow.classList.remove('miyo-closed');
      if (unreadBadge) unreadBadge.style.display = 'none';
      setTimeout(() => chatInput.focus(), 220);
    } else {
      chatWindow.classList.add('miyo-closed');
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
