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

  // ---- UI state that must survive re-renders ----
  let state = { kind: 'idle' };
  let lastRendered = null; // "<project>|<changes>" of the last full render
  let adding = null; // status whose add-form is open
  let draft = ''; // text in that add-form
  let toast = '';
  let toastTimer;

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
    const active = document.activeElement;
    const focusField = active && active.dataset ? active.dataset.field : undefined;
    const selStart = active && 'selectionStart' in active ? active.selectionStart : null;
    app.replaceChildren(...view());
    if (focusField) {
      const el = app.querySelector('[data-field="' + focusField + '"]');
      if (el) {
        el.focus();
        if (selStart !== null && el.setSelectionRange) el.setSelectionRange(selStart, selStart);
      }
    } else if (adding) {
      const input = app.querySelector('.add-form input');
      if (input) { input.focus(); input.setSelectionRange(draft.length, draft.length); }
    }
    afterRender();
  }

  function view() {
    switch (state.kind) {
      case 'idle':
      case 'loading':
        return [center('Loading board…')];
      case 'unreachable':
        return [center(
          h('strong', {}, 'Kanzo is not reachable'),
          h('div', {}, 'Could not connect to ', h('code', {}, state.url), '.'),
          h('div', {}, 'Start it with ', h('code', {}, 'kanzo --no-open'), ', then retry.'),
          h('div', {}, h('button', { class: 'btn primary', onclick: () => post({ type: 'retry' }) }, 'Retry')),
        )];
      case 'error':
        return [center(
          h('strong', {}, 'Something went wrong'),
          h('div', {}, state.message),
          h('div', {}, h('button', { class: 'btn primary', onclick: () => post({ type: 'retry' }) }, 'Retry'),
            ' ', h('button', { class: 'btn', onclick: () => post({ type: 'selectProject' }) }, 'Select project')),
        )];
      case 'ready':
        return [header(), boardView(), ...drawerView()];
    }
    return [];
  }

  function center(...children) {
    return h('div', { class: 'center' }, ...children);
  }

  function header() {
    return h('div', { class: 'header' },
      h('h1', {}, state.project),
      toast && h('span', { class: 'toast', role: 'alert' }, toast),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn', onclick: () => post({ type: 'selectProject' }) }, 'Switch project'),
      h('button', { class: 'btn', onclick: () => post({ type: 'retry' }) }, 'Refresh'),
    );
  }

  function boardView() {
    const { statuses, tasks } = state.board;
    return h('div', { class: 'board' }, statuses.map((status) => {
      const list = tasks.filter((t) => t.status === status).sort((a, b) => a.position - b.position);
      return column(status, list);
    }));
  }

  function column(status, list) {
    return h('section', { class: 'column', 'data-status': status, 'aria-label': status },
      h('div', { class: 'column-head' },
        h('span', {}, status),
        h('span', { class: 'count' }, list.length),
        h('span', { class: 'spacer' }),
        h('button', {
          class: 'icon-btn', title: 'Add card', 'aria-label': 'Add card to ' + status,
          onclick: () => { adding = status; draft = ''; render(true); },
        }, '+'),
      ),
      adding === status && addForm(status),
      h('div', { class: 'cards' },
        list.map(card),
        list.length === 0 && adding !== status && h('div', { class: 'empty' }, 'No cards'),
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
        type: 'text', placeholder: 'Card title', maxlength: 500, 'aria-label': 'Card title', value: draft,
        oninput: (e) => { draft = e.target.value; },
        onkeydown: (e) => { if (e.key === 'Escape') cancel(); },
      }),
      h('div', { class: 'row' },
        h('button', { type: 'submit', class: 'btn primary' }, 'Add'),
        h('button', { type: 'button', class: 'btn', onclick: cancel }, 'Cancel'),
      ),
    );
  }

  function card(task) {
    return h('article', {
      class: 'card', tabindex: 0, draggable: 'true', 'data-id': task.id,
      onclick: () => openTask(task.id),
      onkeydown: (e) => { if (e.key === 'Enter') openTask(task.id); },
    },
      h('div', { class: 'card-title' }, task.title),
      h('div', { class: 'card-meta' },
        h('span', { class: 'id' }, '#' + task.id),
        task.comments > 0 && h('span', {}, '💬 ' + task.comments),
        ...task.tags.map((t) => h('span', {}, t)),
      ),
    );
  }

  // ---- detail drawer ----
  let openId = null; // task shown in the drawer
  let detail = null; // TaskDetailResponse for openId, once loaded
  let edit = { id: null, title: '', description: '', comment: '' }; // unsaved text

  function openTask(id) {
    openId = id;
    detail = null;
    edit = { id: null, title: '', description: '', comment: '' };
    post({ type: 'openTask', id });
    render(true);
  }

  /** Update Save/Comment buttons while typing, without re-rendering (keeps focus). */
  function syncButtons() {
    if (!detail) return;
    const save = document.getElementById('b-save');
    if (save) {
      const dirty = edit.title !== detail.task.title || edit.description !== detail.task.description;
      save.disabled = !dirty;
      save.textContent = dirty ? 'Save' : 'Saved';
      save.className = dirty ? 'btn primary' : 'btn';
    }
    const comment = document.getElementById('b-comment');
    if (comment) comment.disabled = !edit.comment.trim();
  }

  function closeDrawer() {
    openId = null;
    detail = null;
    render(true);
  }

  function drawerView() {
    if (openId === null) return [];
    const backdrop = h('div', { class: 'drawer-backdrop', onclick: closeDrawer });
    if (!detail) {
      return [backdrop, h('aside', { class: 'drawer', role: 'dialog', 'aria-label': 'Task' },
        h('div', { class: 'top' }, h('span', { class: 'id' }, '#' + openId), h('span', { class: 'spacer' }),
          h('button', { class: 'btn', onclick: closeDrawer }, 'Close')),
        h('div', { class: 'empty' }, 'Loading…'))];
    }
    const t = detail.task;
    const dirty = edit.title !== t.title || edit.description !== t.description;
    const saveTask = () => {
      if (!edit.title.trim()) return showError('Title cannot be empty');
      post({ type: 'update', id: t.id, title: edit.title, description: edit.description });
    };
    const sendComment = () => {
      const body = edit.comment.trim();
      if (!body) return;
      edit.comment = '';
      post({ type: 'comment', id: t.id, body });
      render(true);
    };
    return [backdrop, h('aside', { class: 'drawer', role: 'dialog', 'aria-label': 'Task ' + t.id },
      h('div', { class: 'top' },
        h('span', { class: 'id' }, '#' + t.id + ' · ' + t.status),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn danger', onclick: () => post({ type: 'delete', id: t.id }) }, 'Delete'),
        h('button', { class: 'btn', onclick: closeDrawer }, 'Close'),
      ),
      h('label', { for: 'f-title' }, 'Title'),
      h('input', {
        id: 'f-title', class: 'field', type: 'text', maxlength: 500, 'data-field': 'title', value: edit.title,
        oninput: (e) => { edit.title = e.target.value; syncButtons(); },
        onkeydown: (e) => { if (e.key === 'Enter') saveTask(); },
      }),
      h('label', { for: 'f-desc' }, 'Description'),
      h('textarea', {
        id: 'f-desc', class: 'field', 'data-field': 'description',
        oninput: (e) => { edit.description = e.target.value; syncButtons(); },
      }, edit.description),
      h('div', { class: 'actions' }, h('button', { id: 'b-save', class: dirty ? 'btn primary' : 'btn', disabled: !dirty, onclick: saveTask }, dirty ? 'Save' : 'Saved')),
      h('h2', { class: 'section-title' }, 'Comments (' + detail.comments.length + ')'),
      h('div', { class: 'comments' }, detail.comments.map((c) =>
        h('div', { class: 'comment' },
          h('div', { class: 'who' }, c.author + ' · ' + new Date(c.created_at).toLocaleString()),
          h('div', { class: 'text' }, c.body)))),
      h('label', { for: 'f-comment' }, 'Add a comment (Ctrl/Cmd+Enter to send)'),
      h('textarea', {
        id: 'f-comment', class: 'field small', 'data-field': 'comment', rows: 3,
        oninput: (e) => { edit.comment = e.target.value; syncButtons(); },
        onkeydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendComment(); } },
      }, edit.comment),
      h('div', { class: 'actions' }, h('button', { id: 'b-comment', class: 'btn primary', disabled: !edit.comment.trim(), onclick: sendComment }, 'Comment')),
    )];
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openId !== null) closeDrawer();
  });

  // ---- drag and drop between and within columns ----
  function cardsOf(columnEl) {
    return [...columnEl.querySelectorAll('.card')].map((el) => {
      const r = el.getBoundingClientRect();
      return { id: Number(el.dataset.id), mid: r.top + r.height / 2, el };
    });
  }

  function clearMarks() {
    for (const el of app.querySelectorAll('.drop-target, .drop-before')) {
      el.classList.remove('drop-target', 'drop-before');
    }
  }

  function afterRender() {
    for (const cardEl of app.querySelectorAll('.card')) {
      cardEl.addEventListener('dragstart', (e) => {
        dragId = Number(cardEl.dataset.id);
        cardEl.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(dragId));
      });
      cardEl.addEventListener('dragend', () => {
        dragId = null;
        clearMarks();
        cardEl.classList.remove('dragging');
        if (pendingRender) { pendingRender = false; render(true); }
      });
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
        clearMarks();
        post(msg);
      });
    }
  }

  // ---- messages from the extension host ----
  window.addEventListener('message', (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;
    switch (msg.type) {
      case 'state':
        state = msg.state;
        render(false);
        break;
      case 'detail':
        if (msg.detail.task.id !== openId) break;
        detail = msg.detail;
        // Keep unsaved edits; only initialise when this task was just opened.
        if (edit.id !== openId) {
          edit = { id: openId, title: detail.task.title, description: detail.task.description, comment: '' };
        }
        render(true);
        break;
      case 'deleted':
        if (msg.id === openId) closeDrawer();
        break;
      case 'error':
        showError(msg.message);
        break;
    }
  });

  render(true);
  post({ type: 'ready' });
})();
