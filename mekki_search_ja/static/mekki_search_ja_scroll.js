/*
 * mekki-search-ja: on a page opened from the search results, highlight the
 * query words and scroll to the first one.
 *
 * This replaces the highlighting of sphinx_highlight.js on these pages, which
 *
 * - does nothing with a theme that loads searchtools.js on every page, as it
 *   takes each page for the search page;
 * - stops with an error at a word in an SVG image without a size (an icon),
 *   and at a text with thousands of matches;
 * - does not find the words that inline markup splits, such as "Load Address"
 *   in ``Load Address``, nor any words with spaces.
 */
(() => {
  // The search page keeps the words without spaces for sphinx_highlight.js, and
  // those with spaces apart. Take them before sphinx_highlight.js does.
  const url = new URL(window.location);
  const words = (
    localStorage.getItem("sphinx_highlight_terms")
    || url.searchParams.get("highlight")
    || ""
  )
    .split(/\s+/)
    .filter((word) => word);
  try {
    words.push(...(JSON.parse(localStorage.getItem("mekki_search_ja_phrases")) || []));
  } catch (e) {}
  localStorage.removeItem("sphinx_highlight_terms");
  localStorage.removeItem("mekki_search_ja_phrases");
  if (url.searchParams.has("highlight")) {
    url.searchParams.delete("highlight");
    window.history.replaceState({}, "", url);
  }
  if (words.length === 0) return;

  // The elements that do not end a run of text; any other element does.
  const INLINE =
    "a, abbr, b, bdi, bdo, cite, code, del, dfn, em, i, ins, kbd, label, mark, q, s, samp, small, span, "
    + "strong, sub, sup, tt, u, var, wbr";
  // The elements whose text is left alone; scripts draw the formulas and the diagrams from it.
  const SKIPPED = "button, select, textarea, script, style, svg, .nohighlight, .math, .mermaid";

  /** The runs of text of *root*, each a list of text nodes with no block element between them. */
  const textRuns = (root) => {
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      (node) =>
        node.nodeType === Node.ELEMENT_NODE && node.matches(SKIPPED)
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT,
    );
    const blockOf = (node) => {
      let element = node.parentElement;
      while (element !== root && element.matches(INLINE)) element = element.parentElement;
      return element;
    };
    const runs = [];
    let block = null; // the block element of the current run
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.nodeType === Node.ELEMENT_NODE) {
        if (!node.matches(INLINE)) block = null;
      } else if (blockOf(node) === block) {
        runs[runs.length - 1].push(node);
      } else {
        block = blockOf(node);
        runs.push([node]);
      }
    }
    return runs;
  };

  /** Highlight the words in *root*; returns the element to scroll to, or null. */
  const highlight = (root) => {
    // the longest first, so that "a" does not take a part of "address"
    const pattern = words
      .sort((a, b) => b.length - a.length)
      .map((word) => word.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&").replace(/\s+/g, "\\s+"))
      .join("|");
    const re = new RegExp(pattern, "giu");
    let first = null;
    let firstMajor = null; // not a single character other than a kanji, which is all over a page
    for (const nodes of textRuns(root)) {
      const matches = [...nodes.map((node) => node.nodeValue).join("").matchAll(re)].map((m) => ({
        start: m.index,
        end: m.index + m[0].length,
        major: /..|\p{Script=Han}/su.test(m[0]),
      }));
      let next = 0; // the first match that does not end before the node
      let offset = 0; // the place of the node in the run
      for (const node of nodes) {
        if (!node.nodeValue) continue;
        const end = offset + node.nodeValue.length;
        const parts = [];
        while (next < matches.length && matches[next].end <= offset) next++;
        for (let i = next; i < matches.length && matches[i].start < end; i++)
          parts.push({
            start: Math.max(matches[i].start, offset) - offset,
            end: Math.min(matches[i].end, end) - offset,
            major: matches[i].major,
          });
        offset = end;
        // from the last one, so that the places of the others stay
        const spans = parts.reverse().map((part) => {
          const text = node.splitText(part.start);
          text.splitText(part.end - part.start);
          const span = document.createElement("span");
          span.className = "highlighted";
          text.replaceWith(span);
          span.append(text);
          return { span, major: part.major };
        });
        spans.reverse();
        if (!first && spans.length > 0) first = spans[0].span;
        if (!firstMajor) firstMajor = spans.find(({ major }) => major)?.span || null;
      }
    }
    return firstMajor || first;
  };

  const onReady = () => {
    // Not on the search page, which highlights its results.
    if (document.getElementById("search-results")) return;
    if (typeof SPHINX_HIGHLIGHT_ENABLED === "undefined" || !SPHINX_HIGHLIGHT_ENABLED) return;
    const match = highlight(document.querySelector('[role="main"]') || document.body);

    // the link that sphinx_highlight.js adds to the search box of the sidebar
    const searchBox = document.getElementById("searchbox");
    if (searchBox && typeof SphinxHighlight !== "undefined") {
      const link = document.createElement("a");
      link.href = "javascript:SphinxHighlight.hideSearchWords()";
      link.textContent = Documentation.gettext("Hide Search Matches");
      const paragraph = document.createElement("p");
      paragraph.className = "highlight-link";
      paragraph.append(link);
      searchBox.append(paragraph);
    }

    // A page whose address has a fragment, such as a result that is a section, keeps its place.
    if (match && !window.location.hash) match.scrollIntoView({ block: "center" });
  };
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", onReady);
  else onReady();
})();
