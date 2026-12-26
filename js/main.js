import { CloudCurtainController } from './cloudCurtain.js';
import { PROFILE_FALLBACK, loadPortfolioData } from './cms.js';
import {
  GAME_ENTRY_PATH,
  THEME_STORAGE_KEY,
  escapeHtml,
  resolveSavedTheme,
  safeUrl,
  shouldPlayCloudEntry,
} from './helpers.js';
import { initMiyoChat } from './miyo.js';
import { SkyMusicPlayer } from './musicPlayer.js';
import { ClassicParallaxController } from './parallax.js';
import {
  renderContact,
  renderCvList,
  renderHero,
  renderProjectsSection,
  renderSkills,
  renderTimeline,
} from './render.js';
import { StormLightningController } from './stormLightning.js';

const state = {
  theme: 'light',
  activeFilter: 'all',
  openSkillFolders: new Set(),
  data: PROFILE_FALLBACK,
  email: PROFILE_FALLBACK.profile[0].email,
  toastTimer: null,
};

let cloudCurtain = null;
let stormLightning = null;
let classicParallax = null;
let musicPlayer = null;
let revealObserver = null;

function showToast(message) {
  const region = document.getElementById('toast-region');
  if (!region || !message) return;
  if (state.toastTimer) clearTimeout(state.toastTimer);
  region.innerHTML = `<div class="toast">${escapeHtml(message)}</div>`;
  state.toastTimer = setTimeout(() => {
    region.innerHTML = '';
    state.toastTimer = null;
  }, 2600);
}

function syncFavicon(isDark) {
  const fav = document.getElementById('dynamic-favicon');
  if (fav) fav.href = isDark ? 'asset/img/favicon.png' : 'asset/img/favicon-light.png';
}

function applyTheme(nextTheme, { withFlash = false } = {}) {
  const safeTheme = nextTheme === 'dark' ? 'dark' : 'light';
  const isDark = safeTheme === 'dark';
  state.theme = safeTheme;

  document.documentElement.dataset.theme = safeTheme;
  document.documentElement.classList.toggle('dark', isDark);
  syncFavicon(isDark);

  try {
    localStorage.setItem(THEME_STORAGE_KEY, safeTheme);
  } catch {
    // Ignore storage quota issues.
  }

  const footerBtn = document.getElementById('footer-theme-btn');
  const toggleBtn = document.getElementById('theme-toggle');

  if (footerBtn) footerBtn.textContent = isDark ? 'Switch to Daylight' : 'Switch to Storm';
  if (toggleBtn) {
    toggleBtn.setAttribute(
      'aria-label',
      isDark ? 'Switch to daylight white cloud theme' : 'Switch to dark storm lightning theme',
    );
  }

  stormLightning?.setTheme(safeTheme);
  musicPlayer?.setTheme(safeTheme, { immediate: !withFlash });

  if (withFlash) {
    if (isDark) stormLightning?.triggerBurst();
    const flash = document.getElementById('theme-flash');
    if (flash) {
      flash.className = `theme-flash ${isDark ? 'is-bolt' : 'is-sun'}`;
      setTimeout(() => {
        flash.className = 'theme-flash';
      }, 420);
    }
  }
}

function observeReveals() {
  const nodes = document.querySelectorAll('.reveal:not(.is-visible)');
  if (typeof IntersectionObserver !== 'function') {
    nodes.forEach((n) => n.classList.add('is-visible'));
    return;
  }
  if (!revealObserver) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -30px 0px' },
    );
  }
  nodes.forEach((n) => revealObserver.observe(n));
}

function setupScrollSpy() {
  const sections = ['skills', 'projects', 'experience', 'contact']
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  const links = document.querySelectorAll('[data-section]');
  if (!sections.length || typeof IntersectionObserver !== 'function') return;

  const spy = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const activeId = entry.target.id;
        links.forEach((link) => {
          link.classList.toggle('is-active', link.getAttribute('data-section') === activeId);
        });
      }
    },
    { rootMargin: '-32% 0px -56% 0px' },
  );
  sections.forEach((s) => spy.observe(s));
}

function openCvModal() {
  const modal = document.getElementById('cv-modal');
  if (modal) modal.hidden = false;
}

function closeCvModal() {
  const modal = document.getElementById('cv-modal');
  if (modal) modal.hidden = true;
}

function openLightbox({ src, title = '', link = '', label = 'View Project' }) {
  const box = document.getElementById('image-lightbox');
  const img = document.getElementById('lightbox-img');
  const cap = document.getElementById('lightbox-caption');
  const linkEl = document.getElementById('lightbox-link');
  if (!box || !img || !src) return;

  img.src = src;
  img.alt = title || 'Project preview';
  if (cap) cap.textContent = title || '';

  if (linkEl) {
    const safeLink = safeUrl(link);
    if (safeLink) {
      linkEl.href = safeLink;
      linkEl.textContent = label || 'View Project';
      linkEl.hidden = false;
    } else {
      linkEl.removeAttribute('href');
      linkEl.hidden = true;
    }
  }
  box.hidden = false;
}

function closeLightbox() {
  const box = document.getElementById('image-lightbox');
  const img = document.getElementById('lightbox-img');
  if (box) box.hidden = true;
  if (img) img.src = '';
}

function enterVillageGame() {
  musicPlayer?.fadeOutForNavigation(500);
  if (cloudCurtain) {
    cloudCurtain.playClose(
      state.theme,
      () => {
        window.location.href = GAME_ENTRY_PATH;
      },
      760,
    );
  } else {
    window.location.href = GAME_ENTRY_PATH;
  }
}

function renderAll(data) {
  state.data = data;
  renderHero(data);
  renderSkills(data, state);
  renderProjectsSection(data, state, {
    onEnterGame: enterVillageGame,
    onOpenLightbox: openLightbox,
    onObserve: () => {
      observeReveals();
      classicParallax?.refresh();
    },
  });
  renderTimeline('experience-list', data.experiences, { isEducation: false });
  renderTimeline('education-list', data.education, { isEducation: true });
  renderContact(data, state, {
    onOpenCv: openCvModal,
    onEnterGame: enterVillageGame,
  });
  renderCvList(data.cv);
  observeReveals();
  classicParallax?.refresh();
}

function wireControls() {
  const toggleTheme = () => {
    const next = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next, { withFlash: true });
    showToast(next === 'dark' ? 'Storm clouds activated' : 'Daylight sky activated');
  };

  document.getElementById('theme-toggle')?.addEventListener('click', toggleTheme);
  document.querySelectorAll('[data-trigger-theme]').forEach((btn) => {
    btn.addEventListener('click', toggleTheme);
  });

  window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener?.('change', (e) => {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      // Ignore storage access errors.
    }
    if (!saved) {
      applyTheme(e.matches ? 'dark' : 'light', { withFlash: false });
    }
  });

  document.querySelectorAll('[data-enter-game]').forEach((btn) => {
    btn.addEventListener('click', enterVillageGame);
  });

  const enterClassicProfile = (scrollTargetId = null) => {
    document.documentElement.dataset.view = 'classic';
    observeReveals();
    classicParallax?.activate();
    if (scrollTargetId) {
      requestAnimationFrame(() => {
        document.getElementById(scrollTargetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const enterGateView = () => {
    document.documentElement.dataset.view = 'gate';
    classicParallax?.deactivate();
    document.querySelectorAll('[data-section]').forEach((link) => {
      link.classList.remove('is-active');
    });
    const mMenu = document.getElementById('mobile-menu');
    const mBtn = document.getElementById('mobile-menu-btn');
    if (mMenu && mBtn) {
      mMenu.hidden = true;
      mBtn.setAttribute('aria-expanded', 'false');
    }
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    window.scrollTo(0, 0);
  };

  document.querySelector('.brand-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    enterGateView();
  });

  document.getElementById('classic-profile-btn')?.addEventListener('click', () => {
    enterClassicProfile(null);
  });

  document.querySelectorAll('a[data-section]').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (document.documentElement.dataset.view !== 'classic') {
        e.preventDefault();
        enterClassicProfile(link.getAttribute('data-section'));
      }
    });
  });

  const diveToGame = () => {
    const skyWorld = document.querySelector('.sky-world');
    if (skyWorld) skyWorld.classList.add('is-diving');
    setTimeout(() => enterVillageGame(), 260);
  };
  document.querySelectorAll('[data-dive-game]').forEach((el) => {
    el.addEventListener('click', diveToGame);
  });

  document.getElementById('copy-email-btn')?.addEventListener('click', async () => {
    if (!state.email) return;
    try {
      await navigator.clipboard.writeText(state.email);
      showToast('Email copied to clipboard');
    } catch {
      showToast(`Email: ${state.email}`);
    }
  });

  // Mobile menu
  const menuBtn = document.getElementById('mobile-menu-btn');
  const menu = document.getElementById('mobile-menu');
  if (menuBtn && menu) {
    menuBtn.addEventListener('click', () => {
      const nextHidden = !menu.hidden;
      if (!nextHidden) musicPlayer?.setPopoverOpen(false);
      menu.hidden = nextHidden;
      menuBtn.setAttribute('aria-expanded', String(!nextHidden));
    });
    menu.querySelectorAll('a, button').forEach((el) => {
      el.addEventListener('click', () => {
        menu.hidden = true;
        menuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Modal & lightbox close handlers
  const cvModal = document.getElementById('cv-modal');
  cvModal?.addEventListener('click', (e) => {
    if (e.target === cvModal) closeCvModal();
  });
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', closeCvModal);
  });

  const lightbox = document.getElementById('image-lightbox');
  lightbox?.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  document.querySelectorAll('[data-close-lightbox]').forEach((btn) => {
    btn.addEventListener('click', closeLightbox);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeCvModal();
      closeLightbox();
      musicPlayer?.setPopoverOpen(false);
    }
  });
}

function init() {
  const yearEl = document.getElementById('current-year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  const initialTheme = resolveSavedTheme({
    search: window.location.search,
    storage: window.localStorage,
    prefersDark: window.matchMedia?.('(prefers-color-scheme: dark)')?.matches,
  });

  const curtainRoot = document.getElementById('cloud-curtain');
  const curtainCanvas = document.getElementById('curtain-canvas');
  cloudCurtain = new CloudCurtainController({ container: curtainRoot, canvas: curtainCanvas });
  stormLightning = new StormLightningController(document.getElementById('storm-lightning-layer'));
  classicParallax = new ClassicParallaxController();
  musicPlayer = new SkyMusicPlayer({
    initialTheme,
    onOpenPopover: () => {
      const mMenu = document.getElementById('mobile-menu');
      const mBtn = document.getElementById('mobile-menu-btn');
      if (mMenu && mBtn && !mMenu.hidden) {
        mMenu.hidden = true;
        mBtn.setAttribute('aria-expanded', 'false');
      }
    },
  });

  const hashId = (window.location.hash || '').replace(/^#/, '');
  const isClassicHash = ['skills', 'projects', 'experience', 'contact'].includes(hashId);
  document.documentElement.dataset.view = isClassicHash ? 'classic' : 'gate';

  applyTheme(initialTheme, { withFlash: false });
  if (isClassicHash) {
    classicParallax.activate();
  }

  // Load cached data immediately & refresh live from Google Sheets CMS
  const syncPill = document.getElementById('sync-pill');
  if (syncPill) syncPill.hidden = false;

  const { initialData, refreshPromise } = loadPortfolioData({
    onFreshData: (fresh) => {
      renderAll(fresh);
      if (syncPill) syncPill.hidden = true;
    },
  });

  renderAll(initialData);
  wireControls();
  musicPlayer.init();
  setupScrollSpy();
  initMiyoChat();

  refreshPromise.finally(() => {
    setTimeout(() => {
      if (syncPill) syncPill.hidden = true;
    }, 500);
  });

  // Photorealistic parting cloud curtain when arriving from the village game
  if (shouldPlayCloudEntry(window.location.search)) {
    cloudCurtain.paintClosed(initialTheme);
    const spritesReady = Promise.race([
      cloudCurtain.preload(initialTheme),
      new Promise((r) => setTimeout(r, 380)),
    ]);
    const fontsReady = document.fonts?.ready
      ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 300))])
      : Promise.resolve();
    Promise.all([fontsReady, spritesReady]).then(() => {
      setTimeout(() => {
        cloudCurtain.playOpen(initialTheme, () => {
          delete document.documentElement.dataset.cloudEntry;
        });
      }, 140);
    });
  } else {
    delete document.documentElement.dataset.cloudEntry;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
