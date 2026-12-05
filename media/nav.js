// Pure helper for arrow-key navigation between cards. Loaded as a plain
// script in the webview (window.KanzoNav) and via require() in unit tests.
(function (root) {
  /**
   * @param {number[][]} columns  card ids per column, top to bottom (visible cards only)
   * @param {number} currentId    the focused card
   * @param {string} key          ArrowUp | ArrowDown | ArrowLeft | ArrowRight | Home | End
   * @returns {number|undefined}  id of the card to focus, or undefined to stay put
   */
  function nextCard(columns, currentId, key) {
    let ci = -1;
    let ri = -1;
    columns.forEach((col, c) => {
      const r = col.indexOf(currentId);
      if (r !== -1) { ci = c; ri = r; }
    });
    if (ci === -1) return undefined;
    const col = columns[ci];
    switch (key) {
      case 'ArrowUp': return ri > 0 ? col[ri - 1] : undefined;
      case 'ArrowDown': return ri < col.length - 1 ? col[ri + 1] : undefined;
      case 'Home': return ri !== 0 ? col[0] : undefined;
      case 'End': return ri !== col.length - 1 ? col[col.length - 1] : undefined;
      case 'ArrowLeft':
      case 'ArrowRight': {
        const step = key === 'ArrowLeft' ? -1 : 1;
        // Nearest non-empty neighbouring column; land on the same row, clamped.
        for (let c = ci + step; c >= 0 && c < columns.length; c += step) {
          if (columns[c].length > 0) return columns[c][Math.min(ri, columns[c].length - 1)];
        }
        return undefined;
      }
      default: return undefined;
    }
  }

  const api = { nextCard };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KanzoNav = api;
})(typeof window !== 'undefined' ? window : globalThis);
