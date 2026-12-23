# mekki-search-ja

English | [日本語](https://github.com/wakinotani/mekki-search-ja/blob/main/README_ja.md)

A Sphinx extension that improves Japanese search.

Documentation: <https://wakinotani.github.io/mekki-search-ja/>

## The problem it solves

When the documentation is built, Sphinx's standard Japanese search splits the
text into words with TinySegmenter and makes a search index of them. A query
gives results only when it matches a word of the index, wholly or partially. The
results therefore depend on how the text was split and on the query, and are often
not what you expect. A long query, such as a sentence, is looked up as one long
word and rarely gives results.

Suppose a page has the word 「機能拡張」 (extension). The index then has the words
「機能」 (function) and 「拡張」 (expansion). The query 「機能拡張」 matches neither
of them, so nothing is found.

Full-width and half-width letters and digits, which are often mixed in Japanese
documents, are also treated as different characters.

mekki-search-ja changes how the index is made and how queries are handled to
address these problems.

As a side effect, the index files are larger. The search page also loads more
data, so a search may take longer.

## Installation

Python 3.11 or later and Sphinx 8 or later are required. The extension has not
been tested widely with HTML themes, but it is expected to work with common
ones.

```bash
pip install mekki-search-ja
```

## Configuration

Add `"mekki_search_ja"` to `extensions` in `conf.py`. The extension is used when
the search language is Japanese (`language = "ja"` or
`html_search_language = "ja"`).

```python
extensions = ["mekki_search_ja"]
language = "ja"
```

There are no other settings. After the change, make a clean build of the HTML
(for example, `make clean html`).

This extension does not use `html_search_options`, which selects how Sphinx's
standard Japanese search splits the text into words. It is ignored if it is set.

## Search rules

- Separate words with spaces (full-width ones work too). A page is found when it
  has all of the words (AND search).
- Any part of a word or sentence can be searched. For example, a page with
  「機能拡張」 is found with 「機能」, 「能拡」 (not a word, but the middle of
  「機能拡張」) or 「機能拡張」. Letters and digits work the same way: "OS" finds
  "macOS" too.
- Upper and lower case are not distinguished, nor are full-width and half-width
  characters.
- Symbols and punctuation are searched as they are written. For example, `c++`
  finds only the pages with "c++". A single symbol, such as `+`, cannot be
  searched.
- Put a phrase with spaces in quotes. For example, `"Load Address"` finds only
  the pages with exactly this phrase.
- To search for a quote itself, put `\` before it (such as `\"BUILD_OPT\"`).
- There is no OR search. `OR` is treated as the search word "or".

## How it works

- For the index, Japanese text is split not into words but into overlapping
  terms of three, two and one characters. Queries are split in a corresponding
  way.
- The index alone cannot tell whether these terms stand next to each other in a
  page. The extension therefore writes the text of all pages to a file. The
  search page checks the query against this text and drops the pages that do not
  match.
- Query words are highlighted whole, not term by term. A page opened from the
  search results scrolls to the first highlighted word.

---

Enjoy writing docs!
