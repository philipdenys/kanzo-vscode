// Pure geometry for the horizontal-scroll minimap. Loaded as a plain script in
// the webview (window.KanzoMinimap) and via require() in unit tests.
(function (root) {
  /**
   * Where to draw the viewport rectangle inside a minimap of `width` px.
   * @returns {{visible:boolean, left:number, width:number}}
   *   visible is false when everything fits (nothing to scroll).
   */
  function geometry({ scrollWidth, clientWidth, scrollLeft, width }) {
    if (!(scrollWidth > 0) || scrollWidth <= clientWidth + 1) return { visible: false, left: 0, width };
    const w = Math.max(8, (clientWidth / scrollWidth) * width);
    const maxLeft = width - w;
    const left = Math.min(maxLeft, Math.max(0, (scrollLeft / scrollWidth) * width));
    return { visible: true, left, width: w };
  }

  /**
   * scrollLeft that centres the viewport on a pointer position inside the minimap.
   * @param {number} pointerX x inside the minimap, 0..width
   */
  function scrollLeftFor({ pointerX, width, scrollWidth, clientWidth }) {
    const max = Math.max(0, scrollWidth - clientWidth);
    const centre = (pointerX / width) * scrollWidth;
    return Math.min(max, Math.max(0, centre - clientWidth / 2));
  }

  const api = { geometry, scrollLeftFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KanzoMinimap = api;
})(typeof window !== 'undefined' ? window : globalThis);
