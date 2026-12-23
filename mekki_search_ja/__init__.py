"""Japanese full-text search for Sphinx based on character n-grams.

Sphinx's own Japanese search splits the indexed text into words with
TinySegmenter, but splits a query only at spaces and punctuation, so a query
written without spaces (as Japanese usually is) is looked up as one long word
and is rarely found. This extension replaces the search language ``ja`` with
one that splits both the indexed text and the query in the same way:

- the text is normalized with NFKC (full-width ASCII to half-width, half-width
  katakana to full-width, and so on) and lowercased, and a line break between
  Japanese characters, as in a paragraph of a source file broken into lines,
  is removed;
- each run of Japanese characters (kanji, hiragana and katakana) of the query
  is split into overlapping character trigrams (a run of one or two
  characters is kept as it is);
- any other text is split into words, as Sphinx does for other languages, but
  words joined by "-" or "." (such as "EVB-QLX42" or "9.2") are kept whole in
  the query, and indexed both whole and as their parts. Words of digits only
  are indexed and searched too;
- where a word of other text and a Japanese character meet, as in "Closedに"
  or "に93", the two together are a term too, so that "sedに" finds "Closedに"
  partially (instead of "sed", which would also find "used").

The index has the bigrams and the trigrams of each run of Japanese characters,
and each of its characters on its own, so that a query run of any length is
found. A page matches a query when it contains every trigram and word of the
query, which finds any part of a Japanese word or sentence.

Sphinx splits each text node of a page apart, so the n-grams that run across
inline markup, such as "文検" in "**全文**検索", would not be in the index. While
a page is indexed, each block with inline markup therefore also gets its whole
text, which is removed again before anything else sees the doctree.

The text of every page is written to _static/mekki_search_ja_texts.js,
which the search page loads. The JavaScript of the search page (splitter.js,
written into language_data.js) uses it to drop the pages that have the
n-grams of a query apart, and to show the summaries of the results when the
pages are opened with file://. It also requires every Japanese term of a
query, highlights the query words whole, and puts back the query terms of
digits only, which searchtools.js drops. Every page gets
_static/mekki_search_ja_scroll.js, which highlights the query words in a page
opened from the search results, in place of sphinx_highlight.js, and scrolls
to the first one.
"""

from __future__ import annotations

import json
import re
import unicodedata
from importlib.metadata import version
from pathlib import Path
from typing import TYPE_CHECKING

import sphinx.search
from docutils import nodes
from sphinx.search import SearchLanguage

if TYPE_CHECKING:
    from collections.abc import Callable
    from typing import Any

    from sphinx.application import Sphinx
    from sphinx.util.typing import ExtensionMetadata

__version__ = version("mekki-search-ja")

_HERE = Path(__file__).parent

# Length of the character n-grams made from the runs of Japanese characters of
# a query; the index also has the shorter ones, for the shorter runs.
NGRAM_SIZE = 3

# Japanese characters, written so that the same text works in a Python and in a
# JavaScript (``u`` flag) character class: iteration marks and the ideographic
# zero, hiragana, katakana (with the prolonged sound mark, U+30FC) and its
# phonetic extensions, and the CJK ideographs (extension A, the unified block,
# the compatibility block and the supplementary planes).
_JA_CHARS_PY = (
    "\u3005-\u3007\u303b"
    "\u3041-\u3096\u309d-\u309f"
    "\u30a1-\u30fa\u30fc-\u30ff\u31f0-\u31ff"
    "\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff"
    "\U00020000-\U0003ffff"
)
_JA_CHARS_JS = (
    r"\u3005-\u3007\u303b"
    r"\u3041-\u3096\u309d-\u309f"
    r"\u30a1-\u30fa\u30fc-\u30ff\u31f0-\u31ff"
    r"\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff"
    r"\u{20000}-\u{3ffff}"
)
# the CJK ideographs, a query word of one of which is highlighted
_KANJI_CHARS_JS = r"\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{3ffff}"

_ja_run_re = re.compile(f"([{_JA_CHARS_PY}]+)")
# a line break between Japanese characters, with the spaces around it
_line_break_re = re.compile(f"(?<=[{_JA_CHARS_PY}])[ \\t]*\\n[ \\t]*(?=[{_JA_CHARS_PY}])")
_word_re = re.compile(r"\w+")
# a word, or words joined by "-" or ".", which a query keeps whole
_query_word_re = re.compile(r"\w+(?:[-.]\w+)*")
# words joined by "-" or ".", which the index has whole besides their parts
_compound_re = re.compile(r"\w+(?:[-.]\w+)+")
# a word of other text followed by a Japanese character, and the other way round
_word_ja_re = re.compile(f"([^\\W{_JA_CHARS_PY}]+)([{_JA_CHARS_PY}])")
_ja_word_re = re.compile(f"([{_JA_CHARS_PY}])([^\\W{_JA_CHARS_PY}]+)")


def ngrams(run: str, size: int = NGRAM_SIZE) -> list[str]:
    """Split *run* into overlapping n-grams of *size* characters.

    A run shorter than *size* is returned as one term.
    """
    if len(run) <= size:
        return [run]
    return [run[i : i + size] for i in range(len(run) - size + 1)]


def index_ngrams(run: str) -> list[str]:
    """The terms of the index for *run*: every n-gram up to ``NGRAM_SIZE``.

    A query run of any length is then one of them, or split into them.
    """
    terms: list[str] = []
    for size in range(NGRAM_SIZE, 0, -1):
        if len(run) >= size:
            terms.extend(ngrams(run, size))
    return terms


def normalize(text: str) -> str:
    """Normalize *text* with NFKC, and join the lines between Japanese characters.

    A paragraph of a source file that is broken into lines keeps the line breaks
    in its text, though they are not breaks of the sentence.
    """
    return _line_break_re.sub("", unicodedata.normalize("NFKC", text))


def split(text: str, index: bool = False) -> list[str]:
    """Split *text* into search terms (the Python side of ``splitQuery``).

    With *index*, the terms are those for the index: a run of Japanese
    characters gives the terms of ``index_ngrams``, and words joined by "-" or
    "." are split into their parts too. Either way, a word of other text with
    the Japanese character next to it (``boundary_terms``) is a term too.
    """
    text = normalize(text)
    terms: list[str] = []
    # with a capturing group, the odd items are the runs of Japanese characters
    for i, part in enumerate(_ja_run_re.split(text)):
        if i % 2:
            terms.extend(index_ngrams(part) if index else ngrams(part))
        elif index:
            terms.extend(_word_re.findall(part))
            terms.extend(_compound_re.findall(part))
        else:
            terms.extend(_query_word_re.findall(part))
    terms.extend(boundary_terms(text))
    return terms


def boundary_terms(text: str) -> list[str]:
    """The words of other text with the Japanese character next to them, where
    they meet, such as "Closedに" or "に93" (*text* is normalized)."""
    return [a + b for a, b in _word_ja_re.findall(text)] + [a + b for a, b in _ja_word_re.findall(text)]


# The JavaScript of the search page, written into language_data.js, which the
# search page loads after searchtools.js: the same splitting as ``split`` (it
# replaces the default ``splitQuery`` of searchtools.js), and the changes to
# the search described in splitter.js.
_JS_SPLITTER_CODE = (
    (_HERE / "splitter.js")
    .read_text(encoding="utf-8")
    .replace("__NGRAM_SIZE__", str(NGRAM_SIZE))
    .replace("__JA_CHARS__", _JA_CHARS_JS)
    .replace("__KANJI_CHARS__", _KANJI_CHARS_JS)
)


class SearchJapaneseNgram(SearchLanguage):
    """Japanese search language that indexes character n-grams."""

    lang = "ja"
    language_name = "Japanese"
    js_splitter_code = _JS_SPLITTER_CODE

    def split(self, input: str) -> list[str]:
        return split(input, index=True)

    def stem(self, word: str) -> str:
        return word

    def word_filter(self, word: str) -> bool:
        # Words of digits only are kept: the search page searches them too.
        return word not in self.stopwords


def _is_skipped(node: nodes.Node) -> bool:
    """Whether Sphinx leaves *node* out of the search index (see WordCollector)."""
    return isinstance(node, (nodes.comment, nodes.raw)) or (
        isinstance(node, nodes.Element) and "no-search" in node["classes"]
    )


def _block_text(block: nodes.TextElement) -> str:
    """The text of *block*, without the parts that Sphinx does not index."""
    parts = []
    for text in block.findall(nodes.Text):
        node = text.parent
        while node is not block and not _is_skipped(node):
            node = node.parent
        if node is block:
            parts.append(text.astext())
    return "".join(parts)


def add_block_texts(doctree: nodes.document) -> list[nodes.Text]:
    """Append its whole text to each block of *doctree* that has inline markup.

    Returns the added text nodes, to be removed after the page is indexed.
    Titles are left alone: Sphinx splits the whole text of a title already.
    """
    added = []
    for block in list(doctree.findall(nodes.TextElement)):
        if isinstance(block, (nodes.Inline, nodes.title)):
            continue
        if not any(isinstance(child, nodes.Element) for child in block.children):
            continue
        text = nodes.Text(_block_text(block))
        block += text
        added.append(text)
    return added


# The text of every page, for the search page, and kept in the doctree
# directory for the next build, which indexes the changed pages only.
TEXTS_JS = "mekki_search_ja_texts.js"
TEXTS_CACHE = "mekki_search_ja_texts.json"
_TEXTS_ATTR = "_mekki_search_ja_texts"

# Added to every page: highlights the query words in a page opened from the
# search results and scrolls to the first one. In static/, which is added to
# html_static_path.
SCROLL_JS = "mekki_search_ja_scroll.js"


def page_text(doctree: nodes.document) -> str:
    """The text of a page, without the parts that Sphinx does not index.

    Raw HTML loses its tags, as in the index. The search page normalizes the
    text to compare it with a query, and shows it as the summary of a result
    when the pages are opened with file://.
    """
    doctree = doctree.deepcopy()
    for node in list(doctree.findall(_is_skipped)):
        if isinstance(node, nodes.raw) and "html" in node.get("format", "").split():
            text = re.sub(r"<(style|script).*?</\1>", "", node.astext(), flags=re.IGNORECASE | re.DOTALL)
            # not replace_self(), which refuses to drop the classes of a node
            node.parent[node.parent.index(node)] = nodes.Text(re.sub(r"<[^<]+?>", "", text))
        elif node.parent is not None:
            node.parent.remove(node)
    return doctree.astext()


def _search_language_is_this(app: Sphinx) -> bool:
    """Whether the configured search language is this extension's."""
    lang = app.config.html_search_language or app.config.language or "en"
    languages = sphinx.search.languages
    return (languages.get(lang) or languages.get(lang.partition("_")[0])) is SearchJapaneseNgram


def _uses_this_search(builder: object) -> bool:
    indexer = getattr(builder, "indexer", None)
    return isinstance(getattr(indexer, "lang", None), SearchJapaneseNgram)


def _index_page(index_page: Callable[[str, nodes.document, str], None], builder: Any):
    def index_page_with_block_texts(pagename: str, doctree: nodes.document, title: str) -> None:
        if not _uses_this_search(builder):
            index_page(pagename, doctree, title)
            return
        added = add_block_texts(doctree)
        try:
            index_page(pagename, doctree, title)
        finally:
            for text in added:
                text.parent.remove(text)
        # the pages that the index gets (see StandaloneHTMLBuilder.index_page)
        texts = getattr(builder, _TEXTS_ATTR)
        metadata = builder.env.metadata.get(pagename, {})
        if title and "no-search" not in metadata and "nosearch" not in metadata:
            texts[pagename] = page_text(doctree)
        else:
            texts.pop(pagename, None)

    return index_page_with_block_texts


def on_builder_inited(app: Sphinx) -> None:
    # StandaloneHTMLBuilder and its subclasses feed each page to the search index here
    index_page = getattr(app.builder, "index_page", None)
    if not callable(index_page):
        return
    try:
        texts = json.loads(Path(app.doctreedir, TEXTS_CACHE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        texts = {}
    setattr(app.builder, _TEXTS_ATTR, texts if isinstance(texts, dict) else {})
    app.builder.index_page = _index_page(index_page, app.builder)  # type: ignore[attr-defined]
    static_dir = str(_HERE / "static")
    if _search_language_is_this(app) and static_dir not in app.config.html_static_path:
        app.config.html_static_path.append(static_dir)


def _current_texts(app: Sphinx) -> dict[str, str] | None:
    texts = getattr(app.builder, _TEXTS_ATTR, None)
    if texts is None or not _uses_this_search(app.builder):
        return None
    return {name: texts[name] for name in sorted(texts) if name in app.env.found_docs}


def on_html_page_context(
    app: Sphinx, pagename: str, templatename: str, context: dict[str, Any], doctree: nodes.document | None
) -> None:
    if not _uses_this_search(app.builder):
        return
    app.add_js_file(SCROLL_JS)
    # The search page is written after every other page is indexed, so the texts
    # are complete here, before any extension post-processes the page.
    if pagename != "search" or (texts := _current_texts(app)) is None:
        return
    static_dir = Path(app.outdir, "_static")
    static_dir.mkdir(parents=True, exist_ok=True)
    Path(static_dir, TEXTS_JS).write_text(
        "window.MEKKI_SEARCH_JA_TEXTS = " + json.dumps(texts, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    app.add_js_file(TEXTS_JS)


def on_build_finished(app: Sphinx, exception: Exception | None) -> None:
    if exception is None and (texts := _current_texts(app)) is not None:
        Path(app.doctreedir, TEXTS_CACHE).write_text(json.dumps(texts, ensure_ascii=False), encoding="utf-8")


def setup(app: Sphinx) -> ExtensionMetadata:
    app.add_search_language(SearchJapaneseNgram)
    app.connect("builder-inited", on_builder_inited)
    app.connect("html-page-context", on_html_page_context)
    app.connect("build-finished", on_build_finished)
    return {
        "version": __version__,
        "parallel_read_safe": True,
        "parallel_write_safe": True,
    }
