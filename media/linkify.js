// Split comment text into plain and link tokens. No HTML is produced: the
// caller builds DOM nodes, so text can never be interpreted as markup.
// Loaded as a plain script in the webview (window.KanzoLinkify) and via
// require() in unit tests.
(function (root) {
  const RE = new RegExp(
    // [label](url) with http, https or file URLs
    '\\[([^\\]\\n]+)\\]\\(((?:https?|file):\\/\\/[^\\s)]+)\\)' +
    // or a bare URL (trailing punctuation is not part of it)
    '|((?:https?|file):\\/\\/[^\\s<>]*[^\\s<>.,;:!?\'")\\]])',
    'g',
  );

  /** @returns {{text:string, url?:string}[]} */
  function linkify(input) {
    const out = [];
    let last = 0;
    for (const m of input.matchAll(RE)) {
      if (m.index > last) out.push({ text: input.slice(last, m.index) });
      if (m[2]) out.push({ text: m[1], url: m[2] });
      else out.push({ text: m[3], url: m[3] });
      last = m.index + m[0].length;
    }
    if (last < input.length) out.push({ text: input.slice(last) });
    return out;
  }

  const api = { linkify };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KanzoLinkify = api;
})(typeof window !== 'undefined' ? window : globalThis);
