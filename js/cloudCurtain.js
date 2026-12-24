import { computeCloudCurtainLayout } from './helpers.js';

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

function easeInOutCubic(t) {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(t) {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class CloudCurtainController {
  constructor({ container = null, canvas = null } = {}) {
    this.container = container;
    this.canvas = canvas;
    this.ctx = null;
    this.photoSprites = { light: [], dark: [] };
    this.photoLoaded = { light: [false, false, false], dark: [false, false, false] };
    this.boltSprites = { fork: null, arc: null };
    this.boltLoaded = { fork: false, arc: false };
    this.preloadStarted = { light: false, dark: false };
    this.isVisible = false;
    this.activeBoltKind = 'fork';
    this.boltStartAt = 0;
    this.boltDurationMs = 380;
    this.width = 1280;
    this.height = 720;
    this.dpr = 1;
    this.layout = [];
    this.rafId = null;
    this.currentTheme = 'light';
    this.lastProgress = 0;
    this.firedThresholds = new Set();
    this.reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

    this._onResize = () => {
      if (!this.container || this.container.style.display === 'none') return;
      this._resize();
      if (this.rafId === null) {
        this._renderFrame(this.currentTheme, this.lastProgress, 0);
      }
    };
  }

  _ensureDom() {
    if (!this.canvas && this.container) {
      this.canvas = this.container.querySelector('canvas');
    }
    if (!this.ctx && this.canvas) {
      this.ctx = this.canvas.getContext('2d');
      window.addEventListener('resize', this._onResize);
    }
    this._resize();
  }

  _resize() {
    if (!this.canvas) return;
    this.width = Math.max(320, window.innerWidth || 1280);
    this.height = Math.max(320, window.innerHeight || 720);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.layout = computeCloudCurtainLayout(this.width, this.height);
  }

  preload(theme = 'light') {
    if (typeof Image === 'undefined') return Promise.resolve();
    const key = theme === 'dark' ? 'dark' : 'light';
    const pending = [];

    if (!this.preloadStarted[key]) {
      this.preloadStarted[key] = true;
      for (let i = 0; i < 3; i += 1) {
        const img = new Image();
        img.decoding = 'async';
        this.photoSprites[key][i] = img;
        pending.push(
          new Promise((resolve) => {
            img.onload = () => {
              this.photoLoaded[key][i] = true;
              if (this.isVisible && this.rafId === null && this.currentTheme === key) {
                this._renderFrame(this.currentTheme, this.lastProgress, 0);
              }
              resolve();
            };
            img.onerror = () => resolve();
          }),
        );
        img.src = `asset/clouds/curtain-cloud-${key}-${i}.webp`;
      }
    }

    if (key === 'dark') {
      for (const kind of ['fork', 'arc']) {
        if (this.boltSprites[kind]) continue;
        const img = new Image();
        img.decoding = 'async';
        this.boltSprites[kind] = img;
        pending.push(
          new Promise((resolve) => {
            img.onload = () => {
              this.boltLoaded[kind] = true;
              resolve();
            };
            img.onerror = () => resolve();
          }),
        );
        img.src = `asset/clouds/lightning-${kind}.webp`;
      }
    }

    return pending.length ? Promise.all(pending) : Promise.resolve();
  }

  _cancelAnim() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _showOverlay() {
    if (!this.container) return;
    this._ensureDom();
    this.isVisible = true;
    this.container.style.display = 'block';
    this.container.style.opacity = '1';
    this.container.style.pointerEvents = 'auto';
  }

  _hideOverlay() {
    if (!this.container) return;
    this.isVisible = false;
    this.container.style.display = 'none';
    this.container.style.pointerEvents = 'none';
    this.boltStartAt = 0;
  }

  _triggerBolt(seedOffset = 1) {
    this.activeBoltKind = seedOffset % 2 === 0 ? 'arc' : 'fork';
    this.boltStartAt = performance.now();
  }

  _computeBoltAlpha(now) {
    if (!this.boltStartAt) return 0;
    const elapsed = now - this.boltStartAt;
    if (elapsed >= this.boltDurationMs) {
      this.boltStartAt = 0;
      return 0;
    }
    const t = elapsed / this.boltDurationMs;
    const primary = Math.pow(1 - t, 2.0);
    const flicker = t > 0.16 && t < 0.32 ? 0.8 : 1;
    return clamp01(primary * flicker);
  }

  _renderBacking(ctx, theme, alpha) {
    if (alpha <= 0.005) return;
    const isDark = theme === 'dark';
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    const bg = ctx.createLinearGradient(0, 0, 0, this.height);
    if (isDark) {
      bg.addColorStop(0, '#141b26');
      bg.addColorStop(0.55, '#1e2736');
      bg.addColorStop(1, '#273142');
    } else {
      bg.addColorStop(0, '#e3edf9');
      bg.addColorStop(0.55, '#f4f8fd');
      bg.addColorStop(1, '#ffffff');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();
  }

  _renderAccentGlow(ctx, theme, closedness, flashAlpha) {
    if (theme === 'dark') {
      if (flashAlpha <= 0.01) return;
      const bx = this.width * (this.activeBoltKind === 'arc' ? 0.56 : 0.44);
      const glow = ctx.createRadialGradient(
        bx,
        this.height * 0.18,
        20,
        bx,
        this.height * 0.28,
        Math.max(this.width, this.height) * 0.65,
      );
      glow.addColorStop(0, `rgba(224, 242, 254, ${flashAlpha * 0.42})`);
      glow.addColorStop(0.45, `rgba(148, 197, 253, ${flashAlpha * 0.18})`);
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, this.width, this.height);

      const kind = this.activeBoltKind || 'fork';
      const boltImg = this.boltLoaded[kind] ? this.boltSprites[kind] : null;
      if (boltImg && boltImg.naturalWidth > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = clamp01(flashAlpha * 0.95);
        const drawW = this.width * (kind === 'arc' ? 0.68 : 0.56);
        const drawH = drawW * (boltImg.naturalHeight / boltImg.naturalWidth);
        const drawX = Math.max(-drawW * 0.18, Math.min(this.width - drawW * 0.82, bx - drawW * 0.5));
        const drawY = kind === 'arc' ? this.height * 0.08 : -this.height * 0.04;
        ctx.drawImage(boltImg, drawX, drawY, drawW, drawH);
        ctx.restore();
      }
      return;
    }

    const strength = Math.max(0.2, clamp01(closedness)) * 0.5;
    const sunX = this.width * 0.55;
    const sunY = this.height * 0.56;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(
      sunX,
      sunY,
      10,
      sunX,
      sunY,
      Math.max(this.width, this.height) * 0.58,
    );
    g.addColorStop(0, `rgba(255, 253, 240, ${strength * 0.85})`);
    g.addColorStop(0.42, `rgba(232, 240, 255, ${strength * 0.35})`);
    g.addColorStop(1, 'rgba(232, 240, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();
  }

  _renderFrame(theme, closedness, flashAlpha = 0, perCloudOpenT = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const key = theme === 'dark' ? 'dark' : 'light';
    const photos = this.photoSprites[key];
    const loaded = this.photoLoaded[key];

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, this.width, this.height);

    const backingAlpha = perCloudOpenT
      ? clamp01(Math.pow(closedness, 1.35) * 1.05)
      : clamp01((closedness - 0.12) / 0.72) * 0.96;
    this._renderBacking(ctx, key, backingAlpha);

    for (let layer = 0; layer <= 2; layer += 1) {
      for (let i = 0; i < this.layout.length; i += 1) {
        const spec = this.layout[i];
        if (spec.layer !== layer) continue;

        const openT = perCloudOpenT ? perCloudOpenT(spec) : 1 - closedness;
        const x = lerp(spec.closedX, spec.openX, openT);
        const y = lerp(spec.closedY, spec.openY, openT);
        const scale = lerp(spec.closedScale, spec.openScale, openT);
        const alpha = lerp(spec.closedAlpha, spec.openAlpha, openT);
        if (alpha <= 0.01) continue;

        const idx = spec.variant % 3;
        if (!loaded[idx] || !photos[idx]) continue;

        const drawW = spec.widthPx * scale * 1.32;
        const drawH = spec.heightPx * scale * 1.32;
        const flip = i % 2 === 1 ? -1 : 1;
        const tilt = ((i % 5) - 2) * 0.045;

        ctx.save();
        ctx.globalAlpha = clamp01(alpha);
        ctx.translate(x, y);
        ctx.rotate(tilt);
        ctx.scale(flip, 1);
        ctx.drawImage(photos[idx], -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
      }

      if (layer === 1) {
        ctx.globalAlpha = 1;
        this._renderAccentGlow(ctx, key, closedness, flashAlpha);
      }
    }

    ctx.restore();
  }

  paintClosed(theme = 'light') {
    this._cancelAnim();
    this.currentTheme = theme === 'dark' ? 'dark' : 'light';
    this.preload(this.currentTheme);
    this.lastProgress = 1;
    this.firedThresholds.clear();
    this._showOverlay();
    this._renderFrame(this.currentTheme, 1, 0);
  }

  playClose(theme = 'light', onCovered = null, durationMs = 820) {
    this._cancelAnim();
    this.currentTheme = theme === 'dark' ? 'dark' : 'light';
    this.preload(this.currentTheme);
    this.firedThresholds.clear();
    this._showOverlay();

    if (this.reducedMotion) {
      this._renderFrame(this.currentTheme, 1, 0);
      setTimeout(() => onCovered?.(), 180);
      return;
    }

    const startAt = performance.now();
    const tick = (now) => {
      const elapsed = now - startAt;
      const t = clamp01(elapsed / durationMs);
      const closedness = easeInOutCubic(t);
      this.lastProgress = closedness;

      if (this.currentTheme === 'dark' && t >= 0.7 && !this.firedThresholds.has('close')) {
        this.firedThresholds.add('close');
        this._triggerBolt(3);
      }

      const flashAlpha = this._computeBoltAlpha(now);
      this._renderFrame(this.currentTheme, closedness, flashAlpha);

      if (t < 1) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
        this._renderFrame(this.currentTheme, 1, 0);
        onCovered?.();
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  playOpen(theme = 'light', onOpened = null, durationMs = 1280) {
    this._cancelAnim();
    this.currentTheme = theme === 'dark' ? 'dark' : 'light';
    this.preload(this.currentTheme);
    this._showOverlay();

    if (this.reducedMotion) {
      this._renderFrame(this.currentTheme, 1, 0);
      this.container.style.transition = 'opacity 260ms ease';
      requestAnimationFrame(() => {
        this.container.style.opacity = '0';
      });
      setTimeout(() => {
        this.container.style.transition = '';
        this.container.style.opacity = '1';
        this._hideOverlay();
        onOpened?.();
      }, 280);
      return;
    }

    if (this.currentTheme === 'dark') {
      this._triggerBolt(9);
    }

    const maxDelay = this.layout.reduce((m, s) => Math.max(m, s.delayMs), 0);
    const maxFinish = this.layout.reduce((m, s) => Math.max(m, s.delayMs + s.durationMs), durationMs);
    const totalMs = Math.max(durationMs, maxFinish);
    const scaleFactor = durationMs > 0 ? durationMs / Math.max(1, totalMs) : 1;
    const effectiveTotal = Math.max(totalMs, maxDelay + 400);
    const startAt = performance.now();

    const tick = (now) => {
      const elapsed = now - startAt;
      const globalT = clamp01(elapsed / effectiveTotal);
      const closedness = 1 - easeOutCubic(Math.min(1, globalT * 1.18));
      this.lastProgress = closedness;

      const flashAlpha = this._computeBoltAlpha(now);
      this._renderFrame(this.currentTheme, closedness, flashAlpha, (spec) => {
        const localT = clamp01((elapsed - spec.delayMs * Math.min(1, scaleFactor * 1.1)) / spec.durationMs);
        return easeInOutCubic(localT);
      });

      if (elapsed < effectiveTotal) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
        this.lastProgress = 0;
        this._hideOverlay();
        onOpened?.();
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
