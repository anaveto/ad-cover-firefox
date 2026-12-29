'use strict';

const api = globalThis.browser;
const STORAGE_TEMPLATES = 'adCover.templates.v1';

const els = {
  app: document.getElementById('app'),
  loading: document.getElementById('loading'),
  unavailable: document.getElementById('unavailable'),
  unavailableText: document.getElementById('unavailable-text'),
  pageLabel: document.getElementById('page-label'),
  enabled: document.getElementById('enabled'),
  select: document.getElementById('select'),
  shortcutBadge: document.getElementById('shortcut-badge'),
  count: document.getElementById('cover-count'),
  list: document.getElementById('cover-list'),
  empty: document.getElementById('empty'),
  edit: document.getElementById('edit'),
  clear: document.getElementById('clear'),
  templateForm: document.getElementById('template-form'),
  templateName: document.getElementById('template-name'),
  templateSave: document.getElementById('template-save'),
  templateCount: document.getElementById('template-count'),
  templateList: document.getElementById('template-list'),
  templateEmpty: document.getElementById('template-empty'),
  notice: document.getElementById('notice'),
};

let state = null;
let templates = [];
let pendingConfirm = null;
let pendingTimer = null;
let replaceFeedback = null;
let replaceFeedbackTimer = null;
const leavingTemplates = new Map();
let leavingTimer = null;
let busy = false;

function setNotice(text, kind = 'info') {
  els.notice.textContent = text || '';
  els.notice.hidden = !text;
  els.notice.classList.toggle('is-success', !!text && kind === 'success');
  els.notice.classList.toggle('is-error', !!text && kind === 'error');
}

function formatShortcut(shortcut) {
  const isMac = /Mac/i.test(navigator.platform || '');
  if (!isMac) return shortcut;
  return shortcut
    .replace(/Option/g, '⌥')
    .replace(/Alt/g, '⌥')
    .replace(/Shift/g, '⇧')
    .replace(/MacCtrl/g, '⌃')
    .replace(/Ctrl/g, '⌃')
    .replace(/Command/g, '⌘')
    .replace(/\+/g, '');
}

function formatAnchor(anchor) {
  return anchor === 'viewport' ? 'screen' : 'video';
}

function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

function makeId() {
  try {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // Fall through to the timestamp-based id.
  }
  return `tpl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

function sanitizeCoverList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const x = Number(item.x);
    const y = Number(item.y);
    const w = Number(item.w);
    const h = Number(item.h);
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) continue;
    const cx = Math.round(clamp01(x) * 1e6) / 1e6;
    const cy = Math.round(clamp01(y) * 1e6) / 1e6;
    const cw = Math.min(Math.round(clamp01(w) * 1e6) / 1e6, 1 - cx);
    const ch = Math.min(Math.round(clamp01(h) * 1e6) / 1e6, 1 - cy);
    if (!(cw > 0 && ch > 0)) continue;
    out.push({
      anchor: item.anchor === 'viewport' ? 'viewport' : 'video',
      x: cx,
      y: cy,
      w: cw,
      h: ch,
    });
  }
  return out;
}

function sanitizeTemplates(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 60) : '';
    if (!name) continue;
    const covers = sanitizeCoverList(item.covers);
    if (!covers.length) continue;
    let id = typeof item.id === 'string' && item.id ? item.id : makeId();
    if (seen.has(id)) id = makeId();
    seen.add(id);
    const now = Date.now();
    const createdAt = Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : now;
    const updatedAt = Number.isFinite(Number(item.updatedAt)) ? Number(item.updatedAt) : createdAt;
    out.push({ id, name, covers, createdAt, updatedAt });
  }
  return out;
}

function anchorSummary(covers) {
  const anchors = new Set(covers.map((cover) => formatAnchor(cover.anchor)));
  if (anchors.size === 1) return [...anchors][0];
  return 'mixed';
}

function hasPageCovers() {
  return !!(state && Array.isArray(state.covers) && state.covers.length > 0);
}

function coversForTemplate() {
  const covers = state && Array.isArray(state.covers) ? state.covers : [];
  return covers.map((cover) => ({
    anchor: cover.anchor === 'viewport' ? 'viewport' : 'video',
    x: cover.x,
    y: cover.y,
    w: cover.w,
    h: cover.h,
  }));
}

function clearPendingConfirm() {
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  pendingConfirm = null;
}

function isConfirming(id, action) {
  return !!(pendingConfirm && pendingConfirm.id === id && pendingConfirm.action === action);
}

function clearReplaceFeedback() {
  if (replaceFeedbackTimer) {
    clearTimeout(replaceFeedbackTimer);
    replaceFeedbackTimer = null;
  }
  replaceFeedback = null;
}

function isReplaceDone(id) {
  return !!(replaceFeedback && replaceFeedback.id === id);
}

function showReplaceFeedback(id) {
  clearReplaceFeedback();
  replaceFeedback = { id };
  renderTemplates();
  replaceFeedbackTimer = setTimeout(() => {
    replaceFeedbackTimer = null;
    if (replaceFeedback && replaceFeedback.id === id) {
      replaceFeedback = null;
      renderTemplates();
    }
  }, 1400);
}

function updateTemplateControls() {
  const hasCovers = hasPageCovers();
  const name = els.templateName.value.trim();
  els.templateName.disabled = !hasCovers;
  els.templateSave.disabled = !hasCovers || !name;
  if (!hasCovers) {
    els.templateSave.title = 'Add at least one cover on this page first';
  } else if (!name) {
    els.templateSave.title = 'Enter a template name';
  } else {
    els.templateSave.title = 'Save these covers as a named template';
  }
  els.templateCount.textContent = String(templates.length);
}

function renderTemplates() {
  els.templateCount.textContent = String(templates.length);
  els.templateList.replaceChildren();

  const hasCovers = hasPageCovers();
  const entries = [
    ...[...templates].map((template) => ({ template, leaving: false })),
    ...[...leavingTemplates.values()].map((template) => ({ template, leaving: true })),
  ].sort((a, b) => a.template.name.localeCompare(b.template.name, undefined, { sensitivity: 'base' }) || a.template.createdAt - b.template.createdAt);

  if (entries.length === 0) {
    els.templateEmpty.hidden = false;
    updateTemplateControls();
    return;
  }

  els.templateEmpty.hidden = true;

  for (const { template, leaving } of entries) {
    const row = document.createElement('li');
    row.className = `template-row${leaving ? ' is-removing' : ''}`;

    const info = document.createElement('div');
    info.className = 'template-info';

    const name = document.createElement('span');
    name.className = 'template-name';
    name.textContent = template.name;
    name.title = template.name;

    const meta = document.createElement('span');
    meta.className = 'template-meta';
    meta.textContent = `${plural(template.covers.length, 'box', 'boxes')} · ${anchorSummary(template.covers)}`;
    info.append(name, meta);

    const replaceConfirming = !leaving && isConfirming(template.id, 'replace');
    const deleteConfirming = !leaving && isConfirming(template.id, 'delete');
    const replaced = !leaving && isReplaceDone(template.id);

    const apply = document.createElement('button');
    apply.type = 'button';
    apply.className = 'btn-template btn-template-apply';
    apply.textContent = 'Apply';
    apply.title = leaving ? `Template “${template.name}” was deleted` : `Apply “${template.name}” to this page`;
    apply.disabled = leaving;
    apply.addEventListener('click', () => applyTemplate(template.id));

    const replace = document.createElement('button');
    replace.type = 'button';
    replace.className = `btn-template btn-template-replace${replaceConfirming ? ' is-confirm' : ''}${replaced ? ' is-done' : ''}`;
    replace.textContent = replaced ? 'Replaced' : replaceConfirming ? 'Confirm' : 'Replace';
    if (replaced) {
      replace.title = `Template “${template.name}” was updated`;
    } else if (replaceConfirming) {
      replace.title = `Click again to replace “${template.name}” with the covers on this page`;
    } else if (!hasCovers) {
      replace.title = 'Add at least one cover on this page first';
    } else {
      replace.title = `Replace “${template.name}” with the covers on this page`;
    }
    replace.disabled = leaving || replaced || !hasCovers;
    replace.addEventListener('click', () => requestTemplateAction(template.id, 'replace'));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = `btn-template btn-template-delete${deleteConfirming ? ' is-confirm' : ''}${leaving ? ' is-done' : ''}`;
    remove.textContent = leaving ? 'Deleted' : deleteConfirming ? 'Confirm' : 'Delete';
    remove.title = leaving
      ? `Template “${template.name}” was deleted`
      : deleteConfirming
        ? `Click again to delete “${template.name}”`
        : `Delete template “${template.name}”`;
    remove.disabled = leaving;
    remove.addEventListener('click', () => requestTemplateAction(template.id, 'delete'));

    row.append(info, apply, replace, remove);
    els.templateList.append(row);
  }

  updateTemplateControls();
}

async function loadTemplates() {
  try {
    const data = await api.storage.local.get(STORAGE_TEMPLATES);
    templates = sanitizeTemplates(data && data[STORAGE_TEMPLATES]);
  } catch {
    templates = [];
  }
  renderTemplates();
}

async function persistTemplates(next) {
  await api.storage.local.set({ [STORAGE_TEMPLATES]: next });
}

function requestTemplateAction(id, action) {
  if (action === 'replace' && !hasPageCovers()) return;
  if (isConfirming(id, action)) {
    if (action === 'replace') replaceTemplate(id);
    else deleteTemplate(id);
    return;
  }
  clearPendingConfirm();
  clearReplaceFeedback();
  pendingConfirm = { id, action };
  renderTemplates();
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    if (isConfirming(id, action)) {
      pendingConfirm = null;
      renderTemplates();
    }
  }, 3000);
}

async function replaceTemplate(id) {
  if (busy || !state) return;
  const template = templates.find((item) => item.id === id);
  const covers = coversForTemplate();
  if (!template || !covers.length) {
    clearPendingConfirm();
    renderTemplates();
    return;
  }

  busy = true;
  clearPendingConfirm();
  clearReplaceFeedback();
  const now = Date.now();
  const next = templates.map((item) => item.id === id ? { ...item, covers, updatedAt: now } : item);

  try {
    await persistTemplates(next);
    templates = next;
    setNotice(`Replaced template “${template.name}” with the covers on this page (${plural(covers.length, 'box', 'boxes')}).`, 'success');
    showReplaceFeedback(id);
  } catch {
    renderTemplates();
    setNotice('Could not replace the template. Try again.', 'error');
  } finally {
    busy = false;
  }
}

async function deleteTemplate(id) {
  clearPendingConfirm();
  clearReplaceFeedback();
  const template = templates.find((item) => item.id === id);
  if (!template) {
    renderTemplates();
    return;
  }

  busy = true;
  const next = templates.filter((item) => item.id !== id);
  try {
    await persistTemplates(next);
    templates = next;
    if (leavingTimer) {
      clearTimeout(leavingTimer);
      leavingTimer = null;
    }
    leavingTemplates.clear();
    leavingTemplates.set(id, template);
    renderTemplates();
    setNotice(`Deleted template “${template.name}”.`, 'success');
    leavingTimer = setTimeout(() => {
      leavingTimer = null;
      leavingTemplates.clear();
      renderTemplates();
    }, 700);
  } catch {
    renderTemplates();
    setNotice('Could not delete the template. Try again.', 'error');
  } finally {
    busy = false;
  }
}

async function saveTemplate(event) {
  event.preventDefault();
  if (busy || !state) return;
  const covers = Array.isArray(state.covers) ? state.covers : [];
  const name = els.templateName.value.trim().slice(0, 60);
  if (!covers.length) {
    setNotice('Add at least one cover on this page first.');
    return;
  }
  if (!name) {
    els.templateName.focus();
    setNotice('Enter a name for the template.');
    return;
  }

  busy = true;
  clearPendingConfirm();
  clearReplaceFeedback();
  const now = Date.now();
  const savedCovers = coversForTemplate();
  const existingIndex = templates.findIndex((template) => template.name === name);
  let next;
  if (existingIndex !== -1) {
    next = templates.slice();
    next[existingIndex] = {
      ...next[existingIndex],
      name,
      covers: savedCovers,
      updatedAt: now,
    };
  } else {
    next = templates.concat([{
      id: makeId(),
      name,
      covers: savedCovers,
      createdAt: now,
      updatedAt: now,
    }]);
  }

  try {
    await persistTemplates(next);
    templates = next;
    els.templateName.value = '';
    renderTemplates();
    setNotice(`${existingIndex !== -1 ? 'Updated' : 'Saved'} template “${name}” (${plural(savedCovers.length, 'box', 'boxes')}).`, 'success');
  } catch {
    renderTemplates();
    setNotice('Could not save the template. Try again.', 'error');
  } finally {
    busy = false;
  }
}

async function applyTemplate(id) {
  if (busy || !state) return;
  const template = templates.find((item) => item.id === id);
  if (!template) return;

  busy = true;
  clearPendingConfirm();
  clearReplaceFeedback();
  renderTemplates();
  setNotice('');
  const existingCount = Array.isArray(state.covers) ? state.covers.length : 0;

  try {
    const next = await sendToActiveTab({ type: 'ac:apply-covers', covers: template.covers });
    if (next) {
      state = next;
      renderState();
      const replacement = existingCount > 0 ? ` Replaced ${plural(existingCount, 'cover', 'covers')}.` : '';
      setNotice(`Applied template “${template.name}” (${plural(template.covers.length, 'box', 'boxes')}).${replacement}`, 'success');
    }
  } catch {
    setNotice('Could not apply the template. Reload the page and try again.', 'error');
  } finally {
    busy = false;
  }
}

function renderState() {
  if (!state) return;

  els.loading.hidden = true;
  els.unavailable.hidden = true;
  els.app.hidden = false;

  const label = state.label || 'Current page';
  els.pageLabel.textContent = label;
  els.pageLabel.title = label;
  els.enabled.checked = !!state.enabled;

  const covers = Array.isArray(state.covers) ? state.covers : [];
  els.count.textContent = String(covers.length);
  els.list.replaceChildren();

  if (covers.length === 0) {
    els.empty.hidden = false;
  } else {
    els.empty.hidden = true;
    covers.forEach((cover, index) => {
      const number = index + 1;
      const row = document.createElement('li');
      row.className = 'cover-row';

      const swatch = document.createElement('span');
      swatch.className = 'cover-swatch';
      swatch.setAttribute('aria-hidden', 'true');

      const info = document.createElement('span');
      info.className = 'cover-info';

      const title = document.createElement('span');
      title.className = 'cover-title';
      title.textContent = `Cover ${number}`;

      const meta = document.createElement('span');
      meta.className = 'cover-meta';
      const x = Math.round(cover.x * 100);
      const y = Math.round(cover.y * 100);
      const w = Math.max(1, Math.round(cover.w * 100));
      const h = Math.max(1, Math.round(cover.h * 100));
      meta.textContent = `${formatAnchor(cover.anchor)} · ${x}%, ${y}% · ${w}% × ${h}%`;
      info.append(title, meta);

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove-btn';
      remove.title = `Remove cover ${number}`;
      remove.setAttribute('aria-label', `Remove cover ${number}`);
      remove.textContent = '×';
      remove.addEventListener('click', () => removeCover(cover.id));

      row.append(swatch, info, remove);
      els.list.append(row);
    });
  }

  els.edit.disabled = covers.length === 0;
  els.clear.disabled = covers.length === 0;
  els.edit.textContent = state.editing ? 'Finish editing' : 'Edit on page';
  renderTemplates();
}

function showUnavailable(message) {
  els.loading.hidden = true;
  els.app.hidden = true;
  els.unavailable.hidden = false;
  if (message) els.unavailableText.textContent = message;
}

async function sendToActiveTab(message) {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  if (!tab || tab.id == null) throw new Error('No active tab');
  return api.tabs.sendMessage(tab.id, message);
}

async function refreshState() {
  try {
    const next = await sendToActiveTab({ type: 'ac:get-state' });
    if (!next) throw new Error('No content script response');
    state = next;
    renderState();
  } catch {
    showUnavailable();
  }
}

async function removeCover(id) {
  if (busy) return;
  busy = true;
  setNotice('');
  try {
    const next = await sendToActiveTab({ type: 'ac:remove-cover', id });
    if (next) {
      state = next;
      renderState();
    }
  } catch {
    setNotice('Could not remove the cover. Reload the page and try again.', 'error');
  } finally {
    busy = false;
  }
}

els.select.addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  els.select.disabled = true;
  setNotice('');
  try {
    await sendToActiveTab({ type: 'ac:start-selection' });
    window.close();
  } catch {
    busy = false;
    els.select.disabled = false;
    setNotice('Could not start selection. Reload the page and try again.', 'error');
  }
});

els.enabled.addEventListener('change', async () => {
  const wanted = els.enabled.checked;
  setNotice('');
  try {
    const next = await sendToActiveTab({ type: 'ac:set-enabled', enabled: wanted });
    if (next) {
      state = next;
      renderState();
    }
  } catch {
    els.enabled.checked = state ? !!state.enabled : true;
    setNotice('Could not change the setting. Reload the page and try again.', 'error');
  }
});

els.edit.addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  els.edit.disabled = true;
  setNotice('');
  try {
    await sendToActiveTab({ type: 'ac:toggle-edit' });
    window.close();
  } catch {
    busy = false;
    renderState();
    setNotice('Could not start editing. Reload the page and try again.', 'error');
  }
});

els.clear.addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  setNotice('');
  try {
    const next = await sendToActiveTab({ type: 'ac:clear' });
    if (next) {
      state = next;
      renderState();
    }
  } catch {
    setNotice('Could not clear the covers. Reload the page and try again.', 'error');
  } finally {
    busy = false;
  }
});

els.templateName.addEventListener('input', updateTemplateControls);
els.templateForm.addEventListener('submit', saveTemplate);

api.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !state) return;
  if (Object.prototype.hasOwnProperty.call(changes, 'adCover.enabled')) {
    state.enabled = changes['adCover.enabled'].newValue !== false;
    els.enabled.checked = state.enabled;
  }
});

async function loadShortcut() {
  try {
    const commands = await api.commands.getAll();
    const command = commands.find((item) => item.name === 'start-selection');
    if (command && command.shortcut) {
      els.shortcutBadge.textContent = formatShortcut(command.shortcut);
      els.shortcutBadge.hidden = false;
    }
  } catch {
    // Shortcut badge is optional.
  }
}

loadShortcut();
loadTemplates();
refreshState();
