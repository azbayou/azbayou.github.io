import { SOCIAL_LINKS, PROFILE_FALLBACK } from './cms.js';
import {
  classifyProjectCategory,
  escapeHtml,
  formatCvDate,
  isTruthyFeatured,
  normalizeLineBreaks,
  resolveDriveCvLinks,
  resolveProjectImageUrl,
  safeUrl,
} from './helpers.js';

export const PROJECT_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'ai', label: 'AI & ML' },
  { id: 'data', label: 'Data Engineering' },
  { id: 'analytics', label: 'Analytics & Ops' },
];

export function renderHero(data) {
  const p = data.profile?.[0] || PROFILE_FALLBACK.profile[0];
  const nameEl = document.getElementById('hero-name');
  if (nameEl) nameEl.textContent = p.name || 'Bayu Aziz';
}

export function renderSkills(data, state) {
  const container = document.getElementById('skills-grid');
  if (!container) return;

  const grouped = new Map();
  for (const s of data.skills || []) {
    const cat = s.category || 'General';
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat).push(s.skill_name);
  }

  const entries = Array.from(grouped.entries());
  const totalSkills = entries.reduce((sum, [, list]) => sum + list.length, 0);
  const allCats = entries.map(([cat]) => cat);
  const isAllOpen = () => allCats.length > 0 && allCats.every((cat) => state.openSkillFolders.has(cat));

  container.innerHTML = `
    <div class="reveal cloud-card skills-folder-card">
      <div class="skills-folder-toolbar">
        <span class="skills-folder-summary">${entries.length} ${entries.length === 1 ? 'folder' : 'folders'} · ${totalSkills} skills</span>
        <button type="button" id="skills-toggle-all" class="skills-toggle-all">${isAllOpen() ? 'Collapse All' : 'Expand All'}</button>
      </div>
      <div class="skills-folder-list">
        ${entries
          .map(([cat, list], idx) => {
            const isOpen = state.openSkillFolders.has(cat);
            const panelId = `skill-folder-panel-${idx}`;
            return `
            <div class="skill-folder${isOpen ? ' is-open' : ''}">
              <button
                type="button"
                class="skill-folder-trigger"
                data-skill-folder="${escapeHtml(cat)}"
                aria-expanded="${isOpen}"
                aria-controls="${panelId}"
              >
                <span class="skill-folder-left">
                  <span class="skill-folder-icon" aria-hidden="true">
                    <svg class="folder-closed" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"></path>
                    </svg>
                    <svg class="folder-open" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"></path>
                    </svg>
                  </span>
                  <span class="skill-folder-title">${escapeHtml(cat)}</span>
                </span>
                <span class="skill-folder-right">
                  <span class="skill-count">${list.length} ${list.length === 1 ? 'skill' : 'skills'}</span>
                  <svg class="skill-folder-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="m6 9 6 6 6-6"></path>
                  </svg>
                </span>
              </button>
              <div id="${panelId}" class="skill-folder-panel" aria-hidden="${!isOpen}">
                <div class="skill-folder-panel-inner">
                  <div class="chip-row">
                    ${list.map((name) => `<span class="chip">${escapeHtml(name)}</span>`).join('')}
                  </div>
                </div>
              </div>
            </div>`;
          })
          .join('')}
      </div>
    </div>`;

  const toggleAllBtn = container.querySelector('#skills-toggle-all');
  const syncToggleAllLabel = () => {
    if (toggleAllBtn) toggleAllBtn.textContent = isAllOpen() ? 'Collapse All' : 'Expand All';
  };

  container.querySelectorAll('[data-skill-folder]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.getAttribute('data-skill-folder') || '';
      const folderEl = btn.closest('.skill-folder');
      const panelId = btn.getAttribute('aria-controls');
      const panelEl = panelId ? document.getElementById(panelId) : null;
      const nextOpen = !state.openSkillFolders.has(cat);

      if (nextOpen) state.openSkillFolders.add(cat);
      else state.openSkillFolders.delete(cat);

      folderEl?.classList.toggle('is-open', nextOpen);
      btn.setAttribute('aria-expanded', String(nextOpen));
      panelEl?.setAttribute('aria-hidden', String(!nextOpen));
      syncToggleAllLabel();
    });
  });

  toggleAllBtn?.addEventListener('click', () => {
    const nextOpen = !isAllOpen();
    if (nextOpen) allCats.forEach((cat) => state.openSkillFolders.add(cat));
    else state.openSkillFolders.clear();

    container.querySelectorAll('.skill-folder').forEach((folderEl) => {
      folderEl.classList.toggle('is-open', nextOpen);
      const btn = folderEl.querySelector('[data-skill-folder]');
      const panel = folderEl.querySelector('.skill-folder-panel');
      btn?.setAttribute('aria-expanded', String(nextOpen));
      panel?.setAttribute('aria-hidden', String(!nextOpen));
    });
    syncToggleAllLabel();
  });
}

function getFeaturedProjects(data) {
  const all = Array.isArray(data.projects) ? data.projects : [];
  const featured = all.filter((p) => p && typeof p === 'object' && isTruthyFeatured(p.is_featured));
  return (featured.length > 0 ? featured : all)
    .map((proj) => ({
      proj,
      title: String(proj.title ?? '').trim(),
      overview: normalizeLineBreaks(proj.overview ?? proj.description ?? '').trim(),
      cat: classifyProjectCategory(proj),
    }))
    .filter((item) => item.title || item.overview);
}

export function renderProjectsSection(data, state, { onEnterGame, onOpenLightbox, onObserve }) {
  const filtersContainer = document.getElementById('projects-filters');
  const gridContainer = document.getElementById('projects-grid');
  if (!gridContainer) return;

  const prepared = getFeaturedProjects(data);
  const counts = { all: prepared.length, ai: 0, data: 0, analytics: 0 };
  for (const item of prepared) {
    counts[item.cat] = (counts[item.cat] || 0) + 1;
  }

  if (state.activeFilter !== 'all' && !counts[state.activeFilter]) {
    state.activeFilter = 'all';
  }

  if (filtersContainer) {
    filtersContainer.innerHTML = PROJECT_FILTERS.map(
      (f) => `
      <button
        type="button"
        class="filter-tab${state.activeFilter === f.id ? ' is-active' : ''}"
        role="tab"
        aria-selected="${state.activeFilter === f.id}"
        data-filter="${f.id}"
      >
        <span>${escapeHtml(f.label)}</span>
        <span class="filter-count">${counts[f.id] || 0}</span>
      </button>`,
    ).join('');

    filtersContainer.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeFilter = btn.getAttribute('data-filter') || 'all';
        renderProjectsSection(data, state, { onEnterGame, onOpenLightbox, onObserve });
        onObserve?.();
      });
    });
  }

  const filtered =
    state.activeFilter === 'all' ? prepared : prepared.filter((item) => item.cat === state.activeFilter);

  if (filtered.length === 0) {
    gridContainer.innerHTML = `<div class="cloud-card empty-state">No projects found under this filter yet. Try switching back to All.</div>`;
    return;
  }

  gridContainer.innerHTML = filtered
    .map(({ proj, title, overview, cat }, idx) => {
      const catLabel = cat === 'ai' ? 'AI & ML' : cat === 'data' ? 'Data Engineering' : 'Analytics & Ops';
      const imgInfo = resolveProjectImageUrl(proj.image_url);
      const rawLink = String(proj.link_url ?? '').trim();
      const isGameLink = rawLink === '/profile-land/' || rawLink === './index.html';
      const linkUrl = isGameLink ? rawLink : safeUrl(rawLink);
      const linkLabel = String(proj.link_label ?? '').trim();

      const allTools = Array.isArray(proj.tools)
        ? proj.tools.map((t) => String(t ?? '').trim()).filter(Boolean)
        : String(proj.tools ?? '')
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);

      const maxVisibleTools = 6;
      const hasExtraTools = allTools.length > maxVisibleTools;
      const extraCount = allTools.length - maxVisibleTools;
      const toolsHtml =
        allTools
          .map((t, tIdx) => {
            if (tIdx >= maxVisibleTools) {
              return `<span class="chip chip-extra" hidden>${escapeHtml(t)}</span>`;
            }
            return `<span class="chip">${escapeHtml(t)}</span>`;
          })
          .join('') +
        (hasExtraTools
          ? `<button type="button" class="chip-more-btn" data-extra-count="${extraCount}" aria-expanded="false">+${extraCount} more</button>`
          : '');

      const isLongOverview = overview.length > 180 || overview.split('\n').length > 3;
      const overviewId = `proj-overview-${idx}`;

      const mediaHtml = imgInfo.primary
        ? `<div class="project-media" role="button" tabindex="0" aria-label="Zoom preview for ${escapeHtml(title)}" data-lightbox-src="${escapeHtml(imgInfo.primary)}" data-lightbox-alt="${escapeHtml(title)}" data-lightbox-link="${escapeHtml(isGameLink ? '' : linkUrl)}" data-lightbox-label="${escapeHtml(linkLabel || 'View Project')}" data-cat-label="${escapeHtml(catLabel)}">
             <img src="${escapeHtml(imgInfo.primary)}" ${imgInfo.fallback ? `data-fallback="${escapeHtml(imgInfo.fallback)}"` : ''} alt="${escapeHtml(title)}" loading="lazy" referrerpolicy="no-referrer" />
             <span class="project-zoom-badge">Zoom</span>
           </div>`
        : `<div class="project-media" role="presentation">
             <div class="project-media-placeholder">
               <span class="placeholder-code">${escapeHtml(catLabel)}</span>
               <span class="placeholder-label">${escapeHtml(title)}</span>
             </div>
           </div>`;

      let actionHtml = '';
      if (linkUrl) {
        actionHtml = isGameLink
          ? `<button type="button" class="project-link" style="background:none;border:0;padding:0;cursor:pointer;" data-enter-game>${escapeHtml(linkLabel || 'Open')} ↗</button>`
          : `<a class="project-link" href="${escapeHtml(linkUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkLabel || 'View Project')} ↗</a>`;
      } else if (linkLabel) {
        actionHtml = `<span class="project-lock">${escapeHtml(linkLabel)}</span>`;
      }

      return `
      <article class="reveal cloud-card project-card">
        ${mediaHtml}
        <div class="project-body">
          <div class="project-top">
            <h3 class="project-title">${escapeHtml(title)}</h3>
            <span class="chip chip-accent">Featured</span>
          </div>
          ${
            overview
              ? `<p id="${overviewId}" class="project-overview${isLongOverview ? ' is-clamped' : ''}">${escapeHtml(overview)}</p>
                 ${isLongOverview ? `<button type="button" class="read-more-btn" aria-expanded="false" aria-controls="${overviewId}">Read more ▾</button>` : ''}`
              : ''
          }
          ${allTools.length > 0 ? `<div class="chip-row project-tools">${toolsHtml}</div>` : ''}
          <div class="project-footer">
            <span class="skill-count">${escapeHtml(catLabel)}</span>
            ${actionHtml}
          </div>
        </div>
      </article>`;
    })
    .join('');

  // Drive thumbnail fallback -> graceful placeholder
  gridContainer.querySelectorAll('img[data-fallback]').forEach((img) => {
    img.addEventListener('error', () => {
      const fb = img.getAttribute('data-fallback');
      if (fb && img.src !== fb) {
        img.src = fb;
        img.removeAttribute('data-fallback');
        return;
      }
      const media = img.closest('.project-media');
      if (media) {
        const title = img.alt || 'Project';
        const catLabel = media.getAttribute('data-cat-label') || 'Project';
        media.removeAttribute('data-lightbox-src');
        media.removeAttribute('data-lightbox-alt');
        media.removeAttribute('data-lightbox-link');
        media.removeAttribute('data-lightbox-label');
        media.removeAttribute('role');
        media.removeAttribute('tabindex');
        media.innerHTML = `<div class="project-media-placeholder"><span class="placeholder-code">${escapeHtml(catLabel)}</span><span class="placeholder-label">${escapeHtml(title)}</span></div>`;
      }
    });
  });

  // Read more / Show less overview
  gridContainer.querySelectorAll('.read-more-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('aria-controls');
      const target = targetId ? document.getElementById(targetId) : null;
      if (!target) return;
      const clamped = target.classList.toggle('is-clamped');
      btn.setAttribute('aria-expanded', String(!clamped));
      btn.textContent = clamped ? 'Read more ▾' : 'Show less ▴';
    });
  });

  // +N more / Show less tool chips
  gridContainer.querySelectorAll('.chip-more-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wrap = btn.closest('.project-tools');
      if (!wrap) return;
      const expanded = btn.getAttribute('aria-expanded') === 'true';
      wrap.querySelectorAll('.chip-extra').forEach((pill) => {
        pill.hidden = expanded;
      });
      btn.setAttribute('aria-expanded', String(!expanded));
      const count = btn.getAttribute('data-extra-count') || '';
      btn.textContent = expanded ? `+${count} more` : 'Show less';
    });
  });

  // Lightbox triggers
  gridContainer.querySelectorAll('[data-lightbox-src]').forEach((el) => {
    const open = () => {
      const img = el.querySelector('img');
      const src = img?.currentSrc || img?.src || el.getAttribute('data-lightbox-src');
      if (!src) return;
      onOpenLightbox?.({
        src,
        title: el.getAttribute('data-lightbox-alt') || '',
        link: el.getAttribute('data-lightbox-link') || '',
        label: el.getAttribute('data-lightbox-label') || 'View Project',
      });
    };
    el.addEventListener('click', open);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });

  gridContainer.querySelectorAll('[data-enter-game]').forEach((btn) => {
    btn.addEventListener('click', () => onEnterGame?.());
  });
}

export function renderTimeline(containerId, items, { isEducation = false } = {}) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!Array.isArray(items) || items.length === 0) {
    container.innerHTML = `<div class="cloud-card timeline-item"><p class="timeline-desc">No entries loaded yet.</p></div>`;
    return;
  }

  container.innerHTML = items
    .map((item) => {
      const primaryTitle = isEducation
        ? item.education || item.role_title || 'Education'
        : item.role_title || 'Role';
      const secondaryOrg = isEducation
        ? item.education && item.role_title
          ? item.role_title
          : ''
        : item.company || '';
      return `
      <article class="reveal cloud-card timeline-item">
        <div class="timeline-head">
          <div>
            <h3 class="timeline-role">${escapeHtml(primaryTitle)}</h3>
            ${secondaryOrg ? `<div class="timeline-org">${escapeHtml(secondaryOrg)}</div>` : ''}
          </div>
          ${item.period ? `<span class="timeline-period">${escapeHtml(item.period)}</span>` : ''}
        </div>
        ${item.description ? `<p class="timeline-desc">${escapeHtml(normalizeLineBreaks(item.description))}</p>` : ''}
      </article>`;
    })
    .join('');
}

export function renderContact(data, state, { onOpenCv, onEnterGame }) {
  const p = data.profile?.[0] || PROFILE_FALLBACK.profile[0];
  state.email = p.email || '';

  const emailEl = document.getElementById('contact-email');
  if (emailEl) emailEl.textContent = state.email || 'Available via LinkedIn';

  const copyBtn = document.getElementById('copy-email-btn');
  if (copyBtn) copyBtn.hidden = !state.email;

  const linksEl = document.getElementById('contact-links');
  if (linksEl) {
    const whatsappRaw = String(p.whatsapp ?? '').replace(/[^\d+]/g, '');
    const waUrl = whatsappRaw ? `https://wa.me/${whatsappRaw.replace(/^\+/, '')}` : '';
    const links = [
      { label: 'LinkedIn', url: SOCIAL_LINKS.linkedin },
      { label: 'GitHub', url: SOCIAL_LINKS.github },
      ...(waUrl ? [{ label: 'WhatsApp', url: waUrl }] : []),
    ];
    linksEl.innerHTML = links
      .map(
        (l) =>
          `<a class="social-pill" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.label)} ↗</a>`,
      )
      .join('');
  }

  const featuresEl = document.getElementById('features-list');
  if (featuresEl) {
    const rows = [
      `<button type="button" class="feature-row" data-open-cv>
         <span>
           <span class="feature-row-title">Curriculum Vitae</span>
           <span class="feature-row-sub">View or download latest PDF versions</span>
         </span>
         <span class="feature-arrow">↗</span>
       </button>`,
    ];

    for (const f of data.features || []) {
      const fUrl = safeUrl(f.link);
      if (!fUrl || !f.features_name) continue;
      rows.push(
        `<a class="feature-row" href="${escapeHtml(fUrl)}" target="_blank" rel="noopener noreferrer">
           <span>
             <span class="feature-row-title">${escapeHtml(f.features_name)}</span>
             <span class="feature-row-sub">Interactive app</span>
           </span>
           <span class="feature-arrow">↗</span>
         </a>`,
      );
    }

    rows.push(
      `<button type="button" class="feature-row" data-enter-game>
         <span>
           <span class="feature-row-title">Bayu’s Profile Land</span>
           <span class="feature-row-sub">Descend back into the 2D village game</span>
         </span>
         <span class="feature-arrow">↓</span>
       </button>`,
    );

    featuresEl.innerHTML = rows.join('');
    featuresEl.querySelectorAll('[data-open-cv]').forEach((btn) => btn.addEventListener('click', () => onOpenCv?.()));
    featuresEl.querySelectorAll('[data-enter-game]').forEach((btn) => btn.addEventListener('click', () => onEnterGame?.()));
  }
}

export function renderCvList(cvItems) {
  const listEl = document.getElementById('cv-list');
  const countEl = document.getElementById('cv-modal-count');
  const subtitleEl = document.getElementById('cv-modal-subtitle');
  if (!listEl) return;

  const normalize = (items) =>
    (Array.isArray(items) ? items : [])
      .filter((item) => item && typeof item === 'object' && isTruthyFeatured(item.is_featured))
      .map((item) => {
        const name = String(item.cv_name ?? item.name ?? item.title ?? '').trim();
        const note = normalizeLineBreaks(item.note ?? item.description ?? '').trim();
        const releaseDate = formatCvDate(item.release_date);
        const rawLink = item['link cv'] ?? item.link_cv ?? item.link ?? item.url ?? '';
        const { viewUrl, downloadUrl } = resolveDriveCvLinks(rawLink);
        return { name, note, releaseDate, viewUrl, downloadUrl };
      })
      .filter((item) => Boolean(item.name));

  let itemsToRender = normalize(cvItems);
  if (itemsToRender.length === 0) {
    itemsToRender = normalize(PROFILE_FALLBACK.cv);
  }

  listEl.innerHTML = itemsToRender
    .map(
      ({ name, note, releaseDate, viewUrl, downloadUrl }) => `
      <article class="cv-item">
        <div class="cv-item-head">
          <div>
            <h4 class="cv-name">${escapeHtml(name)}</h4>
            ${releaseDate ? `<span class="cv-meta">${escapeHtml(releaseDate)}</span>` : ''}
          </div>
          <span class="chip chip-accent">Featured</span>
        </div>
        ${note ? `<p class="cv-note">${escapeHtml(note)}</p>` : ''}
        ${
          viewUrl
            ? `<div class="cv-actions">
                 <a class="btn-secondary btn-sm" href="${escapeHtml(viewUrl)}" target="_blank" rel="noopener noreferrer">Preview ↗</a>
                 <a class="btn-primary btn-sm" href="${escapeHtml(downloadUrl)}" target="_blank" rel="noopener noreferrer">Download</a>
               </div>`
            : ''
        }
      </article>`,
    )
    .join('');

  const total = itemsToRender.length;
  if (countEl) countEl.textContent = `${total} ${total === 1 ? 'file' : 'files'}`;
  if (subtitleEl) subtitleEl.textContent = `Google Drive Folder · ${total} ${total === 1 ? 'PDF' : 'PDFs'}`;
}
