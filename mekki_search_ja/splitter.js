/*
 * mekki-search-ja: the JavaScript of the search page.
 *
 * Written into language_data.js, which the search page loads after
 * searchtools.js. The placeholders of the n-gram size and of the character
 * classes are replaced when the extension is loaded.
 */

const MEKKI_NGRAM_SIZE = __NGRAM_SIZE__;
const mekkiJaRunRe = /([__JA_CHARS__]+)/u;
const mekkiOneKanjiRe = /^[__KANJI_CHARS__]$/u;
const mekkiLineBreakRe = /(?<=[__JA_CHARS__])[ \t]*\n[ \t]*(?=[__JA_CHARS__])/gu;
// a word, or words joined by "-" or ".", which a query keeps whole
const mekkiWordRe = /[\p{Letter}\p{Number}_]+(?:[-.][\p{Letter}\p{Number}_]+)*/gu;
// a word of other text followed by a Japanese character, and the other way round
const mekkiWordJaRe = /((?:(?![__JA_CHARS__])[\p{Letter}\p{Number}_])+)([__JA_CHARS__])/gu;
const mekkiJaWordRe = /([__JA_CHARS__])((?:(?![__JA_CHARS__])[\p{Letter}\p{Number}_])+)/gu;
// the quotes that make one query word of the words between them
const MEKKI_QUOTES = '"＂“”';

/** NFKC, and no line break between Japanese characters (see normalize()). */
function mekkiNormalize(text) {
  return text.normalize("NFKC").replace(mekkiLineBreakRe, "");
}

function mekkiNgrams(run) {
  // split by code points, so that characters outside the BMP count as one
  const chars = Array.from(run);
  if (chars.length <= MEKKI_NGRAM_SIZE) return [run];
  const grams = [];
  for (let i = 0; i + MEKKI_NGRAM_SIZE <= chars.length; i++)
    grams.push(chars.slice(i, i + MEKKI_NGRAM_SIZE).join(""));
  return grams;
}

/** The terms of a query (see split()); replaces the one of searchtools.js. */
function splitQuery(query) {
  const text = mekkiNormalize(query);
  const terms = [];
  text.split(mekkiJaRunRe).forEach((part, i) => {
    // with a capturing group, the odd items are the runs of Japanese characters
    if (i % 2) terms.push(...mekkiNgrams(part));
    else terms.push(...(part.match(mekkiWordRe) || []));
  });
  // where a word of other text and a Japanese character meet (see boundary_terms())
  for (const m of text.matchAll(mekkiWordJaRe)) terms.push(m[1] + m[2]);
  for (const m of text.matchAll(mekkiJaWordRe)) terms.push(m[1] + m[2]);
  return terms;
}

/**
 * Text as it is compared with a query: normalized and lowercased, with each
 * run of white space made one space, but for the breaks between blocks (two
 * line breaks or more in the page texts), so that a query word in quotes does
 * not match across a title and a paragraph, or across two paragraphs.
 */
function mekkiComparableText(text) {
  return mekkiNormalize(text)
    .toLowerCase()
    .replace(/\s+/gu, (space) => ((space.match(/\n/gu) || []).length > 1 ? "\n\n" : " "));
}

/**
 * The words of a query as they are typed: the words between spaces, symbols
 * and punctuation included, and the words in quotes ("...", ＂...＂ or
 * “...”) as one word, spaces included (but for those at their ends). A
 * backslash makes the quote, white space or backslash after it a character
 * of the word, such as \" or "Load\ Address"; it stays before any other
 * character, as in C:\Users.
 */
function mekkiParseWords(query) {
  const words = [];
  let chars = []; // the characters of the word, each { c, escaped }
  let quoted = false;
  let started = false; // a word is started, even if still empty, as ""
  const endWord = () => {
    if (started) {
      // trim the white space at the ends of a word in quotes, but escaped spaces
      const trimmed = (x) => quoted && !x.escaped && /\s/u.test(x.c);
      let start = 0;
      let end = chars.length;
      while (start < end && trimmed(chars[start])) start++;
      while (end > start && trimmed(chars[end - 1])) end--;
      const word = chars
        .slice(start, end)
        .map((x) => x.c)
        .join("")
        .replace(/\s+/gu, " ");
      if (word) words.push(word);
    }
    chars = [];
    quoted = false;
    started = false;
  };
  const text = Array.from(query);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (
      c === "\\"
      && next !== undefined
      && (next === "\\" || MEKKI_QUOTES.includes(next) || /\s/u.test(next))
    ) {
      chars.push({ c: next, escaped: true });
      started = true;
      i++;
    } else if (MEKKI_QUOTES.includes(c)) {
      const closing = quoted;
      endWord();
      if (!closing) {
        quoted = true;
        started = true;
      }
    } else if (/\s/u.test(c) && !quoted) {
      endWord();
    } else {
      chars.push({ c, escaped: false });
      started = true;
    }
  }
  endWord();
  return words;
}

// an array before Sphinx 9, a Set since then
const mekkiStopwords = new Set(stopwords);

/**
 * The query words to highlight, to cut the summaries around, and to look
 * for in the page texts: normalized and lowercased. A single symbol is left
 * out, as nearly every page has it.
 */
function mekkiQueryWords(query) {
  const words = [];
  for (const parsed of mekkiParseWords(query)) {
    const word = mekkiComparableText(parsed).trim();
    if (
      (Array.from(word).length > 1 || splitQuery(word).length > 0)
      && !mekkiStopwords.has(word)
      && !words.includes(word)
    )
      words.push(word);
  }
  return words;
}

/**
 * Whether a query word is a single character other than a kanji, which is all
 * over a page: the summaries are cut around the other words, if any.
 */
function mekkiIsMinorWord(word) {
  return Array.from(word).length === 1 && !mekkiOneKanjiRe.test(word);
}

/**
 * The query words that the index cannot match as they are: split into
 * several terms, whose places in a page the index does not know, or with
 * symbols, which the index does not have. A page must have them whole, so
 * that a query word matches only the text written as it is, as if the query
 * were split at white space only.
 */
function mekkiWordsToCheck(query) {
  return mekkiQueryWords(query).filter((word) => {
    const terms = new Set(splitQuery(word).map((term) => term.toLowerCase()));
    return terms.size > 1 || !terms.has(word);
  });
}

if (typeof Search !== "undefined") {
  // the words of the last query (see mekkiQueryWords)
  let mekkiLastWords = [];
  const mekkiTexts = () => window.MEKKI_SEARCH_JA_TEXTS || {};
  // The kind of the results of the full-text search. Sphinx 8.0 and 8.1 have no
  // kinds and ignore this one; their other results then have none.
  const mekkiTextKind = typeof SearchResultKind === "undefined" ? "text" : SearchResultKind.text;

  /*
   * Put back the terms of digits only, which searchtools.js drops, as the
   * index has them, and highlight the query words whole instead of their
   * terms, which would also be highlighted where they stand alone.
   * searchtools.js joins the words to highlight with spaces for the page that
   * is opened, so the words with spaces are kept apart for
   * mekki_search_ja_scroll.js. The longest words come first: "a" highlighted
   * first would split "data", which could then not be highlighted whole.
   */
  const mekkiParseQuery = Search._parseQuery;
  Search._parseQuery = (query) => {
    const parsed = mekkiParseQuery(query);
    for (const term of splitQuery(query.toLowerCase().trim()))
      if (/^\d+$/.test(term) && !mekkiStopwords.has(term)) parsed[1].add(term);
    mekkiLastWords = mekkiQueryWords(query);
    const highlightWords = [...mekkiLastWords].sort((a, b) => b.length - a.length);
    parsed[3] = new Set(highlightWords);
    if (typeof SPHINX_HIGHLIGHT_ENABLED !== "undefined" && SPHINX_HIGHLIGHT_ENABLED) {
      localStorage.setItem(
        "sphinx_highlight_terms",
        highlightWords.filter((word) => !word.includes(" ")).join(" "),
      );
      localStorage.setItem(
        "mekki_search_ja_phrases",
        JSON.stringify(highlightWords.filter((word) => word.includes(" "))),
      );
    }
    return parsed;
  };

  /*
   * The full-text search, in place of the one of searchtools.js, which
   *
   * - matches a term of three or more characters partially only when the
   *   index does not have it whole, so "qlx" would not find "qlx42";
   * - does not require the terms shorter than three characters when the
   *   query has longer ones, and then compares only the number of the terms
   *   that a page has with the number of the longer ones, so "sphinx 森"
   *   would also find the pages that have "森" but not "sphinx".
   *
   * Here every term matches partially too, whatever its length, and every term
   * is required. A page gets the highest score of each term (searchtools.js
   * keeps the last one, which would let a partial match lower the score of a
   * whole one), and the highest of the terms, as in searchtools.js.
   */
  Search.performTermsSearch = (searchTerms, excludedTerms) => {
    const index = Search._index;
    const hasKey = (mapping, key) => Object.prototype.hasOwnProperty.call(mapping, key);
    const filesOf = (files) => [files].flat();

    // the (highest) score of each file that has the term
    const scoresOf = (term) => {
      const records = [];
      if (hasKey(index.terms, term)) records.push([index.terms[term], Scorer.term]);
      if (hasKey(index.titleterms, term)) records.push([index.titleterms[term], Scorer.title]);
      for (const key of Object.keys(index.terms))
        if (key !== term && key.includes(term))
          records.push([index.terms[key], Scorer.partialTerm]);
      for (const key of Object.keys(index.titleterms))
        if (key !== term && key.includes(term))
          records.push([index.titleterms[key], Scorer.partialTitle]);
      const scores = new Map();
      for (const [files, score] of records)
        for (const file of filesOf(files))
          if (!(scores.get(file) >= score)) scores.set(file, score);
      return scores;
    };

    const terms = [...searchTerms];
    const scoresByTerm = new Map(terms.map((term) => [term, scoresOf(term)]));
    const excludedFiles = new Set();
    for (const term of excludedTerms)
      for (const mapping of [index.terms, index.titleterms])
        if (hasKey(mapping, term)) filesOf(mapping[term]).forEach((file) => excludedFiles.add(file));

    const files = new Set();
    for (const scores of scoresByTerm.values()) for (const file of scores.keys()) files.add(file);
    const results = [];
    for (const file of files) {
      if (excludedFiles.has(file)) continue;
      if (!terms.every((term) => scoresByTerm.get(term).has(file))) continue;
      const score = Math.max(
        ...terms.map((term) => scoresByTerm.get(term).get(file)),
      );
      results.push([
        index.docnames[file],
        index.titles[file],
        "",
        null,
        score,
        index.filenames[file],
        mekkiTextKind,
      ]);
    }
    return results;
  };

  /*
   * The line with the number of results is empty on Japanese pages: Sphinx has
   * no Japanese translation of it, and puts an empty string into
   * translations.js instead of leaving the message out. Fill it in, unless a
   * later Sphinx or the project translates it.
   */
  const mekkiFillResultCount = () => {
    if (typeof Documentation === "undefined" || Documentation.LOCALE !== "ja") return;
    const translations = Documentation.TRANSLATIONS;
    const translated = "${resultCount}件見つかりました。";
    for (const message of [
      "Search finished, found one page matching the search query.", // a list of plural forms
      "Search finished, found ${resultCount} page(s) matching the search query.", // Sphinx 8.0, 8.1
    ]) {
      const current = translations[message];
      if (current === "") translations[message] = translated;
      else if (Array.isArray(current) && current.every((form) => form === ""))
        translations[message] = current.map(() => translated);
    }
  };

  /*
   * Search the titles with the query words, without the quotes and the
   * escapes, and drop the results of the full-text search whose page text
   * (mekki_search_ja_texts.js) does not have each query word that the
   * index cannot match as it is (see mekkiWordsToCheck).
   */
  const mekkiPerformSearch = Search._performSearch;
  Search._performSearch = (query, ...rest) => {
    mekkiFillResultCount(); // here, as all the scripts are loaded by then
    let results = mekkiPerformSearch(mekkiParseWords(query).join(" "), ...rest);
    const words = mekkiWordsToCheck(query);
    if (words.length === 0) return results;
    const texts = mekkiTexts();
    const hasWords = (docName) => {
      const text = mekkiComparableText(texts[docName]);
      return words.every((word) => text.includes(word));
    };
    results = results.filter(([docName, , , , , , kind]) =>
      kind !== mekkiTextKind || texts[docName] === undefined || hasWords(docName),
    );
    // A query of symbols only, such as "->", has no terms, so the index finds
    // nothing: look for its words in the page texts instead.
    if (splitQuery(query).length === 0) {
      const index = Search._index;
      const found = new Set(
        results.filter((result) => result[6] === mekkiTextKind).map((result) => result[0]),
      );
      for (const docName of Object.keys(texts)) {
        const file = index.docnames.indexOf(docName);
        if (file < 0 || found.has(docName) || !hasWords(docName)) continue;
        results.push([
          docName,
          index.titles[file],
          "",
          null,
          Scorer.term,
          index.filenames[file],
          mekkiTextKind,
        ]);
      }
    }
    return results;
  };

  // Cut the summary around the query words that the page has, instead of
  // around the first place of one of their terms, which may be elsewhere.
  const mekkiMakeSearchSummary = Search.makeSearchSummary;
  Search.makeSearchSummary = (htmlText, keywords, anchor) => {
    const text = mekkiComparableText(Search.htmlToText(htmlText, anchor));
    const found = mekkiLastWords.filter((word) => text.includes(word));
    const major = found.filter((word) => !mekkiIsMinorWord(word));
    let words = keywords;
    if (major.length > 0) words = major;
    else if (found.length > 0) words = found;
    return mekkiMakeSearchSummary(htmlText, words, anchor);
  };

  // With file://, the browser forbids the search page to fetch the pages for
  // the summaries of the results: answer those fetches from the page texts.
  if (window.location.protocol === "file:") {
    let mekkiDocNames = null; // the URL of each page -> its name
    const docNameOf = (url) => {
      if (mekkiDocNames === null) {
        mekkiDocNames = new Map();
        const contentRoot = document.documentElement.dataset.content_root || "";
        for (const docName of Object.keys(mekkiTexts())) {
          const pageUrl = new URL(
            contentRoot + docName + DOCUMENTATION_OPTIONS.FILE_SUFFIX,
            window.location.href,
          );
          mekkiDocNames.set(pageUrl.href, docName);
        }
      }
      const pageUrl = new URL(url, window.location.href);
      pageUrl.search = "";
      pageUrl.hash = "";
      return mekkiDocNames.get(pageUrl.href);
    };
    const escapeHTML = (text) =>
      text.replace(
        /[&<>"]/g,
        (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
      );

    const mekkiFetch = window.fetch.bind(window);
    window.fetch = (resource, options) => {
      const url = resource instanceof Request ? resource.url : String(resource);
      const docName = docNameOf(url);
      if (docName === undefined) return mekkiFetch(resource, options);
      const html =
        '<!DOCTYPE html><meta charset="utf-8"><div role="main">'
        + escapeHTML(mekkiTexts()[docName])
        + "</div>";
      return Promise.resolve(
        new Response(html, {
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
      );
    };
  }
}
