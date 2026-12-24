const LIGHTNING_SPRITES = {
  fork: 'asset/clouds/lightning-fork.webp',
  web: 'asset/clouds/lightning-web.webp',
  arc: 'asset/clouds/lightning-arc.webp',
};

const STRIKE_SLOTS = [
  { kind: 'fork', left: [4, 24], top: [-4, 3], width: [34, 48], rot: [-7, 7], glowY: 22 },
  { kind: 'fork', left: [24, 42], top: [-5, 2], width: [36, 52], rot: [-5, 5], glowY: 20 },
  { kind: 'fork', left: [54, 72], top: [-4, 4], width: [34, 48], rot: [-7, 7], glowY: 24 },
  { kind: 'web', left: [5, 34], top: [-2, 10], width: [48, 66], rot: [-6, 6], glowY: 26 },
  { kind: 'arc', left: [8, 38], top: [6, 22], width: [46, 64], rot: [-5, 5], glowY: 28 },
];

const FLICKER_KEYFRAMES = [
  { offset: 0, opacity: 0 },
  { offset: 0.07, opacity: 0.96 },
  { offset: 0.16, opacity: 0.16 },
  { offset: 0.25, opacity: 1 },
  { offset: 0.38, opacity: 0.24 },
  { offset: 0.48, opacity: 0.68 },
  { offset: 1, opacity: 0 },
];

const GLOW_KEYFRAMES = [
  { offset: 0, opacity: 0 },
  { offset: 0.08, opacity: 0.85 },
  { offset: 0.18, opacity: 0.2 },
  { offset: 0.26, opacity: 1 },
  { offset: 0.46, opacity: 0.5 },
  { offset: 1, opacity: 0 },
];

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

export class StormLightningController {
  constructor(container) {
    this.container = container || null;
    this.theme = 'light';
    this.preloaded = false;
    this.timers = new Set();
    this.activeAnimations = new Set();
    this.boltEls = [];
    this.glowEl = null;
    this.nextBoltIndex = 0;
    this.lastKind = null;
    this.destroyed = false;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

    if (this.container && typeof document !== 'undefined') {
      this._buildElements();
    }
  }

  _buildElements() {
    this.container.innerHTML = '';

    const glow = document.createElement('div');
    glow.className = 'storm-sheet-glow';
    glow.setAttribute('aria-hidden', 'true');
    this.container.appendChild(glow);
    this.glowEl = glow;

    for (let i = 0; i < 2; i += 1) {
      const img = document.createElement('img');
      img.className = 'storm-bolt-img';
      img.alt = '';
      img.decoding = 'async';
      img.setAttribute('aria-hidden', 'true');
      this.container.appendChild(img);
      this.boltEls.push(img);
    }
  }

  _preloadSprites() {
    if (this.preloaded || typeof Image === 'undefined') return;
    this.preloaded = true;
    Object.values(LIGHTNING_SPRITES).forEach((src) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
    });
  }

  _schedule(fn, delayMs) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      if (!this.destroyed && this.theme === 'dark') {
        fn();
      }
    }, delayMs);
    this.timers.add(id);
    return id;
  }

  _clearTimers() {
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
  }

  _cancelAnimations() {
    for (const anim of this.activeAnimations) {
      try {
        anim.cancel();
      } catch {
        // Ignore completed animations.
      }
    }
    this.activeAnimations.clear();
    for (const img of this.boltEls) img.style.opacity = '0';
    if (this.glowEl) this.glowEl.style.opacity = '0';
  }

  _trackAnimation(anim) {
    if (!anim) return;
    this.activeAnimations.add(anim);
    anim.onfinish = () => this.activeAnimations.delete(anim);
    anim.oncancel = () => this.activeAnimations.delete(anim);
  }

  _fireStrike({ slot = null, intensity = 1, durationMs = null } = {}) {
    if (this.destroyed || this.theme !== 'dark' || this.reducedMotion || !this.boltEls.length) {
      return;
    }
    const candidates = slot ? [slot] : STRIKE_SLOTS.filter((s) => s.kind !== this.lastKind);
    const chosen = pickRandom(candidates.length ? candidates : STRIKE_SLOTS);
    this.lastKind = chosen.kind;

    const img = this.boltEls[this.nextBoltIndex % this.boltEls.length];
    this.nextBoltIndex += 1;

    const leftPct = randRange(chosen.left[0], chosen.left[1]);
    const topPct = randRange(chosen.top[0], chosen.top[1]);
    const widthPct = randRange(chosen.width[0], chosen.width[1]);
    const flipX = Math.random() < 0.5 ? -1 : 1;
    const rotDeg = randRange(chosen.rot[0], chosen.rot[1]);
    const dur = durationMs ?? randRange(380, 580);

    img.src = LIGHTNING_SPRITES[chosen.kind];
    img.style.left = `${leftPct.toFixed(1)}%`;
    img.style.top = `${topPct.toFixed(1)}%`;
    img.style.width = `${widthPct.toFixed(1)}%`;
    img.style.height = 'auto';
    img.style.transform = `scaleX(${flipX}) rotate(${rotDeg.toFixed(1)}deg)`;

    const peakScale = Math.max(0.35, Math.min(1, intensity));
    const boltFrames = FLICKER_KEYFRAMES.map((kf) => ({
      offset: kf.offset,
      opacity: +(kf.opacity * peakScale).toFixed(3),
    }));

    this._trackAnimation(img.animate?.(boltFrames, { duration: dur, easing: 'linear', fill: 'none' }));

    if (this.glowEl) {
      const glowX = Math.min(92, Math.max(8, leftPct + widthPct * 0.5));
      this.glowEl.style.background = `radial-gradient(ellipse 46% 42% at ${glowX.toFixed(1)}% ${chosen.glowY}%, rgba(224, 242, 254, ${(0.34 * peakScale).toFixed(3)}) 0%, rgba(56, 189, 248, ${(0.16 * peakScale).toFixed(3)}) 44%, rgba(56, 189, 248, 0) 76%)`;
      this._trackAnimation(
        this.glowEl.animate?.(GLOW_KEYFRAMES, { duration: dur + 110, easing: 'ease-out', fill: 'none' }),
      );
    }
  }

  _scheduleNextCycle() {
    if (this.destroyed || this.theme !== 'dark' || this.reducedMotion) return;
    const delay = randRange(1800, 4400);
    this._schedule(() => {
      const primarySlot = pickRandom(STRIKE_SLOTS);
      this._fireStrike({ slot: primarySlot, intensity: randRange(0.85, 1) });

      if (Math.random() < 0.45) {
        const primaryCenter = (primarySlot.left[0] + primarySlot.left[1]) * 0.5 + primarySlot.width[0] * 0.4;
        const oppositeSlots = STRIKE_SLOTS.filter((s) => {
          const c = (s.left[0] + s.left[1]) * 0.5 + s.width[0] * 0.4;
          return primaryCenter < 50 ? c >= 45 : c <= 55;
        });
        const secondary = pickRandom(oppositeSlots.length ? oppositeSlots : STRIKE_SLOTS);
        this._schedule(
          () => this._fireStrike({ slot: secondary, intensity: randRange(0.55, 0.85) }),
          randRange(180, 340),
        );
      }

      this._scheduleNextCycle();
    }, delay);
  }

  triggerBurst() {
    if (this.destroyed || this.theme !== 'dark' || this.reducedMotion) return;
    this._preloadSprites();
    const forkSlot = pickRandom(STRIKE_SLOTS.filter((s) => s.kind === 'fork'));
    const arcSlot = STRIKE_SLOTS.find((s) => s.kind === 'arc') || STRIKE_SLOTS[0];
    this._schedule(() => this._fireStrike({ slot: forkSlot, intensity: 1, durationMs: 480 }), 100);
    this._schedule(() => this._fireStrike({ slot: arcSlot, intensity: 0.78, durationMs: 420 }), 320);
  }

  setTheme(theme) {
    const nextTheme = theme === 'dark' ? 'dark' : 'light';
    const wasDark = this.theme === 'dark';
    this.theme = nextTheme;
    if (nextTheme === 'light') {
      this._clearTimers();
      this._cancelAnimations();
      return;
    }
    this._preloadSprites();
    if (wasDark && this.timers.size > 0) return;
    this._clearTimers();
    this._scheduleNextCycle();
  }

  destroy() {
    this.destroyed = true;
    this._clearTimers();
    this._cancelAnimations();
  }
}
