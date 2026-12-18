// Pure helpers for task priority. Loaded as a plain script in the webview
// (window.KanzoPriority) and via require() in unit tests.
//
// The server READS priority as a number (0 = P0 highest ... 3 = P3, absent when
// unset) but only WRITES it as a string ("P0".."P3", or "" to clear).
(function (root) {
  var LABELS = ['P0', 'P1', 'P2', 'P3'];
  /** A task with no priority counts as P2, as in upstream Kanzo. */
  var DEFAULT_RANK = 2;

  /** 0..3 -> "P0".."P3"; anything else (unset) -> "". */
  function labelOf(n) {
    return Number.isInteger(n) && n >= 0 && n <= 3 ? LABELS[n] : '';
  }

  /** The rank used for sorting: lower sorts first, unset counts as P2. */
  function rankOf(n) {
    return Number.isInteger(n) && n >= 0 && n <= 3 ? n : DEFAULT_RANK;
  }

  /** Array.sort comparator: higher priority first, then the existing column order. */
  function compareTasks(a, b) {
    return rankOf(a.priority) - rankOf(b.priority) || a.position - b.position;
  }

  var api = { LABELS: LABELS, labelOf: labelOf, rankOf: rankOf, compareTasks: compareTasks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KanzoPriority = api;
})(typeof window !== 'undefined' ? window : globalThis);
