(() => {
  'use strict';

  const api = globalThis.browser;
  if (!api) return;

  const STORAGE_PAGES = 'adCover.pages.v1';
  const STORAGE_ENABLED = 'adCover.enabled';
  const MIN_SELECTION_PX = 6;
  const MIN_COVER_PX = 24;
  const SYNC_INTERVAL_MS = 500;

  const HINT_START = 'Drag over an ad to cover it · Esc when done';
  const HINT_MORE = 'Cover added — drag to add another · Esc when done';
  const HINT_EDIT = 'Drag cover to move · handles resize · × removes · Esc';
  const HANDLE_DIRECTIONS = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

  const OVERLAY_CSS = `
    [hidden] { display: none !important; }
    .ac-ui {
      all: initial;
      position: fixed;
      inset: 0;
      display: block;
      width: 100%;
      height: 100%;
      overflow: hidden;
      pointer-events: none;
      color: #fff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 13px;
      line-height: 1.35;
      text-align: left;
    }
    .ac-ui *, .ac-ui *::before, .ac-ui *::after { box-sizing: border-box; }
    .ac-covers { position: absolute; inset: 0; pointer-events: none; }
    .ac-cover {
      position: absolute;
      display: block;
      margin: 0;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: #000;
      box-shadow: none;
      pointer-events: none;
    }
    .ac-covers.is-editing .ac-cover {
      outline: 2px solid #ff6b4a;
      outline-offset: -2px;
      pointer-events: auto;
      cursor: grab;
      touch-action: none;
    }
    .ac-covers.is-editing .ac-cover.ac-cover-active { cursor: grabbing; }
    .ac-del {
      display: none;
      position: absolute;
      z-index: 5;
      top: -34px;
      right: 0;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      margin: 0;
      padding: 0;
      border: 0;
      border-radius: 999px;
      background: #fff;
      color: #111;
      font-family: inherit;
      font-size: 18px;
      font-weight: 700;
      line-height: 1;
      cursor: pointer;
      pointer-events: auto;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.55);
    }
    .ac-covers.is-editing .ac-del { display: flex; }
    .ac-covers.is-editing .ac-cover.ac-del-below .ac-del { top: auto; bottom: -34px; }
    .ac-covers.is-editing .ac-cover.ac-del-inside .ac-del { top: 8px; right: 8px; bottom: auto; }
    .ac-del:hover { background: #ff6b4a; color: #fff; }
    .ac-del:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
    .ac-handle {
      display: none;
      position: absolute;
      z-index: 2;
      width: 12px;
      height: 12px;
      margin: 0;
      padding: 0;
      border: 2px solid #ff6b4a;
      border-radius: 3px;
      background: #fff;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.55);
      pointer-events: auto;
      touch-action: none;
    }
    .ac-covers.is-editing .ac-handle { display: block; }
    .ac-handle[data-handle="nw"],
    .ac-handle[data-handle="ne"],
    .ac-handle[data-handle="se"],
    .ac-handle[data-handle="sw"] { z-index: 4; }
    .ac-handle[data-handle="nw"] { left: -6px; top: -6px; cursor: nwse-resize; }
    .ac-handle[data-handle="n"] { left: 50%; top: -6px; margin-left: -6px; cursor: ns-resize; }
    .ac-handle[data-handle="ne"] { right: -6px; top: -6px; cursor: nesw-resize; }
    .ac-handle[data-handle="e"] { right: -6px; top: 50%; margin-top: -6px; cursor: ew-resize; }
    .ac-handle[data-handle="se"] { right: -6px; bottom: -6px; cursor: nwse-resize; }
    .ac-handle[data-handle="s"] { left: 50%; bottom: -6px; margin-left: -6px; cursor: ns-resize; }
    .ac-handle[data-handle="sw"] { left: -6px; bottom: -6px; cursor: nesw-resize; }
    .ac-handle[data-handle="w"] { left: -6px; top: 50%; margin-top: -6px; cursor: ew-resize; }
    .ac-sheet {
      position: absolute;
      inset: 0;
      z-index: 10;
      cursor: crosshair;
      pointer-events: auto;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
      background: transparent;
    }
    .ac-preview {
      position: absolute;
      z-index: 1;
      margin: 0;
      background: rgba(0, 0, 0, 0.74);
      border: 2px solid #fff;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.9), inset 0 0 0 1px rgba(0, 0, 0, 0.45);
      pointer-events: none;
    }
    .ac-edit-shield {
      position: absolute;
      inset: 0;
      z-index: 15;
      display: block;
      margin: 0;
      padding: 0;
      border: 0;
      background: transparent;
      pointer-events: auto;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
    }
    .ac-bar {
      position: absolute;
      z-index: 20;
      top: 16px;
      left: 50%;
      display: flex;
      align-items: center;
      gap: 12px;
      max-width: calc(100vw - 28px);
      margin: 0;
      padding: 7px 8px 7px 15px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 999px;
      background: rgba(17, 18, 22, 0.96);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
      color: #fff;
      pointer-events: none;
      transform: translateX(-50%);
    }
    .ac-bar-text {
      display: block;
      min-width: 0;
      overflow: hidden;
      font-size: 13px;
      font-weight: 500;
      line-height: 1.2;
      letter-spacing: 0.005em;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .ac-done {
      display: inline-flex;
      flex: 0 0 auto;
      align-items: center;
      justify-content: center;
      min-height: 28px;
      margin: 0;
      padding: 0 13px;
      border: 0;
      border-radius: 999px;
      background: #fff;
      color: #111;
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      line-height: 1;
      cursor: pointer;
      pointer-events: auto;
    }
    .ac-done:hover { background: #ffd7ce; }
    .ac-done:focus-visible { outline: 2px solid #ff8f78; outline-offset: 2px; }
  `;

  let host = null;
  let shadow = null;
  let ui = null;
  let coversEl = null;
  let sheetEl = null;
  let previewEl = null;
  let shieldEl = null;
  let barEl = null;
  let barTextEl = null;
  let barDoneEl = null;

  let currentKey = computePageKey(location.href);
  let lastHref = location.href;
  let loadedKey = null;
  let covers = [];
  let enabled = true;
  let selectionMode = false;
  let editMode = false;
  let selectHintText = HINT_START;
  let drag = null;
  let editDrag = null;
  let coverNodes = new Map();
  let resizeObserver = null;
  let observedVideo = null;
  let rafId = null;
  let initDone = false;
  let urlLoadSeq = 0;
  let saveChain = Promise.resolve();
  let ready;
  let swallowedPointerId = null;
  let swallowClick = false;
  let cursorTarget = null;
  let previousCursorValue = '';
  let previousCursorPriority = '';

  // ---------------------------------------------------------------------------
  // Helpers and geometry
  // ---------------------------------------------------------------------------

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function clamp01(n) {
    return clamp(n, 0, 1);
  }

  function round6(n) {
    return Number(n.toFixed(6));
  }

  function makeId() {
    try {
      if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
        return globalThis.crypto.randomUUID();
      }
    } catch {
      // Fall through to the manual id below.
    }
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  function computePageKey(href) {
    try {
      const url = new URL(href);
      let path = url.pathname || '/';
      if (path.length > 1) path = path.replace(/\/+$/, '');
      if (/(^|\.)youtube\.com$/i.test(url.hostname) && path === '/watch') {
        const videoId = url.searchParams.get('v') || '';
        return `${url.origin}/watch?v=${videoId}`;
      }
      return url.origin + path;
    } catch {
      return String(href);
    }
  }

  function formatPageLabel(href) {
    try {
      const url = new URL(href);
      const hostName = url.hostname.replace(/^www\./i, '');
      let path = url.pathname || '/';
      if (path.length > 1) path = path.replace(/\/+$/, '');
      if (/(^|\.)youtube\.com$/i.test(url.hostname) && path === '/watch') {
        const videoId = url.searchParams.get('v');
        return hostName + path + (videoId ? '?v=' + videoId : '');
      }
      return hostName + path;
    } catch {
      return 'this page';
    }
  }

  function viewportRect() {
    return {
      left: 0,
      top: 0,
      width: Math.max(0, window.innerWidth),
      height: Math.max(0, window.innerHeight),
    };
  }

  function intersectRect(a, b) {
    const left = Math.max(a.left, b.left);
    const top = Math.max(a.top, b.top);
    const right = Math.min(a.left + a.width, b.left + b.width);
    const bottom = Math.min(a.top + a.height, b.top + b.height);
    return {
      left,
      top,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top),
    };
  }

  function parseObjectPositionFraction(value, axis) {
    const tokens = String(value || '').trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return 0.5;
    const token = axis === 'x' ? tokens[0] : (tokens[1] || tokens[0]);
    if (!token || token === 'center') return 0.5;
    if (axis === 'x') {
      if (token === 'left') return 0;
      if (token === 'right') return 1;
    } else {
      if (token === 'top') return 0;
      if (token === 'bottom') return 1;
    }
    if (token.endsWith('%')) {
      const value = parseFloat(token);
      if (Number.isFinite(value)) return clamp01(value / 100);
    }
    return 0.5;
  }

  function getVideoContentRect(video) {
    const rect = video.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return rect;

    const videoWidth = video.videoWidth || 0;
    const videoHeight = video.videoHeight || 0;
    if (!videoWidth || !videoHeight) return rect;

    let style;
    try {
      style = getComputedStyle(video);
    } catch {
      return rect;
    }

    const fit = style.objectFit || '';
    if (fit !== 'contain' && fit !== 'scale-down') return rect;

    let scale = Math.min(rect.width / videoWidth, rect.height / videoHeight);
    if (fit === 'scale-down') scale = Math.min(scale, 1);

    const contentWidth = videoWidth * scale;
    const contentHeight = videoHeight * scale;
    const fx = parseObjectPositionFraction(style.objectPosition, 'x');
    const fy = parseObjectPositionFraction(style.objectPosition, 'y');

    return {
      left: rect.left + (rect.width - contentWidth) * fx,
      top: rect.top + (rect.height - contentHeight) * fy,
      width: contentWidth,
      height: contentHeight,
    };
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;

    let rect;
    try {
      rect = el.getBoundingClientRect();
    } catch {
      return false;
    }
    if (rect.width < 8 || rect.height < 8) return false;

    let style;
    try {
      style = getComputedStyle(el);
    } catch {
      return false;
    }
    if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') {
      return false;
    }
    if (parseFloat(style.opacity) === 0) return false;

    const visibleWidth = Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0);
    const visibleHeight = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
    return visibleWidth > 8 && visibleHeight > 8;
  }

  function getVisibleVideos() {
    let nodes = [];
    const fullscreenElement = document.fullscreenElement;

    if (fullscreenElement) {
      if (fullscreenElement.tagName === 'VIDEO') {
        nodes = [fullscreenElement];
      } else {
        try {
          nodes = Array.from(fullscreenElement.querySelectorAll('video'));
        } catch {
          nodes = [];
        }
        if (!nodes.length) nodes = Array.from(document.querySelectorAll('video'));
      }
    } else {
      nodes = Array.from(document.querySelectorAll('video'));
    }

    const result = [];
    for (const video of nodes) {
      if (!isElementVisible(video)) continue;
      const rect = getVideoContentRect(video);
      if (rect.width <= 0 || rect.height <= 0) continue;
      result.push({ video, rect });
    }
    return result;
  }

  function getPrimaryVideoEntry() {
    const entries = getVisibleVideos();
    if (!entries.length) return null;

    let best = entries[0];
    let bestArea = -1;
    for (const entry of entries) {
      const area = entry.rect.width * entry.rect.height;
      if (area > bestArea) {
        best = entry;
        bestArea = area;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------------------
  // Storage and cover state
  // ---------------------------------------------------------------------------

  function sanitizeCovers(raw) {
    if (!Array.isArray(raw)) return [];
    const result = [];

    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const x = Number(item.x);
      const y = Number(item.y);
      const w = Number(item.w);
      const h = Number(item.h);
      if (![x, y, w, h].every(Number.isFinite)) continue;
      if (w <= 0 || h <= 0) continue;

      const cx = clamp01(x);
      const cy = clamp01(y);
      const cw = Math.min(w, 1 - cx);
      const ch = Math.min(h, 1 - cy);
      if (cw <= 0 || ch <= 0) continue;

      result.push({
        id: typeof item.id === 'string' && item.id ? item.id : makeId(),
        anchor: item.anchor === 'viewport' ? 'viewport' : 'video',
        x: cx,
        y: cy,
        w: cw,
        h: ch,
      });
    }
    return result;
  }

  function snapshotCovers() {
    return covers.map((cover) => ({
      id: cover.id,
      anchor: cover.anchor,
      x: cover.x,
      y: cover.y,
      w: cover.w,
      h: cover.h,
    }));
  }

  async function saveCoversForKey(key, list) {
    const data = await api.storage.local.get(STORAGE_PAGES);
    const stored = data && data[STORAGE_PAGES];
    const pages = Object.assign(
      {},
      stored && typeof stored === 'object' ? stored : {}
    );
    if (list.length) {
      pages[key] = list;
    } else {
      delete pages[key];
    }
    await api.storage.local.set({ [STORAGE_PAGES]: pages });
  }

  function persistCovers() {
    const key = currentKey;
    const list = snapshotCovers();
    saveChain = saveChain
      .then(() => saveCoversForKey(key, list))
      .catch(() => {});
    return saveChain;
  }

  async function setEnabled(next) {
    enabled = !!next;
    updateOverlay();
    try {
      await api.storage.local.set({ [STORAGE_ENABLED]: enabled });
    } catch {
      // Keep the in-page state even if storage is unavailable.
    }
  }

  async function loadPage(key) {
    const seq = ++urlLoadSeq;
    currentKey = key;
    loadedKey = null;

    if (selectionMode || editMode || editDrag) {
      cancelEditDrag();
      cancelDrag();
      selectionMode = false;
      editMode = false;
      restoreFullscreenCursor();
    }

    covers = [];
    if (host) {
      render();
      updateOverlay();
    }

    let raw = null;
    try {
      const data = await api.storage.local.get(STORAGE_PAGES);
      const pages = data && data[STORAGE_PAGES];
      raw = pages && typeof pages === 'object' ? pages[key] : null;
    } catch {
      raw = null;
    }

    if (seq !== urlLoadSeq) return;

    covers = sanitizeCovers(raw);
    loadedKey = key;
    updateOverlay();
    scheduleRender();
  }

  async function ensureCurrentPage() {
    const key = computePageKey(location.href);
    if (key !== currentKey || loadedKey !== key) {
      await loadPage(key);
    }
  }

  function addCoverFromSelection(raw) {
    const candidates = getVisibleVideos();
    let anchor = 'viewport';
    let anchorRect = viewportRect();
    let bestArea = 0;

    for (const candidate of candidates) {
      const overlap = intersectRect(raw, candidate.rect);
      const area = overlap.width * overlap.height;
      if (area > bestArea) {
        bestArea = area;
        anchor = 'video';
        anchorRect = candidate.rect;
      }
    }

    const clipped = intersectRect(raw, anchorRect);
    if (clipped.width < MIN_SELECTION_PX || clipped.height < MIN_SELECTION_PX) {
      return false;
    }
    if (!(anchorRect.width > 0 && anchorRect.height > 0)) return false;

    let x = clamp01((clipped.left - anchorRect.left) / anchorRect.width);
    let y = clamp01((clipped.top - anchorRect.top) / anchorRect.height);
    let w = clamp01(clipped.width / anchorRect.width);
    let h = clamp01(clipped.height / anchorRect.height);
    w = Math.min(w, 1 - x);
    h = Math.min(h, 1 - y);
    if (!(w > 0 && h > 0)) return false;

    x = round6(x);
    y = round6(y);
    w = Math.min(round6(w), round6(1 - x));
    h = Math.min(round6(h), round6(1 - y));
    if (!(w > 0 && h > 0)) return false;

    covers.push({ id: makeId(), anchor, x, y, w, h });

    if (!enabled) {
      enabled = true;
      api.storage.local.set({ [STORAGE_ENABLED]: true }).catch(() => {});
    }

    persistCovers();
    updateOverlay();
    render();
    return true;
  }

  function applyCovers(rawCovers) {
    const cleaned = sanitizeCovers(rawCovers);
    if (!cleaned.length) return false;

    cancelEditDrag();
    cancelDrag();
    selectionMode = false;
    editMode = false;
    restoreFullscreenCursor();

    covers = cleaned.map((cover) => ({ ...cover, id: makeId() }));

    if (!enabled) {
      enabled = true;
      api.storage.local.set({ [STORAGE_ENABLED]: true }).catch(() => {});
    }

    persistCovers();
    updateOverlay();
    render();
    return true;
  }

  function removeCover(id) {
    const index = covers.findIndex((cover) => cover.id === id);
    if (index === -1) return;

    if (editDrag && editDrag.id === id) cancelEditDrag();
    covers.splice(index, 1);
    persistCovers();
    if (editMode && covers.length === 0) {
      editMode = false;
      restoreFullscreenCursor();
    }
    updateOverlay();
    render();
  }

  function clearCovers() {
    if (!covers.length && !selectionMode && !editMode && !editDrag) return;

    cancelEditDrag();
    cancelDrag();
    covers = [];
    selectionMode = false;
    editMode = false;
    restoreFullscreenCursor();
    persistCovers();
    updateOverlay();
    render();
  }

  // ---------------------------------------------------------------------------
  // Overlay UI (shadow DOM inside a manual popover, so it sits above fullscreen)
  // ---------------------------------------------------------------------------

  function ensureUI() {
    if (host && host.isConnected) return;
    if (host && !host.isConnected) {
      host = null;
      shadow = null;
      ui = null;
      coversEl = null;
      sheetEl = null;
      previewEl = null;
      shieldEl = null;
      barEl = null;
      barTextEl = null;
      barDoneEl = null;
      drag = null;
      editDrag = null;
      coverNodes = new Map();
    }

    host = document.createElement('div');
    host.setAttribute('popover', 'manual');
    host.setAttribute('data-ad-cover-root', '');

    const hostStyles = {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      'min-width': '0',
      'min-height': '0',
      'max-width': 'none',
      'max-height': 'none',
      margin: '0',
      padding: '0',
      border: '0',
      background: 'transparent',
      overflow: 'visible',
      'pointer-events': 'none',
      'box-sizing': 'border-box',
      'z-index': '2147483647',
      transform: 'none',
      filter: 'none',
      opacity: '1',
      visibility: 'visible',
      animation: 'none',
      transition: 'none',
    };
    for (const [name, value] of Object.entries(hostStyles)) {
      host.style.setProperty(name, value, 'important');
    }

    shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = OVERLAY_CSS;

    ui = document.createElement('div');
    ui.className = 'ac-ui';

    coversEl = document.createElement('div');
    coversEl.className = 'ac-covers';

    sheetEl = document.createElement('div');
    sheetEl.className = 'ac-sheet';
    sheetEl.hidden = true;

    previewEl = document.createElement('div');
    previewEl.className = 'ac-preview';
    previewEl.hidden = true;
    sheetEl.appendChild(previewEl);

    shieldEl = document.createElement('div');
    shieldEl.className = 'ac-edit-shield';
    shieldEl.hidden = true;

    barEl = document.createElement('div');
    barEl.className = 'ac-bar';
    barEl.hidden = true;

    barTextEl = document.createElement('span');
    barTextEl.className = 'ac-bar-text';

    barDoneEl = document.createElement('button');
    barDoneEl.type = 'button';
    barDoneEl.className = 'ac-done';
    barDoneEl.textContent = 'Done';

    barEl.append(barTextEl, barDoneEl);
    ui.append(coversEl, sheetEl, shieldEl, barEl);
    shadow.append(style, ui);

    barDoneEl.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      finishModes();
    });
    barEl.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    barEl.addEventListener('click', (event) => {
      event.stopPropagation();
    });

    coversEl.addEventListener('pointerdown', onCoverPointerDown);
    coversEl.addEventListener('click', onCoversClick);

    (document.documentElement || document.body).appendChild(host);
  }

  function findClassInPath(event, classNames) {
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    for (const node of path) {
      if (!node || !node.classList) continue;
      for (const className of classNames) {
        if (node.classList.contains(className)) return node;
      }
    }
    return null;
  }

  function findDeleteButton(event) {
    return findClassInPath(event, ['ac-del']);
  }

  function onCoverPointerDown(event) {
    if (!editMode || event.button !== 0) return;
    if (findDeleteButton(event)) {
      event.stopPropagation();
      return;
    }
    const handleEl = findClassInPath(event, ['ac-handle']);
    const coverEl = findClassInPath(event, ['ac-cover']);
    if (!coverEl) return;

    event.preventDefault();
    event.stopPropagation();
    const id = coverEl.dataset.id || '';
    if (handleEl) {
      startEditDrag(event, id, 'resize', handleEl.dataset.handle || null);
    } else {
      startEditDrag(event, id, 'move', null);
    }
  }

  function onCoversClick(event) {
    const button = findDeleteButton(event);
    if (button) {
      event.preventDefault();
      event.stopPropagation();
      removeCover(button.dataset.id || '');
      return;
    }
    if (editMode) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function pathHasClass(event, classNames) {
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    for (const node of path) {
      if (!node || !node.classList) continue;
      for (const className of classNames) {
        if (node.classList.contains(className)) return true;
      }
    }
    return false;
  }

  function isPopoverOpen() {
    if (!host) return false;
    try {
      return host.matches(':popover-open');
    } catch {
      return false;
    }
  }

  // When an element is fullscreen, Firefox paints top-layer popovers above it but
  // only hit-tests inside the fullscreen element's subtree. Moving our host into
  // the fullscreen element (when it is a normal container, not a <video> itself)
  // keeps the selection sheet and buttons clickable there. For fullscreen
  // <video> elements we keep the popover at the document root for painting and
  // handle input globally / by coordinates.
  function overlayParent() {
    const fullscreenElement = document.fullscreenElement;
    if (
      fullscreenElement &&
      fullscreenElement !== host &&
      fullscreenElement.tagName !== 'VIDEO' &&
      fullscreenElement.tagName !== 'AUDIO' &&
      fullscreenElement.namespaceURI === 'http://www.w3.org/1999/xhtml' &&
      !host.contains(fullscreenElement)
    ) {
      return fullscreenElement;
    }
    return document.documentElement || document.body;
  }

  function mountOverlayHost() {
    if (!host) return;
    const target = overlayParent();
    if (!target || host.parentNode === target) return;

    const wasOpen = isPopoverOpen();
    if (wasOpen) {
      try {
        host.hidePopover();
      } catch {
        // Ignore.
      }
    }
    try {
      target.appendChild(host);
    } catch {
      return;
    }
    if (wasOpen) {
      try {
        host.showPopover();
      } catch {
        // Ignore.
      }
    }
    updateOverlayUI();
  }

  function isOverlayHitTestable() {
    const fullscreenElement = document.fullscreenElement;
    if (!host || !host.isConnected) return false;
    if (!fullscreenElement) return true;
    return host.parentNode === fullscreenElement;
  }

  function pointInRect(x, y, rect) {
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      x >= rect.left &&
      x <= rect.right &&
      y >= rect.top &&
      y <= rect.bottom
    );
  }

  function hitTestOverlayControl(event) {
    if (isOverlayHitTestable()) return null;
    const x = event.clientX;
    const y = event.clientY;

    if (barDoneEl && barEl && !barEl.hidden) {
      const rect = barDoneEl.getBoundingClientRect();
      if (pointInRect(x, y, rect)) return { type: 'done' };
    }

    if (editMode) {
      const entries = Array.from(coverNodes.entries()).reverse();
      for (const [id, node] of entries) {
        if (node.style.visibility === 'hidden') continue;

        const button = node.querySelector('.ac-del');
        if (button) {
          const rect = button.getBoundingClientRect();
          if (pointInRect(x, y, rect)) return { type: 'delete', id };
        }

        const handles = node.querySelectorAll('.ac-handle');
        for (const handleEl of handles) {
          const rect = handleEl.getBoundingClientRect();
          if (pointInRect(x, y, rect)) {
            return { type: 'handle', id, handle: handleEl.dataset.handle || null };
          }
        }

        const rect = node.getBoundingClientRect();
        if (pointInRect(x, y, rect)) return { type: 'cover', id };
      }
    }
    return null;
  }

  function overlayNeeded() {
    return selectionMode || editMode || (enabled && covers.length > 0);
  }

  function updateOverlayUI() {
    if (!ui) return;
    sheetEl.hidden = !selectionMode;
    barEl.hidden = !(selectionMode || editMode);
    barTextEl.textContent = selectionMode ? selectHintText : HINT_EDIT;
    previewEl.hidden = !drag;
    if (shieldEl) shieldEl.hidden = !editDrag;
    coversEl.classList.toggle('is-editing', editMode);
  }

  function updateOverlay() {
    const needed = overlayNeeded();

    if (!needed) {
      if (host && isPopoverOpen()) {
        try {
          host.hidePopover();
        } catch {
          // Ignore.
        }
      }
      if (host) updateOverlayUI();
      return;
    }

    ensureUI();
    mountOverlayHost();

    if (!isPopoverOpen()) {
      try {
        host.showPopover();
      } catch {
        // If the popover cannot open, leave page untouched rather than throwing.
      }
    }

    updateOverlayUI();
    scheduleRender();
  }

  function raiseOverlay() {
    if (!overlayNeeded()) {
      if (host) mountOverlayHost();
      return;
    }

    ensureUI();
    if (!host) return;

    if (host.parentNode !== overlayParent()) {
      mountOverlayHost();
    } else {
      if (isPopoverOpen()) {
        try {
          host.hidePopover();
        } catch {
          // Ignore.
        }
      }
      try {
        host.showPopover();
      } catch {
        // Ignore.
      }
    }
    updateOverlayUI();
  }

  function syncCoverNodes() {
    if (!coversEl) return;

    const ids = new Set(covers.map((cover) => cover.id));
    for (const [id, node] of coverNodes) {
      if (!ids.has(id)) {
        node.remove();
        coverNodes.delete(id);
      }
    }

    for (const cover of covers) {
      if (coverNodes.has(cover.id)) continue;

      const node = document.createElement('div');
      node.className = 'ac-cover';
      node.dataset.id = cover.id;

      for (const direction of HANDLE_DIRECTIONS) {
        const handle = document.createElement('span');
        handle.className = 'ac-handle ac-handle-' + direction;
        handle.dataset.handle = direction;
        node.appendChild(handle);
      }

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ac-del';
      button.dataset.id = cover.id;
      button.title = 'Remove cover';
      button.setAttribute('aria-label', 'Remove cover');
      button.textContent = '×';

      node.appendChild(button);
      coversEl.appendChild(node);
      coverNodes.set(cover.id, node);
    }
  }

  function setObservedVideo(video) {
    if (video === observedVideo) return;
    observedVideo = video;
    if (!resizeObserver) return;

    resizeObserver.disconnect();
    if (!video) return;
    try {
      resizeObserver.observe(video);
    } catch {
      // Ignore.
    }
    if (video.parentElement) {
      try {
        resizeObserver.observe(video.parentElement);
      } catch {
        // Ignore.
      }
    }
  }

  function render() {
    if (!host || !coversEl) return;

    syncCoverNodes();

    const videoEntry = getPrimaryVideoEntry();
    setObservedVideo(videoEntry ? videoEntry.video : null);
    const videoRect = videoEntry ? videoEntry.rect : null;
    const viewport = viewportRect();

    for (const cover of covers) {
      const node = coverNodes.get(cover.id);
      if (!node) continue;

      const anchorRect = cover.anchor === 'video' ? videoRect : viewport;
      if (!anchorRect || anchorRect.width <= 0 || anchorRect.height <= 0) {
        if (node.style.visibility !== 'hidden') node.style.visibility = 'hidden';
        continue;
      }

      const left = anchorRect.left + cover.x * anchorRect.width;
      const top = anchorRect.top + cover.y * anchorRect.height;
      const width = cover.w * anchorRect.width;
      const height = cover.h * anchorRect.height;

      // Keep the delete button outside the cover, above it or (near the top
      // edge of the viewport) below it. Fall back to inside only when the cover
      // spans nearly the entire viewport height.
      const nearTop = top < 42;
      const roomBelow = top + height <= window.innerHeight - 42;
      const delBelow = nearTop && roomBelow;
      const delInside = nearTop && !roomBelow;
      if (node.classList.contains('ac-del-below') !== delBelow) {
        node.classList.toggle('ac-del-below', delBelow);
      }
      if (node.classList.contains('ac-del-inside') !== delInside) {
        node.classList.toggle('ac-del-inside', delInside);
      }

      const geometry = `${left.toFixed(2)},${top.toFixed(2)},${width.toFixed(2)},${height.toFixed(2)}`;

      if (node.acGeometry === geometry) continue;
      node.acGeometry = geometry;

      if (node.style.visibility === 'hidden') node.style.visibility = 'visible';
      node.style.left = `${left.toFixed(2)}px`;
      node.style.top = `${top.toFixed(2)}px`;
      node.style.width = `${width.toFixed(2)}px`;
      node.style.height = `${height.toFixed(2)}px`;
    }
  }

  function scheduleRender() {
    if (rafId != null) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      render();
    });
  }

  // ---------------------------------------------------------------------------
  // Modes: selection and edit
  // ---------------------------------------------------------------------------

  function restoreFullscreenCursor() {
    if (!cursorTarget) return;
    try {
      if (previousCursorValue) {
        cursorTarget.style.setProperty('cursor', previousCursorValue, previousCursorPriority);
      } else {
        cursorTarget.style.removeProperty('cursor');
      }
    } catch {
      // The target may have been removed from the document.
    }
    cursorTarget = null;
    previousCursorValue = '';
    previousCursorPriority = '';
  }

  function setFullscreenCursor(cursor) {
    const fullscreenElement = document.fullscreenElement;
    if (!fullscreenElement) {
      restoreFullscreenCursor();
      return;
    }
    if (!cursor) {
      if (cursorTarget === fullscreenElement) restoreFullscreenCursor();
      return;
    }
    if (cursorTarget && cursorTarget !== fullscreenElement) restoreFullscreenCursor();
    if (!cursorTarget) {
      cursorTarget = fullscreenElement;
      previousCursorValue = fullscreenElement.style.getPropertyValue('cursor');
      previousCursorPriority = fullscreenElement.style.getPropertyPriority('cursor');
    }
    try {
      cursorTarget.style.setProperty('cursor', cursor, 'important');
    } catch {
      // Cursor styling is cosmetic.
    }
  }

  function applySelectionCursor() {
    if (!selectionMode) return;
    setFullscreenCursor('crosshair');
  }

  function cursorForHandle(handle) {
    switch (handle) {
      case 'nw':
      case 'se':
        return 'nwse-resize';
      case 'ne':
      case 'sw':
        return 'nesw-resize';
      case 'n':
      case 's':
        return 'ns-resize';
      case 'e':
      case 'w':
        return 'ew-resize';
      default:
        return 'default';
    }
  }

  function getAnchorRectForCover(cover) {
    if (cover.anchor === 'viewport') return viewportRect();
    const entry = getPrimaryVideoEntry();
    return entry ? entry.rect : null;
  }

  function editFallbackCursorAt(event) {
    const control = hitTestOverlayControl(event);
    if (!control) return null;
    if (control.type === 'done' || control.type === 'delete') return 'pointer';
    if (control.type === 'cover') return 'grab';
    if (control.type === 'handle') return cursorForHandle(control.handle);
    return null;
  }

  function startEditDrag(event, id, mode, handle) {
    if (!editMode || event.button !== 0 || editDrag) return;
    const cover = covers.find((item) => item.id === id);
    if (!cover) return;

    const anchorRect = getAnchorRectForCover(cover);
    if (!anchorRect || anchorRect.width <= 0 || anchorRect.height <= 0) return;

    event.preventDefault();
    event.stopPropagation();

    const start = { x: cover.x, y: cover.y, w: cover.w, h: cover.h };
    editDrag = {
      pointerId: event.pointerId,
      id,
      mode,
      handle,
      startX: event.clientX,
      startY: event.clientY,
      anchorRect: {
        left: anchorRect.left,
        top: anchorRect.top,
        width: anchorRect.width,
        height: anchorRect.height,
      },
      start,
      minW: Math.min(1, Math.min(MIN_COVER_PX / anchorRect.width, start.w)),
      minH: Math.min(1, Math.min(MIN_COVER_PX / anchorRect.height, start.h)),
    };

    swallowClick = true;
    const node = coverNodes.get(id);
    if (node) node.classList.add('ac-cover-active');

    const cursor = editDrag.mode === 'move' ? 'grabbing' : cursorForHandle(editDrag.handle);
    if (shieldEl) {
      shieldEl.style.cursor = cursor;
      shieldEl.hidden = false;
      if (typeof shieldEl.setPointerCapture === 'function') {
        try {
          shieldEl.setPointerCapture(event.pointerId);
        } catch {
          // Window listeners still receive pointer events.
        }
      }
    }
    if (!isOverlayHitTestable()) setFullscreenCursor(cursor);
  }

  function applyEditDragGeometry(event) {
    if (!editDrag) return;
    const cover = covers.find((item) => item.id === editDrag.id);
    if (!cover) return;

    const dx = (event.clientX - editDrag.startX) / editDrag.anchorRect.width;
    const dy = (event.clientY - editDrag.startY) / editDrag.anchorRect.height;
    const start = editDrag.start;
    let x = start.x;
    let y = start.y;
    let w = start.w;
    let h = start.h;

    if (editDrag.mode === 'move') {
      x = clamp(start.x + dx, 0, 1 - start.w);
      y = clamp(start.y + dy, 0, 1 - start.h);
    } else {
      const handle = editDrag.handle || '';
      let left = start.x;
      let top = start.y;
      let right = start.x + start.w;
      let bottom = start.y + start.h;

      if (handle.includes('w')) left = clamp(left + dx, 0, right - editDrag.minW);
      if (handle.includes('e')) right = clamp(right + dx, left + editDrag.minW, 1);
      if (handle.includes('n')) top = clamp(top + dy, 0, bottom - editDrag.minH);
      if (handle.includes('s')) bottom = clamp(bottom + dy, top + editDrag.minH, 1);

      x = left;
      y = top;
      w = right - left;
      h = bottom - top;
    }

    x = round6(clamp01(x));
    y = round6(clamp01(y));
    w = Math.min(round6(Math.max(0, w)), round6(Math.max(0, 1 - x)));
    h = Math.min(round6(Math.max(0, h)), round6(Math.max(0, 1 - y)));
    if (!(w > 0 && h > 0)) return;

    if (cover.x === x && cover.y === y && cover.w === w && cover.h === h) return;
    cover.x = x;
    cover.y = y;
    cover.w = w;
    cover.h = h;
    render();
  }

  function finishEditDrag(commit) {
    if (!editDrag) return;
    const state = editDrag;
    editDrag = null;

    if (shieldEl) {
      try {
        if (
          typeof shieldEl.hasPointerCapture === 'function' &&
          shieldEl.hasPointerCapture(state.pointerId)
        ) {
          shieldEl.releasePointerCapture(state.pointerId);
        }
      } catch {
        // Pointer capture may already be gone.
      }
      shieldEl.hidden = true;
    }

    const node = coverNodes.get(state.id);
    if (node) node.classList.remove('ac-cover-active');

    const cover = covers.find((item) => item.id === state.id);
    if (!commit && cover) {
      cover.x = state.start.x;
      cover.y = state.start.y;
      cover.w = state.start.w;
      cover.h = state.start.h;
    }

    render();

    if (commit && cover) {
      const changed =
        cover.x !== state.start.x ||
        cover.y !== state.start.y ||
        cover.w !== state.start.w ||
        cover.h !== state.start.h;
      if (changed) persistCovers();
    }

    if (!selectionMode) setFullscreenCursor(null);
    scheduleRender();
  }

  function cancelEditDrag() {
    if (!editDrag) return;
    finishEditDrag(false);
  }

  function startSelection() {
    cancelEditDrag();
    selectionMode = true;
    editMode = false;
    selectHintText = HINT_START;
    cancelDrag();
    applySelectionCursor();
    updateOverlay();
  }

  function toggleEdit() {
    if (editMode) {
      editMode = false;
      cancelEditDrag();
      restoreFullscreenCursor();
      cancelDrag();
      updateOverlay();
      return;
    }
    if (covers.length === 0) {
      updateOverlay();
      return;
    }
    selectionMode = false;
    restoreFullscreenCursor();
    editMode = true;
    cancelDrag();
    updateOverlay();
  }

  function finishModes() {
    if (!selectionMode && !editMode) return;
    selectionMode = false;
    editMode = false;
    cancelEditDrag();
    restoreFullscreenCursor();
    cancelDrag();
    updateOverlay();
  }

  function cancelDrag() {
    if (drag && sheetEl) {
      try {
        if (typeof sheetEl.hasPointerCapture === 'function' && sheetEl.hasPointerCapture(drag.pointerId)) {
          sheetEl.releasePointerCapture(drag.pointerId);
        }
      } catch {
        // Pointer capture may already be gone.
      }
    }
    drag = null;
    if (previewEl) previewEl.hidden = true;
  }

  function updatePreview(clientX, clientY) {
    if (!drag || !previewEl) return;
    const left = Math.min(drag.startX, clientX);
    const top = Math.min(drag.startY, clientY);
    const width = Math.abs(clientX - drag.startX);
    const height = Math.abs(clientY - drag.startY);
    previewEl.style.left = `${left}px`;
    previewEl.style.top = `${top}px`;
    previewEl.style.width = `${width}px`;
    previewEl.style.height = `${height}px`;
  }

  function onWindowPointerDown(event) {
    swallowClick = false;

    if (!selectionMode && !editMode) return;
    if (editDrag) {
      // A new press means the previous drag's release was missed (for example
      // the pointer was released outside the window). Cancel it rather than
      // leaving a stale drag/shield behind.
      cancelEditDrag();
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (!drag && !isOverlayHitTestable()) {
      const control = hitTestOverlayControl(event);
      if (control) {
        if (control.type === 'done' || control.type === 'delete') {
          event.preventDefault();
          event.stopPropagation();
          swallowedPointerId = event.pointerId;
          swallowClick = true;
          if (control.type === 'done') {
            finishModes();
          } else {
            removeCover(control.id);
          }
          return;
        }
        if (control.type === 'cover' || control.type === 'handle') {
          startEditDrag(
            event,
            control.id,
            control.type === 'handle' ? 'resize' : 'move',
            control.handle || null
          );
          return;
        }
      }
    }

    if (!selectionMode || event.button !== 0) return;
    if (pathHasClass(event, ['ac-bar', 'ac-done'])) return;

    event.preventDefault();
    event.stopPropagation();

    if (drag) cancelDrag();
    drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
    };
    if (sheetEl && typeof sheetEl.setPointerCapture === 'function') {
      try {
        sheetEl.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is best-effort; window listeners still see the events.
      }
    }
    updatePreview(event.clientX, event.clientY);
    previewEl.hidden = false;
  }

  function onWindowPointerMove(event) {
    if (editDrag) {
      if (event.pointerId !== editDrag.pointerId) return;
      event.preventDefault();
      event.stopPropagation();
      applyEditDragGeometry(event);
      return;
    }

    if (!selectionMode) {
      if (editMode && !isOverlayHitTestable()) {
        setFullscreenCursor(editFallbackCursorAt(event));
      }
      return;
    }

    if (!drag || event.pointerId !== drag.pointerId) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    updatePreview(event.clientX, event.clientY);
  }

  function onWindowPointerUp(event) {
    if (editDrag) {
      if (event.pointerId !== editDrag.pointerId) return;
      event.preventDefault();
      event.stopPropagation();
      applyEditDragGeometry(event);
      finishEditDrag(true);
      return;
    }

    if (swallowedPointerId === event.pointerId) {
      event.preventDefault();
      event.stopPropagation();
      swallowedPointerId = null;
      return;
    }
    if (!selectionMode || !drag || event.pointerId !== drag.pointerId) return;

    event.preventDefault();
    event.stopPropagation();

    const startX = drag.startX;
    const startY = drag.startY;
    const endX = event.clientX;
    const endY = event.clientY;
    cancelDrag();

    const raw = {
      left: Math.min(startX, endX),
      top: Math.min(startY, endY),
      width: Math.abs(endX - startX),
      height: Math.abs(endY - startY),
    };

    if (raw.width >= MIN_SELECTION_PX && raw.height >= MIN_SELECTION_PX) {
      if (addCoverFromSelection(raw) && selectionMode) {
        selectHintText = HINT_MORE;
        updateOverlayUI();
      }
    }
    scheduleRender();
  }

  function onWindowPointerCancel(event) {
    if (editDrag && event.pointerId === editDrag.pointerId) {
      finishEditDrag(false);
      return;
    }
    if (swallowedPointerId === event.pointerId) {
      swallowedPointerId = null;
      return;
    }
    if (!drag || event.pointerId !== drag.pointerId) return;
    cancelDrag();
  }

  function onWindowClick(event) {
    if (swallowClick) {
      swallowClick = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!selectionMode) return;
    if (pathHasClass(event, ['ac-bar', 'ac-done'])) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function onWindowContextMenu(event) {
    if (!selectionMode) return;
    if (pathHasClass(event, ['ac-bar', 'ac-done', 'ac-del'])) return;
    event.preventDefault();
    event.stopPropagation();
    cancelDrag();
    finishModes();
  }

  function onWindowWheel(event) {
    if (!selectionMode) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function onKeyDown(event) {
    if (!selectionMode && !editMode) return;

    if (editDrag) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        finishEditDrag(false);
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      finishModes();
      return;
    }

    if (selectionMode) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function onFullscreenChange() {
    cancelEditDrag();
    cancelDrag();
    raiseOverlay();
    if (selectionMode) {
      applySelectionCursor();
    } else {
      restoreFullscreenCursor();
    }
    scheduleRender();
  }

  function onWindowBlur() {
    cancelDrag();
    cancelEditDrag();
  }

  function onStorageChanged(changes, areaName) {
    if (areaName !== 'local') return;
    if (!Object.prototype.hasOwnProperty.call(changes, STORAGE_ENABLED)) return;
    const nextEnabled = changes[STORAGE_ENABLED].newValue !== false;
    if (nextEnabled === enabled) return;
    enabled = nextEnabled;
    updateOverlay();
  }

  function tick() {
    if (!initDone) return;

    if (location.href !== lastHref) {
      lastHref = location.href;
      const key = computePageKey(location.href);
      if (key !== currentKey) {
        loadPage(key);
      }
    }

    if (host) mountOverlayHost();
    if (overlayNeeded()) {
      if (!host || !isPopoverOpen()) updateOverlay();
      render();
    }
  }

  // ---------------------------------------------------------------------------
  // Messaging and initialization
  // ---------------------------------------------------------------------------

  function getState() {
    return {
      key: currentKey,
      label: formatPageLabel(location.href),
      covers: snapshotCovers(),
      enabled,
      selecting: selectionMode,
      editing: editMode,
    };
  }

  async function handleMessage(message) {
    await ready;
    await ensureCurrentPage();

    switch (message.type) {
      case 'ac:get-state':
        return getState();
      case 'ac:start-selection':
        startSelection();
        return getState();
      case 'ac:toggle-edit':
        toggleEdit();
        return getState();
      case 'ac:set-enabled':
        await setEnabled(message.enabled !== false);
        return getState();
      case 'ac:remove-cover':
        removeCover(String(message.id || ''));
        return getState();
      case 'ac:apply-covers':
        applyCovers(message.covers);
        return getState();
      case 'ac:clear':
        clearCovers();
        return getState();
      default:
        return undefined;
    }
  }

  async function init() {
    lastHref = location.href;
    const key = computePageKey(location.href);
    currentKey = key;

    try {
      const data = await api.storage.local.get([STORAGE_PAGES, STORAGE_ENABLED]);
      enabled = data[STORAGE_ENABLED] !== false;
      const pages = data[STORAGE_PAGES];
      covers = sanitizeCovers(pages && typeof pages === 'object' ? pages[key] : null);
    } catch {
      enabled = true;
      covers = [];
    }

    loadedKey = key;
    initDone = true;
    updateOverlay();
    scheduleRender();
  }

  api.runtime.onMessage.addListener((message) => {
    if (!message || typeof message.type !== 'string' || !message.type.startsWith('ac:')) {
      return undefined;
    }
    return handleMessage(message);
  });

  api.storage.onChanged.addListener(onStorageChanged);

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('pointerdown', onWindowPointerDown, true);
  window.addEventListener('pointermove', onWindowPointerMove, true);
  window.addEventListener('pointerup', onWindowPointerUp, true);
  window.addEventListener('pointercancel', onWindowPointerCancel, true);
  window.addEventListener('click', onWindowClick, true);
  window.addEventListener('contextmenu', onWindowContextMenu, true);
  window.addEventListener('wheel', onWindowWheel, { capture: true, passive: false });
  window.addEventListener('blur', onWindowBlur);
  window.addEventListener('resize', scheduleRender);
  window.addEventListener('scroll', scheduleRender, true);
  window.addEventListener('orientationchange', scheduleRender);
  window.addEventListener('pagehide', onWindowBlur);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleRender);
    window.visualViewport.addEventListener('scroll', scheduleRender);
  }
  document.addEventListener('fullscreenchange', onFullscreenChange, true);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange, true);
  document.addEventListener('loadedmetadata', scheduleRender, true);
  document.addEventListener('loadeddata', scheduleRender, true);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleRender();
  });

  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => {
      if (overlayNeeded()) scheduleRender();
    });
  }

  window.setInterval(tick, SYNC_INTERVAL_MS);
  ready = init();
})();
