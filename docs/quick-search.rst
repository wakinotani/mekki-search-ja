Sphinx's standard Japanese search
========================================================================

This page describes how the standard quick search of Sphinx
(``searchtools.js`` of the basic theme) handles a query. Sphinx has no document
on how to write queries, so this is based on the source of Sphinx 9.2 and on
the search results of real sites.

A search does the following four things and shows the results together.

- :ref:`quick-search-terms` (matched against the terms of the text and the
  titles)
- :ref:`quick-search-titles`
- :ref:`quick-search-index-entries`
- :ref:`quick-search-objects` (such as Python functions)


.. _quick-search-terms:

Term search
------------------------------------------------------------------------

The term search does not search the text of the pages directly. When the HTML is
built, Sphinx splits the text and the titles of each page into terms, and writes
which pages have each term into the index (``searchindex.js``). The browser loads
this index, splits the query into terms, and matches them against the terms of
the index. A query that does not match a term of the index therefore gives no
results, even if the text contains it as a string.

How a query is split
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

A query is split at spaces, punctuation, and symbols such as ``-``, ``"`` and
``*``. Everything except letters, digits, ``_`` and emoji is a separator. You
cannot search for a phrase with quotes or use ``*`` as a wildcard: they are just
separators.

A Japanese query written without spaces becomes one term as a whole. The text in
the index is split into words, so such a query rarely gives results.

.. _quick-search-word-handling:

How terms are handled
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

- **Upper and lower case**: not distinguished.
- **Full-width and half-width**: distinguished. The text is not normalized, so
  full-width and half-width letters and digits are different characters, and so
  are full-width and half-width katakana.
- **Symbols**: dropped as separators, so they are not searched. ``-`` is dropped
  too (:ref:`quick-search-exclusion`). ``_`` is not a symbol but a part of a
  term. However, :ref:`quick-search-titles` and
  :ref:`quick-search-index-entries` do not split the query, so they match symbols
  too.
- **Stems**: on an English site, words are searched by their stems, without
  endings such as ``-s`` and ``-ing``. For example, ``Colors`` is searched as
  ``color``. On a Japanese site, English words are not stemmed either.
- **Ignored terms**: terms of digits only (``123``) and stop words are ignored.
  An English site has 174 stop words, such as ``a``, ``the`` and ``or``. A
  Japanese site has none. ``OR`` is therefore dropped on an English site, and
  searched as the term "or" on a Japanese one. It is not an operator on either.
- **Terms of one character**: on a Japanese site, they are not in the index. A
  query of one character, such as ``森`` (forest), therefore never gives results in
  the term search.

How terms are combined
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

As a rule, only the pages with all of the terms are found (AND search). There is
no OR search.

Partial matches
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

When the index has exactly the same term as a query term of three or more
characters, the query term matches only that one, and only the pages with it are
found. When it does not, the query term matches partially the terms of the index
that contain it, and the pages with those are found. For example, ``sid`` matches
``sidebar`` and others if the index does not have ``sid``.

The index keeps the terms of the text and those of the titles apart, and whether
it has exactly the same term is decided for each of them. For example, suppose
the text has ``def``, and the titles have ``default`` but not ``def``. Then
``def`` matches only ``def`` in the text, and ``default`` in the titles.

.. _quick-search-short-terms:

Terms of one or two characters
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Terms of one or two characters are not matched partially. Only the pages for
which the index has exactly the same term are found.

However, a page with all of the terms of three or more characters is found even
without the shorter ones. The shorter terms are in effect optional.

.. list-table:: Example: a page with "sidebar" but without "zq" and "xyzzy"
   :header-rows: 1

   * - Query
     - Found by the term search?
   * - sidebar
     - Found
   * - sidebar zq
     - Found (``zq`` is ignored)
   * - sidebar xyzzy
     - Not found
   * - zq
     - Not found


.. _quick-search-exclusion:

Excluded words (``-word``) do not work
------------------------------------------------------------------------

``searchtools.js`` has code that treats a word starting with ``-`` as an excluded
word. However, ``-`` is dropped as a separator before that, when the query is
split, so this code has no effect.

- ``sidebar -logo`` means the opposite: "both sidebar and logo". It gives the same
  results as ``sidebar logo``.
- At first, a query was split only at spaces, and excluded words worked. They have
  not worked since Sphinx 1.4.9, which started to split queries at symbols too.
  Sphinx 5.0 replaced the way of splitting with the present one, but this did not
  change.
- The code for excluded words has another bug. It uses ``break`` instead of
  ``continue`` in the check of each page. Even if excluded words worked, all the
  pages after the first excluded one would be missing from the results.


.. _quick-search-titles:

Title search
------------------------------------------------------------------------

A title matches when it contains the whole query (not split, in lower case) and
the query is at least half as long as the title. The title of a page gets a
slightly higher score than the title of a section.


.. _quick-search-index-entries:

Search of ``index`` directive entries
------------------------------------------------------------------------

The entries of ``index`` directives are searched under the same conditions as
titles. Matches that are not main entries are shown after the other results.


.. _quick-search-objects:

Object name search
------------------------------------------------------------------------

An object matches when its full dotted name (such as ``module.Class.method``)
contains a query term. The score is high when the last part of the name is
exactly the term.

When the query has several terms, the others must be in the name or the type of
the object, or in the title of the page.


Summaries
------------------------------------------------------------------------

For each page found, the search results show a summary, the part of the text
around the query. The browser fetches the HTML of the page and cuts out a part of
its text.

When a summary is shown
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

A summary is shown when all of the following are true.

- ``html_show_search_summary`` in ``conf.py`` is ``True`` (the default).
- The result has no description. The results of the object name search have a
  description such as "(Python function, in Page title)" instead of a summary.
- The HTML of the page can be fetched. When the pages are opened as files (with
  ``file://``), browsers often do not allow this, and no summary is shown.

How a summary is made
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

#. The HTML of the page is fetched, and the text of its body (the element with
   ``role="main"``) is taken. For a result from a title or an ``index`` directive
   entry, only the text of that section or element is used. The "¶" links of the
   titles, ``script`` and ``style`` are left out.
#. The first place of each query term in the text is looked up, as a substring
   and without regard to case. Of the terms found, the place of the one written
   last in the query is used.
#. 240 characters are cut out, starting 120 characters before that place. ``...`` is
   added where the text goes on before or after them.
#. If ``sphinx_highlight.js`` is loaded, the query terms in the summary are
   highlighted.

The stems of the terms are used to look up the places. For example, ``colors`` on
an English site uses the place of ``color``.

When the text has none of the query terms (such as when only the title search
found the page), the place is calculated as ``NaN``, and the first 240 characters
of the text are shown with ``...``. The ``...`` appears at the start of the text
only as a side effect of this calculation.
