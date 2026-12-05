// Pure helper for drag and drop ordering. Loaded as a plain script in the
// webview (exposes window.KanzoDrop) and via require() in unit tests.
(function (root) {
  /**
   * Which card should the dragged card land in front of?
   * @param {{id:number, mid:number}[]} cards  cards of the target column, top to bottom
   *        (`mid` = vertical midpoint of the card on screen)
   * @param {number} y         pointer Y on screen
   * @param {number} draggedId id of the card being dragged (ignored as a target)
   * @returns {number|undefined} id to pass as `before`, or undefined to append at the end
   */
  function pickBefore(cards, y, draggedId) {
    for (const c of cards) {
      if (c.id === draggedId) continue;
      if (y < c.mid) return c.id;
    }
    return undefined;
  }

  const api = { pickBefore };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KanzoDrop = api;
})(typeof window !== 'undefined' ? window : globalThis);
