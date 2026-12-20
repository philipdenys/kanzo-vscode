// Pure helpers for the card fields: tags, and the "waits on" picker.
// Loaded as a plain script in the webview (window.KanzoFields) and via require() in tests.
//
// The server READS tags as an array and waits_on as a list of tasks, but WRITES both as
// one string: tags as "a, b", waits_on as "12, other#7". A waits_on id it does not know
// is dropped without an error, so "waits on" is picked from tasks that exist, not typed.
(function (root) {
  /** "a, b ,a" -> ["a","b"]: trimmed, no empties, no duplicates. */
  function parseTags(text) {
    var out = [];
    String(text || '').split(',').forEach(function (raw) {
      var t = raw.trim();
      if (t && out.indexOf(t) === -1) out.push(t);
    });
    return out;
  }

  /** A stable hue (0-359) for a tag name, so the same tag has the same colour everywhere. */
  function tagHue(tag) {
    var h = 0;
    var t = String(tag).toLowerCase();
    for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0;
    return h % 360;
  }

  /** Every tag used on the board, most used first, for suggestions. */
  function boardTags(tasks) {
    var count = {};
    tasks.forEach(function (t) { (t.tags || []).forEach(function (g) { count[g] = (count[g] || 0) + 1; }); });
    return Object.keys(count).sort(function (a, b) { return count[b] - count[a] || a.localeCompare(b); });
  }

  /** "12" for a task of this project, "slug#12" for one of another project: the form the server writes. */
  function refOf(w, project) {
    return w.project && w.project !== project ? w.project + '#' + w.id : String(w.id);
  }

  /** A title cut to max characters, with an ellipsis. */
  function excerpt(text, max) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    return t.length > max ? t.slice(0, Math.max(1, max - 1)).trimEnd() + '\u2026' : t;
  }

  /**
   * Tasks matching a typed query: every word must appear in the title, description, tags or "#id".
   * Title matches come first, then newer tasks. Tasks in excludeIds are left out.
   */
  function searchTasks(tasks, query, excludeIds, limit) {
    var words = String(query || '').toLowerCase().replace(/#/g, '').split(/\s+/).filter(Boolean);
    var out = [];
    tasks.forEach(function (t) {
      if (excludeIds.indexOf(t.id) !== -1) return;
      var title = (t.title || '').toLowerCase();
      var hay = (t.id + ' ' + title + ' ' + (t.description || '') + ' ' + (t.tags || []).join(' ')).toLowerCase();
      if (!words.every(function (w) { return hay.indexOf(w) !== -1; })) return;
      out.push({ task: t, inTitle: words.every(function (w) { return title.indexOf(w) !== -1 || String(t.id) === w; }) });
    });
    out.sort(function (a, b) { return (b.inTitle - a.inTitle) || (b.task.id - a.task.id); });
    return out.slice(0, limit).map(function (x) { return x.task; });
  }

  var api = { tagHue: tagHue, boardTags: boardTags, parseTags: parseTags, refOf: refOf, excerpt: excerpt, searchTasks: searchTasks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KanzoFields = api;
})(typeof window !== 'undefined' ? window : globalThis);
