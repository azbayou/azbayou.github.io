export const MUSIC_TRACKS = [
  {
    id: 'daylight',
    theme: 'light',
    title: 'The View From Seven',
    label: 'Daylight Theme',
    src: 'asset/audio/the_view_from_seven.mp3',
  },
  {
    id: 'storm',
    theme: 'dark',
    title: 'Where Clouds Break',
    label: 'Storm Theme',
    src: 'asset/audio/where_clouds_break.mp3',
  },
];

const STORAGE_VOLUME_KEY = 'skyMusicVolume';
const STORAGE_PAUSED_KEY = 'skyMusicPaused';
const DEFAULT_VOLUME = 0.55;

const SVG_PLAY =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>';
const SVG_PAUSE =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"></rect><rect x="14" y="4" width="4" height="16" rx="1"></rect></svg>';
const SVG_VOL_ON =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>';
const SVG_VOL_OFF =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';

function readStorage(key) {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

function clampVolume(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_VOLUME;
  return Math.max(0, Math.min(1, num));
}

function normalizeTheme(theme) {
  return theme === 'dark' ? 'dark' : 'light';
}

export class SkyMusicPlayer {
  constructor({ initialTheme = 'light', onOpenPopover = null, audioFactory = () => new Audio() } = {}) {
    this.theme = normalizeTheme(initialTheme);
    this.trackIndex = this.theme === 'dark' ? 1 : 0;
    this.isManualTrack = false;
    this.onOpenPopover = onOpenPopover;
    this.audioFactory = audioFactory;

    const savedVol = readStorage(STORAGE_VOLUME_KEY);
    this.volume = savedVol !== null ? clampVolume(savedVol) : DEFAULT_VOLUME;
    this.lastNonZeroVolume = this.volume > 0 ? this.volume : DEFAULT_VOLUME;
    this.userPaused = readStorage(STORAGE_PAUSED_KEY) === '1';

    this.isPlaying = false;
    this.waitingUnlock = false;
    this.popoverOpen = false;

    this.deckA = this._createDeck();
    this.deckB = this._createDeck();
    this.activeDeck = this.deckA;
    this.standbyDeck = this.deckB;

    this._fadeRafId = null;
    this._fadeToken = 0;
    this._unlockHandler = null;
    this._els = {};
  }

  _createDeck() {
    const audio = this.audioFactory();
    audio.loop = true;
    audio.preload = 'metadata';
    audio.volume = 0;
    audio._trackSrc = '';
    return audio;
  }

  _setDeckSource(deck, src, resetTime = false) {
    if (deck._trackSrc !== src) {
      deck._trackSrc = src;
      deck.src = src;
      if (resetTime && typeof deck.currentTime === 'number') {
        deck.currentTime = 0;
      }
    } else if (resetTime && typeof deck.currentTime === 'number') {
      deck.currentTime = 0;
    }
  }

  init() {
    this._els = {
      toggle: document.getElementById('music-toggle'),
      popover: document.getElementById('music-popover'),
      closeBtn: document.getElementById('music-close-btn'),
      badge: document.getElementById('music-badge'),
      title: document.getElementById('music-title'),
      prevBtn: document.getElementById('music-prev-btn'),
      playBtn: document.getElementById('music-play-btn'),
      nextBtn: document.getElementById('music-next-btn'),
      muteBtn: document.getElementById('music-mute-btn'),
      volume: document.getElementById('music-volume'),
      volumeValue: document.getElementById('music-volume-value'),
      statusHint: document.getElementById('music-status-hint'),
    };

    const currentTrack = MUSIC_TRACKS[this.trackIndex];
    this._setDeckSource(this.activeDeck, currentTrack.src);

    this._els.toggle?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setPopoverOpen(!this.popoverOpen);
    });
    this._els.closeBtn?.addEventListener('click', () => {
      this.setPopoverOpen(false);
    });
    this._els.playBtn?.addEventListener('click', () => {
      this.togglePlay();
    });
    this._els.prevBtn?.addEventListener('click', () => {
      this.stepTrack(-1);
    });
    this._els.nextBtn?.addEventListener('click', () => {
      this.stepTrack(1);
    });
    this._els.muteBtn?.addEventListener('click', () => {
      const next = this.volume > 0 ? 0 : this.lastNonZeroVolume;
      this.setVolume(next);
    });
    this._els.volume?.addEventListener('input', (e) => {
      this.setVolume(Number(e.target.value) / 100);
    });

    document.addEventListener('click', (e) => {
      if (!this.popoverOpen) return;
      const target = e.target;
      if (this._els.popover?.contains(target) || this._els.toggle?.contains(target)) {
        return;
      }
      this.setPopoverOpen(false);
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.popoverOpen) {
        this.setPopoverOpen(false);
      }
    });

    this._syncUI();
    if (!this.userPaused) {
      this._attemptAutoplay();
    }
  }

  _clearUnlockListeners() {
    if (!this._unlockHandler || typeof document === 'undefined') return;
    document.removeEventListener('pointerdown', this._unlockHandler, true);
    document.removeEventListener('keydown', this._unlockHandler, true);
    this._unlockHandler = null;
  }

  _attachUnlockListeners() {
    if (this._unlockHandler || typeof document === 'undefined') return;
    this._unlockHandler = (e) => {
      if (e.type === 'pointerdown' && e.target?.closest?.('#music-play-btn, #music-mute-btn, #music-prev-btn, #music-next-btn')) {
        return;
      }
      this._clearUnlockListeners();
      if (!this.userPaused && !this.isPlaying) {
        this._startActiveDeck(450);
      }
    };
    document.addEventListener('pointerdown', this._unlockHandler, true);
    document.addEventListener('keydown', this._unlockHandler, true);
  }

  _attemptAutoplay() {
    const track = MUSIC_TRACKS[this.trackIndex];
    this._setDeckSource(this.activeDeck, track.src);
    this.activeDeck.volume = 0;

    let result;
    try {
      result = this.activeDeck.play();
    } catch {
      this.isPlaying = false;
      this.waitingUnlock = true;
      this._syncUI();
      this._attachUnlockListeners();
      return;
    }

    if (result && typeof result.then === 'function') {
      result
        .then(() => {
          this.isPlaying = true;
          this.waitingUnlock = false;
          this._clearUnlockListeners();
          this._fadeVolume(this.activeDeck, this.volume, 450);
          this._syncUI();
        })
        .catch(() => {
          this.isPlaying = false;
          this.waitingUnlock = true;
          this._syncUI();
          this._attachUnlockListeners();
        });
    } else {
      this.isPlaying = true;
      this.waitingUnlock = false;
      this._fadeVolume(this.activeDeck, this.volume, 450);
      this._syncUI();
    }
  }

  _startActiveDeck(fadeMs = 260) {
    const track = MUSIC_TRACKS[this.trackIndex];
    this._cancelFade();
    this._setDeckSource(this.activeDeck, track.src);
    this.activeDeck.volume = 0;

    const onStarted = () => {
      this.isPlaying = true;
      this.waitingUnlock = false;
      this._clearUnlockListeners();
      this._fadeVolume(this.activeDeck, this.volume, fadeMs);
      this._syncUI();
    };

    const onFailed = () => {
      this.isPlaying = false;
      this.waitingUnlock = true;
      this._syncUI();
    };

    let result;
    try {
      result = this.activeDeck.play();
    } catch {
      onFailed();
      return;
    }

    if (result && typeof result.then === 'function') {
      result.then(onStarted).catch(onFailed);
    } else {
      onStarted();
    }
  }

  _cancelFade() {
    this._fadeToken += 1;
    if (this._fadeRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._fadeRafId);
      this._fadeRafId = null;
    }
  }

  _fadeVolume(deck, targetVol, durationMs, onDone = null) {
    this._cancelFade();
    const token = this._fadeToken;
    const endVol = clampVolume(targetVol);

    if (durationMs <= 0 || typeof requestAnimationFrame !== 'function') {
      deck.volume = endVol;
      onDone?.();
      return;
    }

    const startVol = Number.isFinite(deck.volume) ? deck.volume : 0;
    const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

    const step = (now) => {
      if (token !== this._fadeToken) return;
      const t = Math.min(1, Math.max(0, (now - startTime) / durationMs));
      deck.volume = clampVolume(startVol + (endVol - startVol) * t);
      if (t < 1) {
        this._fadeRafId = requestAnimationFrame(step);
      } else {
        this._fadeRafId = null;
        onDone?.();
      }
    };

    this._fadeRafId = requestAnimationFrame(step);
  }

  _crossfadeTo(src, durationMs = 650) {
    this._cancelFade();
    const token = this._fadeToken;
    const oldDeck = this.activeDeck;
    const newDeck = this.standbyDeck;

    this._setDeckSource(newDeck, src, true);
    newDeck.volume = 0;

    const finishSwap = () => {
      if (token !== this._fadeToken) return;
      this.activeDeck = newDeck;
      this.standbyDeck = oldDeck;
      this.isPlaying = true;
      this.waitingUnlock = false;

      if (durationMs <= 0 || typeof requestAnimationFrame !== 'function') {
        newDeck.volume = this.volume;
        oldDeck.volume = 0;
        oldDeck.pause?.();
        this._syncUI();
        return;
      }

      const oldStart = Number.isFinite(oldDeck.volume) ? oldDeck.volume : this.volume;
      const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

      const step = (now) => {
        if (token !== this._fadeToken) return;
        const t = Math.min(1, Math.max(0, (now - startTime) / durationMs));
        newDeck.volume = clampVolume(this.volume * t);
        oldDeck.volume = clampVolume(oldStart * (1 - t));
        if (t < 1) {
          this._fadeRafId = requestAnimationFrame(step);
        } else {
          this._fadeRafId = null;
          oldDeck.volume = 0;
          oldDeck.pause?.();
        }
      };

      this._syncUI();
      this._fadeRafId = requestAnimationFrame(step);
    };

    let result;
    try {
      result = newDeck.play();
    } catch {
      this.isPlaying = false;
      this.waitingUnlock = true;
      this._syncUI();
      return;
    }

    if (result && typeof result.then === 'function') {
      result.then(finishSwap).catch(() => {
        this.isPlaying = false;
        this.waitingUnlock = true;
        this._syncUI();
      });
    } else {
      finishSwap();
    }
  }

  setTheme(nextTheme, { immediate = false } = {}) {
    const safeTheme = normalizeTheme(nextTheme);
    this.theme = safeTheme;
    this.isManualTrack = false;

    const targetIdx = safeTheme === 'dark' ? 1 : 0;
    if (targetIdx === this.trackIndex) {
      this._syncUI();
      return;
    }

    this.trackIndex = targetIdx;
    const targetSrc = MUSIC_TRACKS[targetIdx].src;

    if (this.isPlaying && !this.userPaused) {
      this._crossfadeTo(targetSrc, immediate ? 0 : 650);
    } else {
      this._setDeckSource(this.activeDeck, targetSrc, true);
    }
    this._syncUI();
  }

  stepTrack(delta) {
    const step = Number(delta) || 0;
    const nextIdx = (this.trackIndex + step + MUSIC_TRACKS.length) % MUSIC_TRACKS.length;
    this.trackIndex = nextIdx;
    const nextTrack = MUSIC_TRACKS[nextIdx];
    this.isManualTrack = nextTrack.theme !== this.theme;

    if (this.isPlaying) {
      this._crossfadeTo(nextTrack.src, 400);
    } else if (this.waitingUnlock && !this.userPaused) {
      this._clearUnlockListeners();
      this._startActiveDeck(300);
    } else {
      this._setDeckSource(this.activeDeck, nextTrack.src, true);
    }
    this._syncUI();
  }

  togglePlay() {
    this._clearUnlockListeners();

    if (this.isPlaying) {
      this.userPaused = true;
      this.isPlaying = false;
      writeStorage(STORAGE_PAUSED_KEY, '1');
      this._fadeVolume(this.activeDeck, 0, 200, () => {
        this.deckA.pause?.();
        this.deckB.pause?.();
      });
      this._syncUI();
      return;
    }

    this.userPaused = false;
    writeStorage(STORAGE_PAUSED_KEY, '0');
    this._startActiveDeck(260);
  }

  setVolume(nextVol) {
    const v = clampVolume(nextVol);
    this._cancelFade();
    this.standbyDeck.pause?.();
    this.standbyDeck.volume = 0;

    this.volume = v;
    if (v > 0) {
      this.lastNonZeroVolume = v;
    }
    writeStorage(STORAGE_VOLUME_KEY, String(v));
    this.activeDeck.volume = v;
    this._syncUI();
  }

  fadeOutForNavigation(durationMs = 450) {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    this._clearUnlockListeners();
    this._fadeVolume(this.activeDeck, 0, durationMs, () => {
      this.deckA.pause?.();
      this.deckB.pause?.();
    });
    this._syncUI();
  }

  setPopoverOpen(open) {
    this.popoverOpen = Boolean(open);
    if (this._els.popover) {
      this._els.popover.hidden = !this.popoverOpen;
    }
    if (this._els.toggle) {
      this._els.toggle.setAttribute('aria-expanded', String(this.popoverOpen));
      this._els.toggle.classList.toggle('is-open', this.popoverOpen);
    }
    if (this.popoverOpen) {
      this.onOpenPopover?.();
    }
  }

  _syncUI() {
    const track = MUSIC_TRACKS[this.trackIndex];
    const pct = Math.round(this.volume * 100);
    const activeVisualPlay = this.isPlaying && this.volume > 0;

    if (this._els.badge) {
      this._els.badge.textContent = this.isManualTrack ? `${track.label} · Manual` : track.label;
    }
    if (this._els.title) {
      this._els.title.textContent = track.title;
    }
    if (this._els.toggle) {
      this._els.toggle.classList.toggle('is-playing', activeVisualPlay);
      this._els.toggle.title = activeVisualPlay
        ? `Playing: ${track.title}`
        : `Ambient music: ${track.title}`;
      this._els.toggle.setAttribute(
        'aria-label',
        activeVisualPlay
          ? `Ambient music player — playing ${track.title}`
          : `Ambient music player — paused`,
      );
    }
    if (this._els.playBtn) {
      this._els.playBtn.classList.toggle('is-playing', this.isPlaying);
      this._els.playBtn.innerHTML = this.isPlaying ? SVG_PAUSE : SVG_PLAY;
      this._els.playBtn.setAttribute('aria-label', this.isPlaying ? 'Pause music' : 'Play music');
      this._els.playBtn.title = this.isPlaying ? 'Pause' : 'Play';
    }
    if (this._els.muteBtn) {
      const muted = this.volume === 0;
      this._els.muteBtn.innerHTML = muted ? SVG_VOL_OFF : SVG_VOL_ON;
      this._els.muteBtn.setAttribute('aria-label', muted ? 'Unmute music' : 'Mute music');
      this._els.muteBtn.title = muted ? 'Unmute' : 'Mute';
    }
    if (this._els.volume) {
      this._els.volume.value = String(pct);
      this._els.volume.style?.setProperty?.('--vol-pct', `${pct}%`);
    }
    if (this._els.volumeValue) {
      this._els.volumeValue.textContent = `${pct}%`;
    }
    if (this._els.statusHint) {
      this._els.statusHint.hidden = !(this.waitingUnlock && !this.isPlaying && !this.userPaused);
    }
  }
}
