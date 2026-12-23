Specification of mekki-search-ja
========================================================================

This page describes what mekki-search-ja changes in :doc:`quick-search` and what
it does not. "Standard" on this page means Sphinx's standard Japanese search.


How it works
------------------------------------------------------------------------

mekki-search-ja replaces the search language ``ja`` with its own subclass of
``SearchLanguage``. This class is in charge of two things.

- **How the terms of the index are split**: when the HTML is built, it splits the
  text and the titles of each page into terms and writes them into the index
  (``searchindex.js``).
- **The JavaScript of the search page**: it writes ``splitQuery``, whose rules
  match those of the index, and the code that changes how the search page works
  into ``_static/language_data.js``. The search page loads this file after
  ``searchtools.js``, so it replaces the ``splitQuery`` of ``searchtools.js``.

The format of the index is the standard one. The code that changes how the search
page works wraps functions of ``searchtools.js`` (``Search._parseQuery``,
``Search._performSearch`` and ``Search.makeSearchSummary``) and changes their
arguments and results. Only ``Search.performTermsSearch``, which matches the
terms, is replaced with a function written for this extension
(:ref:`spec-terms-search`). No function of ``searchtools.js`` is copied and
modified.

It also wraps the step of the HTML builder that adds a page to the index
(``index_page``), to do the following two things.

- It adds the terms that span inline markup to the index
  (:ref:`spec-inline-markup`).
- It collects the text of each page and writes it into
  ``_static/mekki_search_ja_texts.js`` (:ref:`spec-page-texts`).

In addition, it adds ``_static/mekki_search_ja_scroll.js`` to every page
(:ref:`spec-scroll`).


How text is split into terms
------------------------------------------------------------------------

The text of the index and the query are split in the following steps.

#. The text is normalized with NFKC, a Unicode rule that turns characters with the
   same look or meaning, such as full-width and half-width ones, into one form.
   For example, 「ＡＢＣ」 becomes "ABC", 「ｶﾀｶﾅ」 becomes 「カタカナ」, and 「①」
   becomes "1".
#. Line breaks between Japanese characters are removed, together with the spaces
   around them. When a paragraph is broken into lines in the source, the terms
   across the line breaks are still in the index.
#. The text is divided into runs of Japanese characters and the rest.
#. In a query, a run of Japanese characters is split into terms of three
   characters, each starting one character after the one before (character
   3-grams). A run of one or two characters is one term as it is.
#. In the rest, a run of letters, digits and ``_`` is one term. In a query, words
   joined by ``-`` or ``.`` (such as ``EVB-QLX42`` and ``v9.2``) are not split but
   are one term. Other symbols and spaces are dropped as separators.
#. Where a word of letters and digits is next to a Japanese character, the word
   joined with that one character is added as a term too (a boundary term). For
   example, 「Closedに」 adds ``closedに``, and 「に93」 adds ``に93``.

The terms of the index are described in :ref:`spec-index-terms`. Sphinx writes the
terms of the index in lower case. Query terms are also turned into lower case
before they are matched.

.. list-table:: Examples of how a query is split
   :header-rows: 1

   * - String
     - Query terms
   * - Sphinxの全文検索
     - ``sphinx``, ``の全文``, ``全文検``, ``文検索``, ``sphinxの``
   * - ｶﾀｶﾅ
     - ``カタカ``, ``タカナ``
   * - サーバー
     - ``サーバ``, ``ーバー``
   * - 木と森 検索
     - ``木と森``, ``検索``
   * - 第2章
     - ``第``, ``2``, ``章``, ``2章``, ``第2``
   * - EVB-QLX42、v9.2の設定値は65536
     - ``evb-qlx42``, ``v9.2``, ``の設定``, ``設定値``, ``定値は``, ``65536``, ``2の``, ``は65536``

With boundary terms, a query such as 「sedに」 finds 「Closedに」 (``sedに`` matches
``closedに`` partially). Without them, the query would be just ``sed`` and ``に``,
and ``sed`` would also match "used", "based" and so on partially.

Japanese characters
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

The following characters are treated as Japanese characters.

.. list-table::
   :header-rows: 1

   * - Characters
     - Range
   * - Iteration mark (々), 〆, 〇, 〻
     - U+3005–U+3007, U+303B
   * - Hiragana (including ゝ, ゞ and ゟ)
     - U+3041–U+3096, U+309D–U+309F
   * - Katakana (including the long vowel mark ー, ヽ and ヾ) and its extensions
     - U+30A1–U+30FA, U+30FC–U+30FF, U+31F0–U+31FF
   * - Kanji (CJK Unified Ideographs, Extension A, Compatibility Ideographs)
     - U+3400–U+4DBF, U+4E00–U+9FFF, U+F900–U+FAFF
   * - Kanji (Extension B and later)
     - U+20000–U+3FFFF

Japanese punctuation (、 and 。), brackets, the middle dot (・) and full-width
symbols are not Japanese characters here. They are dropped as separators.

Kanji of Extension B and later (such as 𠮷) also count as one character.

.. _spec-index-terms:

Terms of the index
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

For each run of Japanese characters, the index has all of its 3-grams, its
2-grams and its single characters. A Japanese query term is a 3-gram, a run of
two characters or a run of one character, so each of them matches a term of the
index exactly.

Words joined by ``-`` or ``.`` are in the index as one joined term, and each of
the joined parts is a term too. Both ``EVB-QLX42`` and ``QLX42`` can therefore be
searched.

Terms of digits only are in the index too (in the standard one, they are not).
Boundary terms are added in the same way as in a query.

.. list-table:: Examples of the terms of the index
   :header-rows: 1

   * - String
     - Terms of the index
   * - 全文検索
     - ``全文検``, ``文検索``, ``全文``, ``文検``, ``検索``, ``全``, ``文``, ``検``, ``索``
   * - EVB-QLX42 v9.2
     - ``evb``, ``qlx42``, ``v9``, ``2``, ``evb-qlx42``, ``v9.2``

On the query side, no 2-grams or single characters are made from a run of three
or more characters. Words joined by ``-`` or ``.`` are not split into parts either.

.. _spec-inline-markup:

Terms that span inline markup
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Sphinx splits the text of a page into terms one text node at a time. By itself,
it therefore does not index the terms that span parts divided by inline markup,
such as emphasis and inline code. For example, in 「\ **全文**\ 検索」 (full-text
search), 「全文」 and 「検索」 are separate text nodes. The terms across the markup,
such as 「文検」 and 「全文検」, are not indexed, and the query 「全文検索」 does not
find the page.

Only while a page is indexed, this extension adds the whole text of each paragraph
(or similar block) with inline markup to the end of that block. The text is
removed right after the page is indexed, so the HTML output does not change. It
does not include comments, ``raw``, or elements with the class ``no-search``.

This is not done for titles, because Sphinx splits the whole text of a title into
terms.


How terms are handled
------------------------------------------------------------------------

The following table compares this extension with ":ref:`quick-search-word-handling`"
of the standard search.

.. list-table::
   :header-rows: 1

   * - Item
     - Standard Japanese search
     - mekki-search-ja
   * - Upper and lower case
     - Not distinguished
     - Not distinguished
   * - Full-width and half-width
     - Distinguished
     - Not distinguished (with NFKC, full-width letters and digits become half-width, and half-width katakana becomes full-width)
   * - Symbols
     - Dropped as separators in the query
     - Dropped as separators in both the index and the query (except in words joined by ``-`` or ``.``)
   * - Stems
     - Not used
     - Not used
   * - Terms of digits only
     - Ignored
     - In the index, and used in the query
   * - Terms of one character
     - Not in the index
     - In the index
   * - Stop words
     - None
     - None

``searchtools.js`` drops query terms of digits only. The search page puts the
dropped terms back into the query.


How terms are combined
------------------------------------------------------------------------

Only the pages with all of the query terms are found (AND search). A Japanese
query is split into 3-grams, so the pages with all of its 3-grams are found. Any
part of a word or sentence can therefore be searched.

.. _spec-required-terms:

Required terms
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

In the standard search, when a query has a term of three or more characters, terms
of one or two characters are treated as optional (:ref:`quick-search-short-terms`).
Moreover, ``searchtools.js`` only compares the number of terms that a page has with
the number of terms of three or more characters. A page without the terms of three
or more characters may therefore be found too.

This extension makes every query term required, and finds only the pages with all
of them. Terms of one or two characters, such as "v9" and "OS", are required too.

The following table shows the difference between matching the index of this
extension in the standard way and in the way of this extension. In the queries,
「森」 means "forest" and 「検索」 means "search". 「存在しない」 stands for a word that
is not on any page.

.. list-table::
   :header-rows: 1

   * - Query
     - Result in the standard way
     - Result of this extension
   * - sphinx 森
     - Pages with "sphinx", and pages with 「森」
     - Pages with both
   * - sphinx 検索
     - Pages with "sphinx", and pages with 「検索」
     - Pages with both
   * - sphinx v9
     - Pages with "sphinx", and pages with "v9"
     - Pages with both
   * - sphinx 存在しない
     - Not found
     - Not found
   * - 検索 森
     - Pages with both
     - Pages with both

.. _spec-query-words:

Query words and separators
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

The search page also uses the words of the query separated only by spaces (query
words). They are used for highlighting, for summaries, and for the check against
the page text.

- Symbols and punctuation are kept as part of a word, as they are written. For
  example, ``c++``, ``foo()``, ``「設定」`` and ``sphinx,`` are one word each.
  ``sphinx,`` finds only the pages with "sphinx," in the text.
- A part in quotes (``"..."``, ``＂...＂`` or ``“...”``) is one word, including its
  spaces. An example is ``"Load Address"``. Spaces at both ends are removed.
- A quote, a space or a ``\`` after a ``\`` is a character of the word. For example,
  ``Load\ Address`` is the same as ``"Load Address"``, and ``\"BUILD_OPT\"`` is the
  word ``"BUILD_OPT"`` including the quotes. A ``\`` before any other character, as
  in ``C:\Users``, is kept as it is.

The terms of the index are separated at symbols (:ref:`spec-index-terms`). Query
words that are split into several terms, or that have symbols, therefore cannot be
matched with the index alone. For such words, the index narrows down the pages,
and the page text is then checked (:ref:`spec-page-texts`). The results are
therefore the same as if the query were separated only by spaces.

- ``c++`` finds only the pages where "c++" is written without a break. Pages with
  only "C" are not found.
- A part in quotes finds only the pages where it is written exactly like that
  (phrase search).

A query of symbols only, such as ``->``, has no term of the index, so it cannot be
searched with the index. In this case, the text of all the pages is scanned for
the pages with all of the query words. However, a word of a single symbol, such as
``+``, is not searched, because it is on almost every page.

The title search uses the query words, without the quotes and the ``\``, joined
with spaces.

.. _spec-page-texts:

Check against the page text
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

The index does not tell whether terms are next to each other on a page. With the
index alone, a Japanese query of four or more characters would therefore also find
the pages where its 3-grams appear separately. For example, 「名古屋城」 (Nagoya
Castle; ``名古屋`` and ``古屋城``) would also find a page with
「名古屋の話と、古屋城の話」 (a story of Nagoya and a story of Furuya Castle).
``"Load Address"`` in quotes would find the pages where ``load`` and ``address``
appear separately.

The search page checks such pages against their text and removes them from the
results. A page is removed when its text does not have, as it is, a query word
(:ref:`spec-query-words`) of one of the following kinds.

- Words that are split into several terms (such as 「名古屋城」, ``"Load Address"``
  and 「qlx42で」)
- Words that have symbols and are not the same as a term of the index (such as
  ``c++``, ``foo()`` and ``"XTL:"``)

Words that can be matched with the index as one term are not checked. For example,
「東京都」 (Tokyo Metropolis) is a single 3-gram, so it does not find
「東京から京都へ」 (from Tokyo to Kyoto).

- Results from the title search, the search of ``index`` directive entries and the
  object name search are not checked.
- When the file with the texts is not loaded, or a page has no text in it, the page
  is kept without a check.

The texts are collected while the pages are indexed, and are written into
``_static/mekki_search_ja_texts.js`` when the search page is written. Only the
search page loads this file.

- The text of a page is written as it is. The search page normalizes it in the same
  way as the query when it compares them (NFKC, line breaks between Japanese
  characters removed, lower case, a run of spaces turned into one space). However,
  the boundaries of paragraphs and titles (empty lines) are kept, so a word in
  quotes never matches across a title and a paragraph, or across two paragraphs.
- As in the index, comments, ``raw`` other than HTML, and elements with the class
  ``no-search`` are not included. HTML ``raw`` is included without its tags.
- Pages with the ``nosearch`` metadata are not included, because their text is not
  in the index.

An incremental build can collect only the texts of the pages that it writes again.
The texts are therefore also saved in the ``doctrees`` directory as
``mekki_search_ja_texts.json``, and the next build uses them.


Partial matches
------------------------------------------------------------------------

A query term always matches partially too, whatever its length, and even if the
index has exactly the same term. In the standard search, only terms of three or
more characters match partially, and only when the index does not have exactly the
same term.

.. list-table::
   :header-rows: 1

   * - Query
     - Examples of terms of the index that match partially
   * - qlx
     - ``qlx42``
   * - vb-qlx
     - ``evb-qlx42``
   * - OS
     - ``macos``, ``position``
   * - sedに
     - ``closedに`` (the boundary term of 「Closedに」)
   * - Xコ
     - ``zyxコ`` (the boundary term of 「ZYXコンテナ」)

A short query of letters and digits is likely to match unrelated words partially
too. A page where the whole term matches has a higher score than a page with only
partial matches, so it is shown above (when text is compared with text, and titles
with titles).

Terms of Japanese characters only are matched partially too, but this does not
find more pages, because the index has all of the 3-grams, 2-grams and single
characters. For Japanese, splitting into n-grams takes the place of partial
matches.

.. _spec-terms-search:

Function that matches the terms
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

To make terms required (:ref:`spec-required-terms`) and to always match them
partially too, ``Search.performTermsSearch``, which matches the terms, is replaced
with a function written for this extension.

Scoring differs from the standard search in one point. In the standard search,
when a term matches several terms of the index on a page, the score of the last
match becomes the score of the term. If terms always matched partially too, the
high score of an exact match would be overwritten by the low score of a partial
match that comes later. This extension therefore uses the highest score among the
matches of each term. As in the standard search, the score of a page is the
highest score among the query terms.


Title search and object name search
------------------------------------------------------------------------

As in the standard search, the title search and the search of ``index`` directive
entries use the whole query without splitting it into terms. The difference from
the standard search is that quotes and the ``\`` of escapes are removed
(:ref:`spec-query-words`). NFKC is not applied, so full-width and half-width are
distinguished.

The object name search uses the terms made by the ``splitQuery`` of this extension.
However, NFKC is not applied to the object names, and a name matches when it
contains the query terms (such as 3-grams).


Highlighting and summaries
------------------------------------------------------------------------

In the search results and in the pages opened from them, whole query words are
highlighted, not single 3-grams. If 3-grams were highlighted, the same 3-grams in
places that have nothing to do with the query would be highlighted too.

- Query words (:ref:`spec-query-words`) are normalized in the same way as the query
  and highlighted. A word in quotes is highlighted as one word, including its
  spaces.
- Words of one character are highlighted too. However, a word of a single symbol is
  used neither for searching nor for highlighting.
- Longer words are highlighted first. Otherwise, with a query such as "a data", the
  short "a" would be highlighted inside "data" first, and the whole "data" could
  not be highlighted.

A summary is cut out around the place of a query word in the text of the page. When
the text has none of the query words, the places of the query terms, such as
3-grams, are used, as in the standard search. A word of one letter, digit or kana
is all over a page, so it is used only when the text has none of the other words.

NFKC is not applied to the text for highlighting and summaries. Where the text and
the query differ in full-width and half-width (such as 「ｶﾀｶﾅ」 in the text and
「カタカナ」 in the query), the text is not highlighted and is not used as the place
of a summary.

Pages opened with file://
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

When the pages are opened as files (with ``file://``), browsers often do not allow
the search page to fetch other pages, and the standard search shows no summaries.
This extension answers the fetches for summaries from the file with the texts
(``mekki_search_ja_texts.js``). Summaries are therefore shown with ``file://`` too.

.. _spec-scroll:

Pages opened from the results
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

The standard search highlights the query in a page opened from the results, but the
page stays at its top. This extension adds ``_static/mekki_search_ja_scroll.js`` to
every page. In a page opened from the results, it highlights the query words and
scrolls to the first highlighted one. It scrolls to a word of one letter, digit or
kana only when no other word is highlighted. A page with a fragment (``#``) in its
address, such as a link to a section, is not scrolled.

This script does the highlighting instead of the standard one
(``sphinx_highlight.js``). It differs from the standard one in the following points.

- It also highlights words in quotes that have spaces.
- It also highlights words divided by inline markup. For example, when
  ``Load Address`` is written as inline code, "Load" and "Address" are separate
  elements in the HTML, but a search for ``"Load Address"`` highlights it.
- It highlights only the body of the page (the element with ``role="main"``).
  Buttons, SVG images and formulas are not highlighted.
- It also highlights with HTML themes that load the search script
  (``searchtools.js``) on every page. The standard script does nothing with such
  themes.


Number of results
------------------------------------------------------------------------

After a search, the standard search page shows a line with the number of results.
On Japanese pages this line is empty, because Sphinx has no Japanese translation of
it. This extension fills it in, such as 「3件見つかりました。」 (3 results found). If
the line has a translation, that translation is shown instead.


Files added to the output
------------------------------------------------------------------------

.. list-table::
   :header-rows: 1

   * - File
     - Loaded by
     - Contents
   * - ``_static/mekki_search_ja_texts.js``
     - Search page
     - Texts of all the pages
   * - ``_static/mekki_search_ja_scroll.js``
     - Every page
     - Highlighting and scrolling in the pages opened from the results

In the ``doctrees`` directory, ``mekki_search_ja_texts.json`` is saved for the next
build.


.. _spec-index-size:

Size of the index
------------------------------------------------------------------------

Japanese text is split into 3-grams, 2-grams and single characters, so the index
has more terms than when the text is split into words as in the standard search.
``searchindex.js`` is therefore larger than the standard one. In a trial with two
Japanese documents, it was about 5 to 7 times as large (about 3.6 to 4.6 times when
compressed with gzip).

The search page also loads the file with the texts (``mekki_search_ja_texts.js``).
With the same documents, this file was about one third of the size of the index of
this extension.


Limitations
------------------------------------------------------------------------

- The search page loads more data than the standard one (:ref:`spec-index-size`).
- To change how the search page works, functions of ``searchtools.js`` are wrapped.
  If a new version of Sphinx changes the names or the arguments of these functions,
  this extension may stop working.
- In a process that has loaded this extension, the standard Japanese search is
  replaced for all later Japanese builds. This is because Sphinx registers search
  languages in one table for the whole module.
