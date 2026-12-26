function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function clamp01(value) {
  return clamp(value, 0, 1);
}

export class ClassicParallaxController {
  constructor() {
    this.root = typeof document !== 'undefined' ? document.documentElement : null;
    this.reducedMotionQuery =
      typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
    this.finePointerQuery =
      typeof window !== 'undefined' ? window.matchMedia?.('(hover: hover) and (pointer: fine)') : null;

    this.reducedMotion = Boolean(this.reducedMotionQuery?.matches);
    this.hasFinePointer = Boolean(this.finePointerQuery?.matches);

    this.rafId = null;
    this.bound = false;
    this.destroyed = false;

    this.targetScrollY = 0;
    this.smoothScrollY = 0;
    this.targetMouseX = 0;
    this.targetMouseY = 0;
    this.smoothMouseX = 0;
    this.smoothMouseY = 0;
    this.railProgressMap = new WeakMap();

    this._onScroll = () => {
      if (!this._isActive()) return;
      this.targetScrollY = window.scrollY || window.pageYOffset || 0;
      this._schedule();
    };

    this._onResize = () => {
      if (!this._isActive()) return;
      this.targetScrollY = window.scrollY || window.pageYOffset || 0;
      this._schedule();
    };

    this._onWindowMouseMove = (e) => {
      if (!this._isActive() || !this.hasFinePointer) return;
      const vw = Math.max(1, window.innerWidth || 1);
      const vh = Math.max(1, window.innerHeight || 1);
      this.targetMouseX = clamp((e.clientX / vw - 0.5) * 2, -1, 1);
      this.targetMouseY = clamp((e.clientY / vh - 0.5) * 2, -1, 1);
      this._schedule();
    };

    this._onWindowMouseLeave = () => {
      this.targetMouseX = 0;
      this.targetMouseY = 0;
      if (this._isActive()) this._schedule();
    };

    this._onReducedMotionChange = (e) => {
      this.reducedMotion = Boolean(e.matches);
      if (this.reducedMotion) {
        this._cancelRaf();
        this._resetStyles();
      } else if (this._isActive()) {
        this.refresh();
      }
    };

    this._onFinePointerChange = (e) => {
      this.hasFinePointer = Boolean(e.matches);
      if (!this.hasFinePointer) {
        this.targetMouseX = 0;
        this.targetMouseY = 0;
        if (this._isActive()) this._schedule();
      }
    };

    this._tick = () => {
      this.rafId = null;
      if (!this._isActive()) return;

      const scrollDiff = this.targetScrollY - this.smoothScrollY;
      const mxDiff = this.targetMouseX - this.smoothMouseX;
      const myDiff = this.targetMouseY - this.smoothMouseY;

      this.smoothScrollY = Math.abs(scrollDiff) < 0.05 ? this.targetScrollY : this.smoothScrollY + scrollDiff * 0.14;
      this.smoothMouseX = Math.abs(mxDiff) < 0.001 ? this.targetMouseX : this.smoothMouseX + mxDiff * 0.1;
      this.smoothMouseY = Math.abs(myDiff) < 0.001 ? this.targetMouseY : this.smoothMouseY + myDiff * 0.1;

      const stillMoving = this._applyFrame();

      if (
        stillMoving ||
        Math.abs(this.targetScrollY - this.smoothScrollY) >= 0.05 ||
        Math.abs(this.targetMouseX - this.smoothMouseX) >= 0.001 ||
        Math.abs(this.targetMouseY - this.smoothMouseY) >= 0.001
      ) {
        this._schedule();
      }
    };

    this._bindEvents();
  }

  _isActive() {
    return (
      !this.destroyed &&
      !this.reducedMotion &&
      Boolean(this.root) &&
      this.root.dataset.view === 'classic'
    );
  }

  _bindEvents() {
    if (this.bound || typeof window === 'undefined' || typeof document === 'undefined') return;
    this.bound = true;

    window.addEventListener('scroll', this._onScroll, { passive: true });
    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('pointermove', this._onWindowMouseMove, { passive: true });
    document.addEventListener('pointerleave', this._onWindowMouseLeave);

    this.reducedMotionQuery?.addEventListener?.('change', this._onReducedMotionChange);
    this.finePointerQuery?.addEventListener?.('change', this._onFinePointerChange);
  }

  _schedule() {
    if (this.rafId !== null || this.destroyed) return;
    this.rafId = requestAnimationFrame(this._tick);
  }

  _cancelRaf() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _resetStyles() {
    if (!this.root) return;
    this.root.style.removeProperty('--px-sky-x');
    this.root.style.removeProperty('--px-sky-y');

    const heroTop = document.querySelector('.hero-top');
    if (heroTop) {
      heroTop.style.removeProperty('--px-hero-y');
      heroTop.style.removeProperty('--px-hero-opacity');
    }

    const projectsGrid = document.getElementById('projects-grid');
    if (projectsGrid) {
      projectsGrid.style.removeProperty('--px-proj-stagger');
    }

    document.querySelectorAll('.timeline-rail').forEach((rail) => {
      rail.style.removeProperty('--rail-progress');
    });
    document.querySelectorAll('.timeline-item.is-rail-active').forEach((item) => {
      item.classList.remove('is-rail-active');
    });
  }

  _applyFrame() {
    const vh = Math.max(1, window.innerHeight || 1);
    const vw = Math.max(1, window.innerWidth || 1);
    const docHeight = Math.max(
      document.documentElement?.scrollHeight || 0,
      document.body?.scrollHeight || 0,
    );
    const maxScroll = Math.max(1, docHeight - vh);
    const scrollY = Math.max(0, this.smoothScrollY);
    const p = clamp01(scrollY / maxScroll);

    // 1. Gentle Sky Shift (bounded safely within scale(1.08) margin)
    const maxSkyY = Math.min(34, vh * 0.032);
    const maxSkyX = Math.min(12, vw * 0.01);
    const skyY = clamp((0.5 - p) * 2 * maxSkyY * 0.85 - this.smoothMouseY * 5, -maxSkyY, maxSkyY);
    const skyX = clamp(-this.smoothMouseX * maxSkyX, -maxSkyX, maxSkyX);

    this.root.style.setProperty('--px-sky-x', `${skyX.toFixed(2)}px`);
    this.root.style.setProperty('--px-sky-y', `${skyY.toFixed(2)}px`);

    // 2. Hero Depth
    const heroTop = document.querySelector('.hero-top');
    if (heroTop) {
      const heroY = clamp(scrollY * 0.1, 0, 44);
      const heroOpacity = 1 - clamp01((scrollY - 120) / 400) * 0.62;
      heroTop.style.setProperty('--px-hero-y', `${heroY.toFixed(2)}px`);
      heroTop.style.setProperty('--px-hero-opacity', heroOpacity.toFixed(3));
    }

    // 3. Staggered Projects Grid (desktop >= 901px only)
    const projectsGrid = document.getElementById('projects-grid');
    if (projectsGrid) {
      if (vw <= 900) {
        projectsGrid.style.setProperty('--px-proj-stagger', '0px');
      } else {
        const rect = projectsGrid.getBoundingClientRect();
        const centerY = rect.top + rect.height * 0.5;
        const offset = clamp((centerY - vh * 0.5) / (vh * 0.75), -1, 1);
        const staggerPx = offset * 16;
        projectsGrid.style.setProperty('--px-proj-stagger', `${staggerPx.toFixed(2)}px`);
      }
    }

    // 4. Live Timeline Rail Progress
    let railsMoving = false;
    const readLineY = vh * 0.65;
    const activeLineY = vh * 0.68;

    document.querySelectorAll('.timeline-wrap').forEach((wrap) => {
      const rail = wrap.querySelector('.timeline-rail');
      const rect = wrap.getBoundingClientRect();
      const targetProgress = clamp01((readLineY - rect.top) / Math.max(1, rect.height));
      const prev = this.railProgressMap.has(wrap) ? this.railProgressMap.get(wrap) : targetProgress;
      const diff = targetProgress - prev;
      const next = Math.abs(diff) < 0.001 ? targetProgress : prev + diff * 0.16;
      this.railProgressMap.set(wrap, next);
      if (Math.abs(targetProgress - next) >= 0.001) railsMoving = true;

      if (rail) {
        rail.style.setProperty('--rail-progress', next.toFixed(3));
      }

      wrap.querySelectorAll('.timeline-item').forEach((item) => {
        const itemRect = item.getBoundingClientRect();
        item.classList.toggle('is-rail-active', itemRect.top <= activeLineY);
      });
    });

    return railsMoving;
  }

  activate() {
    if (this.destroyed) return;
    if (this.reducedMotion) {
      this._resetStyles();
      return;
    }
    this.targetScrollY = window.scrollY || window.pageYOffset || 0;
    this.smoothScrollY = this.targetScrollY;
    this.refresh();
  }

  refresh() {
    if (!this._isActive()) return;
    this.targetScrollY = window.scrollY || window.pageYOffset || 0;
    this._applyFrame();
    this._schedule();
  }

  deactivate() {
    this._cancelRaf();
    this.targetScrollY = 0;
    this.smoothScrollY = 0;
    this.targetMouseX = 0;
    this.targetMouseY = 0;
    this.smoothMouseX = 0;
    this.smoothMouseY = 0;
    this._resetStyles();
  }

  destroy() {
    this.destroyed = true;
    this._cancelRaf();
    this._resetStyles();

    if (this.bound && typeof window !== 'undefined' && typeof document !== 'undefined') {
      this.bound = false;
      window.removeEventListener('scroll', this._onScroll);
      window.removeEventListener('resize', this._onResize);
      window.removeEventListener('pointermove', this._onWindowMouseMove);
      document.removeEventListener('pointerleave', this._onWindowMouseLeave);

      this.reducedMotionQuery?.removeEventListener?.('change', this._onReducedMotionChange);
      this.finePointerQuery?.removeEventListener?.('change', this._onFinePointerChange);
    }
  }
}
