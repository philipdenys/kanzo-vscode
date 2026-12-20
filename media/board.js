// Webview UI. Plain DOM, no framework. All server access goes through the
// extension host via postMessage; this file never talks HTTP.
(function () {
  'use strict';
  const vscode = acquireVsCodeApi();
  const app = document.getElementById('app');

  /** Tiny DOM helper. Text always goes through textContent (never innerHTML). */
  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    for (const c of children.flat()) {
      if (c === undefined || c === null || c === false) continue;
      el.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return el;
  }
  const post = (msg) => vscode.postMessage(msg);

  // Screen-reader announcements (e.g. after a keyboard move).
  const live = h('div', { class: 'sr-only', 'aria-live': 'polite', role: 'status' });
  document.body.append(live);
  const announce = (text) => { live.textContent = ''; setTimeout(() => { live.textContent = text; }, 50); };

  /** "localhost:4242" from "http://localhost:4242/". */
  function hostOf(url) {
    try { return new URL(url).host; } catch { return url; }
  }

  /** "just now", "5 min ago", "3 h ago", "2 d ago", else a short date. */
  function relTime(iso) {
    const secs = (Date.now() - new Date(iso).getTime()) / 1000;
    if (secs < 60) return 'just now';
    if (secs < 3600) return Math.floor(secs / 60) + ' min ago';
    if (secs < 86400) return Math.floor(secs / 3600) + ' h ago';
    if (secs < 7 * 86400) return Math.floor(secs / 86400) + ' d ago';
    return new Date(iso).toLocaleDateString();
  }

  /** Comment text as DOM nodes with clickable links (opened by the extension host). */
  function linkedText(text) {
    return window.KanzoLinkify.linkify(text).map((tok) => tok.url
      ? h('a', {
          href: tok.url, title: tok.url,
          onclick: (e) => { e.preventDefault(); post({ type: 'openLink', url: tok.url }); },
        }, tok.text)
      : tok.text);
  }

  // ---- UI state that must survive re-renders ----
  let state = { kind: 'idle' };
  let lastRendered = null; // "<project>|<changes>" of the last full render
  let adding = null; // status whose add-form is open
  let query = ''; // text in the search field
  let draft = ''; // text in that add-form
  let toast = '';
  let toastTimer;
  const DONE_VISIBLE = 5; // Done shows only its newest cards until expanded
  const saved = vscode.getState() || {};
  let doneExpanded = saved.doneExpanded === true;
  let sortByPriority = saved.sortByPriority === true;
  // The install help is open the first time the offline screen is shown, then folded.
  let installOpen = saved.installSeen !== true;
  if (installOpen) vscode.setState({ ...saved, installSeen: true });
  let retryPending = false; // Retry was pressed, waiting for the next check
  let tabStopId = null; // the one card that is a Tab stop (roving tabindex)
  let focusAddForm = false; // focus the add-form input on the next render only
  let focusTitle = false; // focus the drawer title on the next render only
  let returnFocusId = null; // card to refocus after the drawer closes

  function showError(message) {
    toast = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast = ''; render(true); }, 6000);
    render(true);
  }

  // ---- drag state (see afterRender) ----
  let dragId = null;
  let pendingRender = false;

  // ---- render ----
  function render(force) {
    if (dragId !== null) { pendingRender = true; return; } // never rebuild the DOM mid-drag
    if (state.kind === 'ready') {
      const key = state.project + '|' + state.board.changes;
      if (!force && key === lastRendered) return;
      lastRendered = key;
    } else {
      lastRendered = null;
    }
    // Remember focus and scroll positions: the whole tree is rebuilt below.
    const active = document.activeElement;
    const focusField = active && active.dataset ? active.dataset.field : undefined;
    const selStart = active && 'selectionStart' in active ? active.selectionStart : null;
    const fieldScroll = active && 'scrollTop' in active ? active.scrollTop : 0;
    const scroll = {
      board: [app.querySelector('.board')?.scrollLeft ?? 0, app.querySelector('.board')?.scrollTop ?? 0],
      cols: [...app.querySelectorAll('.cards')].map((el) => el.scrollTop),
      drawer: app.querySelector('.drawer')?.scrollTop ?? 0,
    };
    app.replaceChildren(...view());
    const board = app.querySelector('.board');
    if (board) { board.scrollLeft = scroll.board[0]; board.scrollTop = scroll.board[1]; }
    app.querySelectorAll('.cards').forEach((el, i) => { el.scrollTop = scroll.cols[i] ?? 0; });
    const drawer = app.querySelector('.drawer');
    if (drawer) drawer.scrollTop = scroll.drawer;

    if (focusAddForm) {
      focusAddForm = false;
      const input = app.querySelector('.add-form input');
      if (input) { input.focus(); input.setSelectionRange(draft.length, draft.length); }
    } else if (focusTitle) {
      focusTitle = false;
      app.querySelector('#f-title')?.focus();
    } else if (returnFocusId !== null) {
      const back = app.querySelector('.card[data-id="' + returnFocusId + '"]');
      if (back) focusCard(back);
      returnFocusId = null;
    } else if (focusField) {
      const el = app.querySelector('[data-field="' + focusField + '"]');
      if (el) {
        el.focus();
        if (selStart !== null && el.setSelectionRange) el.setSelectionRange(selStart, selStart);
        el.scrollTop = fieldScroll;
      }
    }
    afterRender();
  }

  function view() {
    return [...baseView(), ...settingsView()];
  }

  function baseView() {
    switch (state.kind) {
      case 'idle':
      case 'loading':
        return [center('Loading board…')];
      case 'unreachable':
        return [offlineView()];
      case 'error':
        return [center(
          h('strong', {}, 'Something went wrong'),
          h('div', {}, state.message),
          h('div', {}, h('button', { class: 'btn primary', onclick: () => post({ type: 'retry' }) }, 'Retry'),
            ' ', h('button', { class: 'btn', onclick: () => post({ type: 'selectProject' }) }, 'Select project')),
        )];
      case 'ready':
        return [header(), boardView(), minimapView(), ...drawerView()];
    }
    return [];
  }

  const START_CMD = 'kanzo --no-open';
  const INSTALL_CMD = 'curl -LsSf https://github.com/emanuele-em/kanzo/releases/latest/download/kanzo-installer.sh | sh';
  const INSTALL_URL = 'https://github.com/emanuele-em/kanzo#install';

  /** Text that may wrap after each slash (not in the middle of a word). */
  function breakable(text) {
    const parts = text.split('/');
    return parts.flatMap((p, i) => (i < parts.length - 1 ? [p + '/', h('wbr')] : [p]));
  }

  function offlineStatusText() {
    if (retryPending) return 'Checking…';
    const at = state.checkedAt ? new Date(state.checkedAt).toLocaleTimeString() : '';
    return 'Still not reachable. Checking again automatically' + (at ? ' · last checked ' + at : '') + '.';
  }

  function offlineView() {
    const copy = (which, label) => h('button', {
      class: 'btn', 'aria-label': label, onclick: () => post({ type: 'copyCommand', which }),
    }, 'Copy');
    return h('div', { class: 'center' },
      h('strong', {}, 'Kanzo is not reachable'),
      h('div', { class: 'muted' }, 'Kanzo Board shows your local Kanzo kanban. It needs the Kanzo app running.'),
      h('div', {}, 'Could not connect to ', h('code', {}, state.url || '(no URL)'), '. Running on another port? Use Change URL.'),
      h('div', { class: 'guide hero' },
        h('h2', {}, 'Start Kanzo'),
        h('div', {}, 'Run this in a terminal. This screen reconnects by itself.'),
        h('div', { class: 'cmd' }, h('code', {}, START_CMD), copy('start', 'Copy start command')),
      ),
      h('details', {
        class: 'guide', open: installOpen,
        ontoggle: (e) => { installOpen = e.target.open; },
      },
        h('summary', {}, 'Don\'t have Kanzo yet?'),
        h('div', {}, 'Install it (macOS and Linux), or ', h('code', {}, 'brew install kanzo'), ':'),
        h('div', { class: 'cmd' }, h('code', {}, ...breakable(INSTALL_CMD)), copy('install', 'Copy install command')),
        h('div', {}, h('a', {
          href: INSTALL_URL, title: 'Install page, including Windows',
          onclick: (e) => { e.preventDefault(); post({ type: 'openLink', url: INSTALL_URL }); },
        }, 'Open the install page (Windows and other options)')),
      ),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: () => {
          retryPending = true;
          const el = document.getElementById('offline-status');
          if (el) el.textContent = offlineStatusText();
          announce('Checking again');
          post({ type: 'retry' });
        } }, 'Retry now'),
        h('button', { class: 'btn', onclick: openSettingsPage }, 'Change URL')),
      h('div', { id: 'offline-status', class: 'offline-status' }, offlineStatusText()),
    );
  }

  function center(...children) {
    return h('div', { class: 'center' }, ...children);
  }

  function header() {
    return h('div', { class: 'header' },
      h('h1', {}, state.project),
      toast && openId === null && h('span', { class: 'toast', role: 'alert' }, toast),
      h('span', { class: 'spacer' }),
      h('input', {
        class: 'search', type: 'search', 'data-field': 'search', value: query,
        placeholder: 'Search cards (/)', 'aria-label': 'Search cards',
        oninput: (e) => { query = e.target.value; render(true); },
        onkeydown: (e) => { if (e.key === 'Escape' && query) { e.stopPropagation(); query = ''; render(true); } },
      }),
      h('button', {
        class: 'btn quiet', title: state.url + ' (click to change the Kanzo URL)', 'aria-label': 'Kanzo server ' + state.url + ', change URL',
        onclick: openSettingsPage,
      }, hostOf(state.url)),
      h('button', {
        class: sortByPriority ? 'btn primary' : 'btn', 'aria-pressed': sortByPriority ? 'true' : 'false',
        title: 'Sort each column by priority (P0 first). Cards without a priority count as P2.',
        onclick: () => { sortByPriority = !sortByPriority; vscode.setState({ ...(vscode.getState() || {}), sortByPriority }); render(true); },
      }, 'Sort by priority'),
      h('button', { class: 'btn', title: 'Settings', 'aria-label': 'Settings', onclick: openSettingsPage }, 'Settings'),
      h('button', { class: 'btn', onclick: () => post({ type: 'selectProject' }) }, 'Switch project'),
      h('button', { class: 'btn', onclick: () => post({ type: 'retry' }) }, 'Refresh'),
    );
  }

  /** Every word must appear in the title, description, tags or "#id" of the card. */
  function matchesQuery(t) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return true;
    const hay = ('#' + t.id + ' ' + t.title + ' ' + (t.description || '') + ' ' + (t.tags || []).join(' ')).toLowerCase();
    return words.every((w) => hay.includes(w));
  }

  function boardView() {
    const { statuses } = state.board;
    const tasks = state.board.tasks.filter(matchesQuery);
    const board = h('div', { class: 'board' }, statuses.map((status) => {
      const list = tasks.filter((t) => t.status === status).sort(sortByPriority ? window.KanzoPriority.compareTasks : (a, b) => a.position - b.position);
      return column(status, list);
    }));
    // CSSOM is allowed by the CSP (inline style attributes are not).
    board.style.setProperty('--cols', String(Math.max(1, statuses.length - 1)));
    return board;
  }

  function column(status, all) {
    const collapsible = status === 'done' && all.length > DONE_VISIBLE && !query.trim();
    // Moving a card appends it, so the newest cards are at the end.
    const list = collapsible && !doneExpanded ? all.slice(-DONE_VISIBLE) : all;
    const moreRow = collapsible && h('button', {
      class: 'more-row', 'aria-expanded': doneExpanded ? 'true' : 'false',
      onclick: () => { doneExpanded = !doneExpanded; vscode.setState({ ...(vscode.getState() || {}), doneExpanded }); render(true); },
    }, doneExpanded ? 'Show fewer' : 'Show ' + (all.length - list.length) + ' older');
    return h('section', { class: 'column', 'data-status': status, 'aria-label': status },
      h('div', { class: 'column-head' },
        h('span', { class: 'dot', 'aria-hidden': 'true' }),
        h('span', {}, status),
        h('span', { class: 'count' }, all.length),
        h('span', { class: 'spacer' }),
        h('button', {
          class: 'icon-btn', title: 'Add card', 'aria-label': 'Add card to ' + status,
          onclick: () => { if (adding === null) draft = ''; adding = status; focusAddForm = true; render(true); },
        }, '+'),
      ),
      adding === status && addForm(status),
      h('div', { class: 'cards' },
        moreRow,
        list.map(card),
        all.length === 0 && adding !== status && h('div', { class: 'empty' }, query.trim() ? 'No matches' : 'No cards'),
      ),
    );
  }

  function addForm(status) {
    const submit = () => {
      const title = draft.trim();
      adding = null; draft = '';
      if (title) post({ type: 'create', title, status });
      render(true);
    };
    const cancel = () => { adding = null; draft = ''; render(true); };
    return h('form', { class: 'add-form', onsubmit: (e) => { e.preventDefault(); submit(); } },
      h('input', {
        type: 'text', placeholder: 'Card title', maxlength: 500, 'aria-label': 'Card title', 'data-field': 'add', value: draft,
        oninput: (e) => { draft = e.target.value; },
        onkeydown: (e) => { if (e.key === 'Escape') cancel(); },
      }),
      h('div', { class: 'row' },
        h('button', { type: 'submit', class: 'btn primary' }, 'Add'),
        h('button', { type: 'button', class: 'btn', onclick: cancel }, 'Cancel'),
      ),
    );
  }

  /**
   * Wires a text input to a dropdown list: find(query) gives items, row(item) their content,
   * pick(item) runs on click or Enter. Keyboard: arrows, Enter, Escape (closes only the list).
   */
  function attachListbox(input, list, { find, row, pick, emptyText, onBackspace, onComma }) {
    let results = [];
    let active = 0;
    const optId = (i) => list.id + '-opt-' + i;
    const paint = () => {
      list.replaceChildren(...results.map((item, i) => h('li', {
        role: 'option', id: optId(i), class: i === active ? 'pick-opt active' : 'pick-opt', 'aria-selected': i === active ? 'true' : 'false',
        // mousedown, not click: the input's blur would hide the list before a click lands.
        onmousedown: (e) => { e.preventDefault(); pick(item); },
      }, row(item))));
      if (results.length === 0) list.replaceChildren(h('li', { class: 'pick-empty' }, emptyText));
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      if (results.length) input.setAttribute('aria-activedescendant', optId(active)); else input.removeAttribute('aria-activedescendant');
    };
    const hide = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
    const search = () => { results = find(input.value); active = 0; paint(); };
    input.addEventListener('input', () => {
      if (onComma && input.value.includes(',')) { onComma(input.value); return; }
      search();
    });
    input.addEventListener('focus', search);
    input.addEventListener('blur', hide);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (list.hidden) return search();
        if (results.length) active = (active + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length;
        paint();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (!list.hidden && results[active]) pick(results[active]);
      } else if (e.key === 'Escape' && !list.hidden) {
        e.stopPropagation(); // close the list, not the whole drawer
        hide();
      } else if (e.key === 'Backspace' && !input.value && onBackspace) {
        onBackspace();
      }
    });
    return { hide };
  }

  /** "Waits on": the chosen tasks as pills (coloured by the blocker's status), plus a search box over this board. */
  function waitsPicker(t, detail) {
    const F = window.KanzoFields;
    const waits = detail.waits_on || [];
    const refs = waits.map((w) => F.refOf(w, t.project));
    const save = (list) => post({ type: 'update', id: t.id, waitsOn: list });
    const taken = waits.filter((w) => !w.project || w.project === t.project).map((w) => w.id).concat([t.id]);

    const list = h('ul', { id: 'f-waits-list', class: 'pick-list', role: 'listbox', 'aria-label': 'Matching tasks', hidden: true });
    const input = h('input', {
      id: 'f-waits', class: 'pick-input', type: 'text', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'f-waits-list',
      'aria-autocomplete': 'list', 'data-field': 'waits', placeholder: waits.length ? 'Add another…' : 'Search by title, description or #id', autocomplete: 'off',
    });
    attachListbox(input, list, {
      find: (q) => F.searchTasks(state.board.tasks, q, taken, 8),
      row: (task) => [h('span', { class: 'pill-id' }, '#' + task.id), ' ', h('span', { class: 'pick-title' }, F.excerpt(task.title, 70)),
        h('span', { class: 'pick-status', 'data-status': task.status }, task.status)],
      pick: (task) => { input.value = ''; save(refs.concat([String(task.id)])); },
      emptyText: 'No matching tasks',
      onBackspace: () => { if (refs.length) save(refs.slice(0, -1)); },
    });

    const pills = waits.map((w, i) => h('span', { class: 'pill', 'data-status': w.status, title: '#' + w.id + ' ' + w.title + ' (' + w.status + ')' },
      h('span', { class: 'pill-id' }, (w.project && w.project !== t.project ? w.project + '#' : '#') + w.id),
      ' ', F.excerpt(w.title, 28),
      h('button', {
        type: 'button', class: 'pill-x', 'aria-label': 'Stop waiting on #' + w.id + ' ' + w.title,
        onclick: () => save(refs.filter((_, k) => k !== i)),
      }, '\u00d7')));
    return h('div', { class: 'setting' },
      h('label', { for: 'f-waits' }, 'Waits on'),
      h('div', { class: 'pick' }, pills, input, list),
      h('div', { class: 'hint' }, 'Tasks this one cannot start before. Search this board by title, description or #id. The colour is the status of the task waited on.'));
  }

  /** A coloured tag pill. The hue comes from the name, so a tag looks the same on every card. */
  function tagPill(tag, extra) {
    const el = h('span', { class: 'tag', title: tag }, tag, extra);
    el.style.setProperty('--hue', String(window.KanzoFields.tagHue(tag)));
    return el;
  }

  /** "Tags": pills with a ×, plus an input. Enter or comma adds what was typed; the list suggests tags used on this board. */
  function tagsPicker(t) {
    const F = window.KanzoFields;
    const tags = t.tags || [];
    const save = (list) => post({ type: 'update', id: t.id, tags: list });
    const add = (text) => {
      const next = tags.concat(F.parseTags(text).filter((g) => !tags.some((x) => x.toLowerCase() === g.toLowerCase())));
      input.value = '';
      if (next.length !== tags.length) save(next); else list.hidden = true;
    };
    const list = h('ul', { id: 'f-tags-list', class: 'pick-list', role: 'listbox', 'aria-label': 'Tag suggestions', hidden: true });
    const input = h('input', {
      id: 'f-tags', class: 'pick-input', type: 'text', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'f-tags-list',
      'aria-autocomplete': 'list', 'data-field': 'tags', placeholder: tags.length ? 'Add a tag…' : 'bug, ui', autocomplete: 'off', maxlength: 60,
    });
    attachListbox(input, list, {
      find: (q) => {
        const typed = q.trim();
        const have = tags.map((g) => g.toLowerCase());
        const known = F.boardTags(state.board.tasks).filter((g) => !have.includes(g.toLowerCase()) && g.toLowerCase().includes(typed.toLowerCase()));
        const create = typed && !known.some((g) => g.toLowerCase() === typed.toLowerCase()) && !have.includes(typed.toLowerCase()) ? [{ tag: typed, create: true }] : [];
        return create.concat(known.slice(0, 8).map((g) => ({ tag: g })));
      },
      row: (item) => [item.create ? h('span', { class: 'pick-new' }, 'Add') : null, ' ', tagPill(item.tag)],
      pick: (item) => add(item.tag),
      emptyText: 'Type a tag, then press Enter',
      onBackspace: () => { if (tags.length) save(tags.slice(0, -1)); },
      onComma: (value) => add(value),
    });
    const pills = tags.map((g, i) => tagPill(g, h('button', {
      type: 'button', class: 'pill-x', 'aria-label': 'Remove tag ' + g, onclick: () => save(tags.filter((_, k) => k !== i)),
    }, '\u00d7')));
    return h('div', { class: 'setting' },
      h('label', { for: 'f-tags' }, 'Tags'),
      h('div', { class: 'pick' }, pills, input, list),
      h('div', { class: 'hint' }, 'Press Enter or comma to add. Pick a suggestion to reuse a tag from this board.'));
  }

  /** Waits on an unfinished task (the server lists these ids with the board). */
  function isWaiting(id) {
    return state.kind === 'ready' && Array.isArray(state.waiting) && state.waiting.includes(id);
  }

  function card(task) {
    return h('article', {
      class: 'card' + (task.id === openId ? ' selected' : '') + (isWaiting(task.id) ? ' waiting' : ''),
      role: 'button', tabindex: task.id === tabStopId ? 0 : -1, draggable: 'true', 'data-id': task.id,
      onclick: () => openTask(task.id),
      onfocus: (e) => setTabStop(e.currentTarget),
      onkeydown: (e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTask(task.id); }
        else if (e.altKey && e.key.startsWith('Arrow')) { e.preventDefault(); keyboardMove(e.currentTarget, e.key); }
        else if (!e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
          const cols = [...app.querySelectorAll('.column')].map((col) => [...col.querySelectorAll('.card')].map((el) => Number(el.dataset.id)));
          const target = window.KanzoNav.nextCard(cols, Number(e.currentTarget.dataset.id), e.key);
          if (target !== undefined) { e.preventDefault(); navigateTo(target); }
          else if (NAV_KEYS.includes(e.key)) e.preventDefault(); // no page scroll at the edges
        }
      },
    },
      h('div', { class: 'card-title' }, task.title),
      h('div', { class: 'card-meta' },
        window.KanzoPriority.labelOf(task.priority) && h('span', {
          class: 'prio prio-' + task.priority, title: 'Priority ' + window.KanzoPriority.labelOf(task.priority),
        }, window.KanzoPriority.labelOf(task.priority)),
        h('span', { class: 'id' }, '#' + task.id),
        task.human && h('span', { class: 'flag', title: 'Needs a human' }, 'human'),
        isWaiting(task.id) && h('span', { class: 'flag', title: 'Waiting on another task' }, 'waiting'),
        task.comments > 0 && h('span', {}, task.comments + (task.comments === 1 ? ' comment' : ' comments')),
        ...task.tags.map((g) => tagPill(g)),
      ),
    );
  }

  const NAV_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];

  /** Focus a card and make sure the focus outline shows (not just after keyboard focus). */
  function focusCard(el) {
    el.focus();
    el.classList.add('focus-return');
    el.addEventListener('blur', () => el.classList.remove('focus-return'), { once: true });
  }

  /** Roving tabindex: exactly one card is reachable with Tab. */
  function setTabStop(el) {
    tabStopId = Number(el.dataset.id);
    for (const c of app.querySelectorAll('.card')) c.tabIndex = c === el ? 0 : -1;
  }

  function ensureTabStop() {
    const cards = [...app.querySelectorAll('.card')];
    if (cards.length === 0) return;
    const current = cards.find((c) => Number(c.dataset.id) === tabStopId) || cards[0];
    setTabStop(current);
  }

  /** Arrow-key navigation: move focus to another card and say where we are. */
  function navigateTo(id) {
    const el = app.querySelector('.card[data-id="' + id + '"]');
    if (!el) return;
    focusCard(el);
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const col = el.closest('.column');
    const cards = [...col.querySelectorAll('.card')];
    announce(col.dataset.status + ', card ' + (cards.indexOf(el) + 1) + ' of ' + cards.length);
  }

  /** Alt+Up/Down reorders within the column, Alt+Left/Right moves to the next column. */
  function keyboardMove(cardEl, key) {
    const id = Number(cardEl.dataset.id);
    const col = cardEl.closest('.column');
    const status = col.dataset.status;
    const ids = [...col.querySelectorAll('.card')].map((el) => Number(el.dataset.id));
    const idx = ids.indexOf(id);
    const statuses = state.board.statuses;
    let msg;
    if (key === 'ArrowUp' && idx > 0) {
      msg = { type: 'move', id, status, before: ids[idx - 1] };
      announce('Moved up, position ' + idx + ' of ' + ids.length);
    } else if (key === 'ArrowDown' && idx < ids.length - 1) {
      msg = { type: 'move', id, status };
      if (idx + 2 < ids.length) msg.before = ids[idx + 2];
      announce('Moved down, position ' + (idx + 2) + ' of ' + ids.length);
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const next = statuses[statuses.indexOf(status) + (key === 'ArrowLeft' ? -1 : 1)];
      if (!next) return;
      msg = { type: 'move', id, status: next };
      announce('Moved to ' + next);
    }
    if (!msg) return;
    returnFocusId = id; // the board is rebuilt after the move: refocus this card
    post(msg);
  }

  // ---- detail drawer ----
  let openId = null; // task shown in the drawer
  let detail = null; // TaskDetailResponse for openId, once loaded
  let serverUrl = ''; // where the Kanzo server serves /images/<file>
  let edit = { id: null, title: '', description: '', comment: '' }; // unsaved text

  let base = { title: '', description: '' }; // server values the edit started from
  let confirmDiscard = false; // showing the "unsaved changes" bar
  let closeAfterSave = false;
  let savePending = false; // a save was sent, waiting for the server's answer
  let savedNote = false; // show "✓ Saved" (only after an actual save)
  let savedTimer;

  /** Show "✓ Saved" briefly after a save. */
  function flashSaved() {
    savedNote = true;
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { savedNote = false; syncButtons(); }, 2000);
  }
  let detailChanges = null; // board.changes when detail was last fetched

  function openTask(id) {
    openId = id;
    detail = null;
    confirmDiscard = false;
    closeAfterSave = false;
    savePending = false;
    savedNote = false;
    clearTimeout(savedTimer);
    edit = { id: null, title: '', description: '', comment: '' };
    post({ type: 'openTask', id });
    render(true);
  }

  const taskDirty = () =>
    !!detail && edit.id === openId && (edit.title !== detail.task.title || edit.description !== detail.task.description);
  const hasUnsaved = () => taskDirty() || (edit.id === openId && edit.comment.trim() !== '');

  /** Close, but ask first when there is text that would be lost. */
  function requestClose() {
    if (openId !== null && hasUnsaved()) { confirmDiscard = true; render(true); return; }
    closeDrawer();
  }

  /** Update Save/Comment buttons while typing, without re-rendering (keeps focus). */
  function syncButtons() {
    if (!detail) return;
    const save = document.getElementById('b-save');
    const saved = document.getElementById('s-saved');
    if (save && saved) {
      const dirty = taskDirty();
      if (dirty) savedNote = false;
      save.hidden = !dirty;
      saved.hidden = dirty || !savedNote;
    }
    const comment = document.getElementById('b-comment');
    if (comment) {
      const has = edit.comment.trim() !== '';
      comment.disabled = !has;
      comment.className = has ? 'btn primary' : 'btn';
    }
  }

  function closeDrawer() {
    returnFocusId = openId;
    openId = null;
    detail = null;
    confirmDiscard = false;
    closeAfterSave = false;
    render(true);
  }

  // ---- settings page ----
  let settingsOpen = false;
  let settingsDraft = null; // the values being edited, once loaded

  function openSettingsPage() {
    settingsOpen = true;
    settingsDraft = null;
    post({ type: 'getSettings' });
    render(true);
  }

  function closeSettingsPage() {
    settingsOpen = false;
    settingsDraft = null;
    render(true);
  }

  function settingsView() {
    if (!settingsOpen) return [];
    const backdrop = h('div', { class: 'drawer-backdrop', onclick: closeSettingsPage });
    const top = h('div', { class: 'top' }, h('strong', {}, 'Settings'), h('span', { class: 'spacer' }),
      h('button', { class: 'icon-btn', title: 'Close (Esc)', 'aria-label': 'Close settings', onclick: closeSettingsPage }, '×'));
    if (!settingsDraft) {
      return [backdrop, h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Settings' }, top, h('div', { class: 'empty' }, 'Loading…'))];
    }
    const d = settingsDraft;
    const field = (id, label, hint, input) => h('div', { class: 'setting' },
      h('label', { for: id }, label), input, h('div', { class: 'hint' }, hint));
    const save = () => post({ type: 'saveSettings', values: { ...d, pollIntervalMs: Number(d.pollIntervalMs) } });
    return [backdrop, h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Settings' },
      top,
      toast && h('div', { class: 'toast', role: 'alert' }, toast),
      field('s-url', 'Server URL', 'Where Kanzo runs. Blank uses http://localhost:4242. Applied without a reload.',
        h('input', { id: 's-url', class: 'field', type: 'text', 'data-field': 'url', value: d.url, placeholder: 'http://localhost:4242', oninput: (e) => { d.url = e.target.value; } })),
      field('s-project', 'Default project', 'Project slug to open. Blank: the project named like the workspace folder, else ask.',
        h('input', { id: 's-project', class: 'field', type: 'text', 'data-field': 'defaultProject', value: d.defaultProject, placeholder: '(none)', oninput: (e) => { d.defaultProject = e.target.value; } })),
      field('s-poll', 'Check for changes every (ms)', 'How often the board asks the server for changes. At least 500.',
        h('input', { id: 's-poll', class: 'field', type: 'number', min: 500, step: 500, 'data-field': 'pollIntervalMs', value: d.pollIntervalMs, oninput: (e) => { d.pollIntervalMs = e.target.value === '' ? '' : Number(e.target.value); } })),
      h('div', { class: 'setting' },
        h('label', { class: 'check' },
          h('input', { type: 'checkbox', checked: d.todoCodeLens, onchange: (e) => { d.todoCodeLens = e.target.checked; } }),
          ' Show "Add to Kanzo" above TODO comments'),
        h('div', { class: 'hint' }, 'A link above TODO, FIXME, HACK and XXX comments in your code.')),
      h('div', { class: 'setting' },
        h('label', { class: 'check' },
          h('input', { type: 'checkbox', checked: d.notifyEscalations, onchange: (e) => { d.notifyEscalations = e.target.checked; } }),
          ' Tell me when an agent needs me'),
        h('div', { class: 'hint' }, 'A VS Code notice, with an Open button, when an agent escalates a task.')),
      h('div', { class: 'setting' },
        h('label', { class: 'check' },
          h('input', { type: 'checkbox', checked: d.showTodoBadge, onchange: (e) => { d.showTodoBadge = e.target.checked; } }),
          ' Show the To do count on the Kanzo icon'),
        h('div', { class: 'hint' }, 'A number on the activity bar icon: how many tasks are in To do.')),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', onclick: save }, 'Save'),
        h('button', { class: 'btn', onclick: closeSettingsPage }, 'Cancel')),
      h('div', { class: 'danger-zone' },
        h('button', { class: 'btn quiet', onclick: () => post({ type: 'openSettings' }) }, 'Open in VS Code settings')),
    )];
  }

  // The extension posts comments as "me"; any other author is an agent (e.g. Claude through MCP).
  const isMine = (author) => author === 'me';

  function drawerView() {
    if (openId === null) return [];
    const backdrop = h('div', { class: 'drawer-backdrop', onclick: requestClose });
    if (!detail) {
      return [backdrop, h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Task' },
        h('div', { class: 'top' }, h('span', { class: 'id' }, '#' + openId), h('span', { class: 'spacer' }),
          h('button', { class: 'icon-btn', title: 'Close', 'aria-label': 'Close', onclick: closeDrawer }, '×')),
        h('div', { class: 'empty' }, 'Loading…'))];
    }
    const t = detail.task;
    const dirty = taskDirty();
    const saveTask = () => {
      if (!edit.title.trim()) { closeAfterSave = false; return showError('Title cannot be empty'); }
      savePending = true;
      post({ type: 'update', id: t.id, title: edit.title, description: edit.description });
    };
    const discardBar = confirmDiscard && h('div', { class: 'discard-bar', role: 'alertdialog', 'aria-label': 'Unsaved changes' },
      h('span', {}, 'You have unsaved changes.'),
      h('span', { class: 'spacer' }),
      dirty && h('button', { class: 'btn primary', onclick: () => { closeAfterSave = true; saveTask(); } }, 'Save & close'),
      h('button', { class: 'btn danger', onclick: closeDrawer }, 'Discard'),
      h('button', { class: 'btn', onclick: () => { confirmDiscard = false; render(true); } }, 'Keep editing'),
    );
    const sendComment = () => {
      const body = edit.comment.trim();
      if (!body) return;
      edit.comment = '';
      post({ type: 'comment', id: t.id, body });
      render(true);
    };
    return [backdrop, h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Task ' + t.id },
      discardBar,
      toast && h('div', { class: 'toast', role: 'alert' }, toast),
      h('div', { class: 'top' },
        h('select', {
          class: 'chip', 'aria-label': 'Status', title: 'Move to another column',
          onchange: (e) => post({ type: 'move', id: t.id, status: e.target.value }),
        }, state.board.statuses.map((st) => h('option', { value: st, selected: st === t.status }, st))),
        h('select', {
          class: 'chip', 'aria-label': 'Priority', title: 'Priority',
          onchange: (e) => post({ type: 'update', id: t.id, priority: e.target.value }),
        },
          h('option', { value: '', selected: !window.KanzoPriority.labelOf(t.priority) }, 'No priority'),
          window.KanzoPriority.LABELS.map((l) => h('option', { value: l, selected: l === window.KanzoPriority.labelOf(t.priority) }, l))),
        h('span', { class: 'id' }, '#' + t.id),
        h('span', { class: 'spacer' }),
        h('button', { class: 'icon-btn', title: 'Close (Esc)', 'aria-label': 'Close', onclick: requestClose }, '×'),
      ),
      h('input', {
        id: 'f-title', class: 'title-field', type: 'text', maxlength: 500, 'aria-label': 'Title',
        'data-field': 'title', value: edit.title,
        oninput: (e) => { edit.title = e.target.value; syncButtons(); },
        onkeydown: (e) => { if (e.key === 'Enter') saveTask(); },
      }),
      h('label', { for: 'f-desc' }, 'Description'),
      h('textarea', {
        id: 'f-desc', class: 'field', 'data-field': 'description',
        oninput: (e) => { edit.description = e.target.value; syncButtons(); },
      }, edit.description),
      h('div', { class: 'actions' },
        h('button', { id: 'b-save', class: 'btn primary', hidden: !dirty, onclick: saveTask }, 'Save'),
        h('span', { id: 's-saved', class: 'saved-note', hidden: dirty || !savedNote }, '✓ Saved'),
      ),
      h('h2', { class: 'section-title' }, 'Details'),
      tagsPicker(t),
      h('div', { class: 'setting' },
        h('label', { for: 'f-url' }, 'Link'),
        h('input', {
          id: 'f-url', class: 'field', type: 'text', 'data-field': 'url', value: t.url || '', placeholder: 'https://github.com/…/pull/12',
          onchange: (e) => {
            const v = e.target.value.trim();
            if (v && !/^https?:\/\//i.test(v)) return showError('The link must start with http:// or https://');
            post({ type: 'update', id: t.id, url: v });
          },
        }),
        h('div', { class: 'hint' }, 'A pull request or any page about this task.')),
      h('div', { class: 'setting' },
        h('label', { class: 'check' },
          h('input', { type: 'checkbox', 'data-field': 'human', checked: !!t.human, onchange: (e) => post({ type: 'update', id: t.id, human: e.target.checked }) }),
          ' Needs a human'),
        h('div', { class: 'hint' }, 'Marks work an agent should leave to you.')),
      waitsPicker(t, detail),
      h('h2', { class: 'section-title' }, 'Images (' + (detail.images || []).length + ')'),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: pickImages }, 'Add image…'),
        h('button', { class: 'btn', onclick: pasteImageFromButton }, 'Paste image')),
      h('div', { class: 'images', 'aria-label': 'Attached images' },
        (detail.images || []).length === 0 && h('div', { class: 'empty' }, 'Paste (Cmd/Ctrl+V), drop or add an image'),
        (detail.images || []).map((im) => {
          const src = serverUrl.replace(/\/+$/, '') + '/images/' + encodeURIComponent(im.file);
          return h('div', { class: 'image-wrap' },
            h('a', { class: 'image', href: src, title: 'Open full size', onclick: (e) => { e.preventDefault(); post({ type: 'openLink', url: src }); } },
              h('img', { src, alt: 'Attached image ' + im.id, loading: 'lazy' })),
            h('button', {
              class: 'image-remove', title: 'Remove image', 'aria-label': 'Remove image ' + im.id,
              onclick: () => post({ type: 'removeImage', id: t.id, imageId: im.id }),
            }, '×'));
        })),
      h('h2', { class: 'section-title' }, 'Comments (' + detail.comments.length + ')'),
      h('div', { class: 'comments' },
        detail.comments.length === 0 && h('div', { class: 'empty' }, 'No comments yet'),
        detail.comments.map((c) =>
          h('div', { class: isMine(c.author) ? 'comment' : 'comment ai' },
            h('div', { class: 'who' },
              h('strong', {}, isMine(c.author) ? 'You' : c.author), ' ',
              !isMine(c.author) && h('span', { class: 'badge-ai', title: 'Added by an AI agent or another client' }, 'AI'), ' ',
              h('time', { datetime: c.created_at, title: new Date(c.created_at).toLocaleString() }, relTime(c.created_at))),
            h('div', { class: 'text' }, linkedText(c.body))))),
      h('textarea', {
        id: 'f-comment', class: 'field small', 'data-field': 'comment', rows: 3,
        'aria-label': 'Add a comment', placeholder: 'Add a comment (Ctrl/Cmd+Enter to send)',
        oninput: (e) => { edit.comment = e.target.value; syncButtons(); },
        onkeydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendComment(); } },
      }, edit.comment),
      h('div', { class: 'actions' },
        h('button', { id: 'b-comment', class: edit.comment.trim() ? 'btn primary' : 'btn', disabled: !edit.comment.trim(), onclick: sendComment }, 'Comment')),
      h('div', { class: 'danger-zone' },
        h('button', { class: 'btn danger', onclick: () => post({ type: 'delete', id: t.id }) }, 'Delete card')),
    )];
  }

  // "/" jumps to the search field, like on GitHub.
  window.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || openId !== null) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const el = app.querySelector('.search');
    if (el) { e.preventDefault(); el.focus(); el.select(); }
  });

  // ---- attach images: paste (Cmd/Ctrl+V) or drop onto the open card ----
  const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
  const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
  function attachImageFile(file) {
    if (openId === null || !file || !IMAGE_TYPES.includes(file.type)) return false;
    if (file.size > MAX_IMAGE_BYTES) { showError('Image is larger than 10 MB'); return true; }
    const id = openId;
    const reader = new FileReader();
    reader.onload = () => {
      const data = String(reader.result).split(',')[1] || '';
      post({ type: 'addImage', id, mime: file.type, data });
    };
    reader.readAsDataURL(file);
    return true;
  }
  /** An image on the clipboard: `files` first, then `items` (some hosts fill only one of them). */
  function imageFromClipboard(data) {
    const fromFiles = [...(data.files || [])].find((f) => IMAGE_TYPES.includes(f.type));
    if (fromFiles) return fromFiles;
    for (const item of data.items || []) {
      if (item.kind === 'file' && IMAGE_TYPES.includes(item.type)) {
        const f = item.getAsFile();
        if (f) return f;
      }
    }
    return null;
  }
  // Capture phase: runs before a text field handles the paste, wherever focus is in the card.
  window.addEventListener('paste', (e) => {
    if (openId === null || !e.clipboardData) return;
    const file = imageFromClipboard(e.clipboardData);
    // Plain text pastes keep working: only an image on the clipboard is intercepted.
    if (file && attachImageFile(file)) e.preventDefault();
  }, true);

  /** Fallback for hosts where Cmd+V never reaches the page: read the clipboard on a button press. */
  async function pasteImageFromButton() {
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => IMAGE_TYPES.includes(t));
        if (type) { attachImageFile(new File([await item.getType(type)], 'pasted', { type })); return; }
      }
      showError('No image on the clipboard. Copy an image first.');
    } catch {
      showError('Could not read the clipboard here. Use Add image instead.');
    }
  }

  /** Pick image files from disk. */
  function pickImages() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = IMAGE_TYPES.join(',');
    input.multiple = true;
    input.onchange = () => {
      for (const f of input.files) {
        if (!attachImageFile(f)) showError('Only PNG, JPEG, GIF and WebP images can be attached');
      }
    };
    input.click();
  }
  window.addEventListener('dragover', (e) => {
    if (openId !== null && [...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault();
  });
  window.addEventListener('drop', (e) => {
    if (openId === null) return;
    const files = [...(e.dataTransfer?.files || [])].filter((f) => IMAGE_TYPES.includes(f.type));
    if (files.length === 0) return;
    e.preventDefault();
    files.forEach(attachImageFile);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && settingsOpen) closeSettingsPage();
  });

  window.addEventListener('keydown', (e) => {
    if (openId === null) return;
    if (e.key === 'Escape') {
      if (confirmDiscard) { confirmDiscard = false; render(true); } else requestClose();
    } else if (e.key === 'Tab') {
      // Keep focus inside the drawer while it is open.
      const items = [...app.querySelectorAll('.drawer button:not([disabled]):not([hidden]), .drawer input, .drawer textarea, .drawer select, .drawer a')];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const cur = document.activeElement;
      if (!app.querySelector('.drawer')?.contains(cur)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && cur === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
    }
  });

  // ---- drag and drop between and within columns ----
  function cardsOf(columnEl) {
    return [...columnEl.querySelectorAll('.card')].map((el) => {
      const r = el.getBoundingClientRect();
      return { id: Number(el.dataset.id), mid: r.top + r.height / 2, el };
    });
  }

  function clearMarks() {
    for (const el of app.querySelectorAll('.drop-target, .drop-before, .drop-end')) {
      el.classList.remove('drop-target', 'drop-before', 'drop-end');
    }
  }

  // ---- horizontal scroll minimap (only shown when the board overflows) ----
  const MM_WIDTH = 120;
  let mmObserver = null;

  function minimapView() {
    return h('div', { class: 'minimap', role: 'group', 'aria-label': 'Board scroll position', hidden: true },
      h('div', { class: 'mm-track' },
        h('div', {
          class: 'mm-view', role: 'scrollbar', 'aria-orientation': 'horizontal', 'aria-label': 'Scroll the board sideways',
          'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', tabindex: 0,
        })));
  }

  function setupMinimap() {
    const board = app.querySelector('.board');
    const mm = app.querySelector('.minimap');
    const track = app.querySelector('.mm-track');
    const view = app.querySelector('.mm-view');
    if (mmObserver) { mmObserver.disconnect(); mmObserver = null; }
    if (!board || !mm || !track || !view) return;

    // `full` rebuilds the column bars (needed on resize); scrolling only moves the viewport.
    const update = (full) => {
      const g = window.KanzoMinimap.geometry({
        scrollWidth: board.scrollWidth, clientWidth: board.clientWidth, scrollLeft: board.scrollLeft, width: MM_WIDTH,
      });
      mm.hidden = !g.visible;
      if (!g.visible) return;
      view.style.left = g.left + 'px';
      view.style.width = g.width + 'px';
      const max = board.scrollWidth - board.clientWidth;
      view.setAttribute('aria-valuenow', String(Math.round((board.scrollLeft / Math.max(1, max)) * 100)));
      if (full !== true && track.querySelector('.mm-col')) return;
      // One bar per column, positioned like the real columns.
      const boardLeft = board.getBoundingClientRect().left;
      const cols = [...board.querySelectorAll('.column')];
      track.querySelectorAll('.mm-col').forEach((el) => el.remove());
      for (const col of cols) {
        const r = col.getBoundingClientRect();
        const x = r.left - boardLeft + board.scrollLeft;
        const bar = h('div', { class: 'mm-col', 'aria-hidden': 'true', title: col.dataset.status });
        bar.style.left = (x / board.scrollWidth) * MM_WIDTH + 'px';
        bar.style.width = Math.max(2, (r.width / board.scrollWidth) * MM_WIDTH - 1) + 'px';
        track.insertBefore(bar, view);
      }
    };

    const scrollToPointer = (e) => {
      const x = e.clientX - track.getBoundingClientRect().left;
      board.scrollLeft = window.KanzoMinimap.scrollLeftFor({
        pointerX: Math.min(MM_WIDTH, Math.max(0, x)), width: MM_WIDTH,
        scrollWidth: board.scrollWidth, clientWidth: board.clientWidth,
      });
    };
    track.addEventListener('pointerdown', (e) => { track.setPointerCapture(e.pointerId); scrollToPointer(e); });
    track.addEventListener('pointermove', (e) => { if (track.hasPointerCapture(e.pointerId)) scrollToPointer(e); });
    view.addEventListener('keydown', (e) => {
      const step = Math.max(80, board.clientWidth / 2);
      if (e.key === 'ArrowLeft') board.scrollBy({ left: -step });
      else if (e.key === 'ArrowRight') board.scrollBy({ left: step });
      else if (e.key === 'Home') board.scrollTo({ left: 0 });
      else if (e.key === 'End') board.scrollTo({ left: board.scrollWidth });
      else return;
      e.preventDefault();
    });

    board.addEventListener('scroll', () => update(false), { passive: true });
    mmObserver = new ResizeObserver(() => update(true));
    mmObserver.observe(board);
    update(true);
  }

  /** Always release the drag lock: otherwise renders stay blocked. */
  function endDrag() {
    if (dragId === null) return;
    dragId = null;
    clearMarks();
    app.querySelectorAll('.dragging').forEach((el) => el.classList.remove('dragging'));
    if (pendingRender) { pendingRender = false; render(true); }
  }
  window.addEventListener('drop', endDrag);
  window.addEventListener('dragend', endDrag);

  function afterRender() {
    ensureTabStop();
    setupMinimap();
    for (const cardEl of app.querySelectorAll('.card')) {
      cardEl.addEventListener('dragstart', (e) => {
        dragId = Number(cardEl.dataset.id);
        cardEl.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(dragId));
      });
      cardEl.addEventListener('dragend', endDrag);
    }
    for (const col of app.querySelectorAll('.column')) {
      col.addEventListener('dragover', (e) => {
        if (dragId === null) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        clearMarks();
        col.classList.add('drop-target');
        const cards = cardsOf(col);
        const before = window.KanzoDrop.pickBefore(cards, e.clientY, dragId);
        const target = cards.find((c) => c.id === before);
        if (target) target.el.classList.add('drop-before');
        else col.querySelector('.cards')?.classList.add('drop-end');
      });
      col.addEventListener('dragleave', (e) => {
        if (!col.contains(e.relatedTarget)) clearMarks();
      });
      col.addEventListener('drop', (e) => {
        if (dragId === null) return;
        e.preventDefault();
        const before = window.KanzoDrop.pickBefore(cardsOf(col), e.clientY, dragId);
        const msg = { type: 'move', id: dragId, status: col.dataset.status };
        if (before !== undefined) msg.before = before;
        post(msg);
        endDrag();
      });
    }
  }

  // ---- messages from the extension host ----
  window.addEventListener('message', (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;
    switch (msg.type) {
      case 'state': {
        const was = state.kind;
        state = msg.state;
        if (was === 'unreachable' && state.kind === 'unreachable') {
          // Still offline: only refresh the status line (no rebuild, no flicker).
          if (retryPending) announce('Still not reachable');
          retryPending = false;
          const el = document.getElementById('offline-status');
          if (el) el.textContent = offlineStatusText();
          break;
        }
        if (was === 'unreachable') { retryPending = false; if (state.kind === 'ready') announce('Connected to Kanzo'); }
        // The open task may have changed elsewhere: refetch its detail.
        if (openId !== null && state.kind === 'ready' && state.board.changes !== detailChanges) {
          detailChanges = state.board.changes;
          post({ type: 'openTask', id: openId });
        }
        render(false);
        break;
      }
      case 'detail': {
        if (msg.detail.task.id !== openId) break;
        const first = edit.id !== openId;
        detail = msg.detail;
        serverUrl = msg.serverUrl || serverUrl;
        if (first) {
          edit = { id: openId, title: detail.task.title, description: detail.task.description, comment: '' };
          focusTitle = true;
        } else {
          // Adopt remote changes only in fields the user has not touched.
          if (edit.title === base.title) edit.title = detail.task.title;
          if (edit.description === base.description) edit.description = detail.task.description;
        }
        base = { title: detail.task.title, description: detail.task.description };
        if (savePending && !taskDirty()) { savePending = false; flashSaved(); }
        if (closeAfterSave && !taskDirty()) { closeDrawer(); break; }
        render(true);
        break;
      }
      case 'focusTask':
        // From the sidebar. Never discard text the user is typing.
        if (Number.isInteger(msg.id) && msg.id !== openId && !hasUnsaved()) openTask(msg.id);
        break;
      case 'deleted':
        if (msg.id === openId) closeDrawer();
        break;
      case 'settings':
        if (!settingsOpen) break;
        if (msg.saved) { closeSettingsPage(); break; }
        settingsDraft = { ...msg.values };
        render(true);
        break;
      case 'error':
        closeAfterSave = false;
        savePending = false;
        showError(msg.message);
        break;
    }
  });

  render(true);
  post({ type: 'ready' });
})();
