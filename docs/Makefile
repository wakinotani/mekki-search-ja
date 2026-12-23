# Build the documentation of mekki-search-ja: English in _build/html, Japanese in
# _build/html/ja. Needs the "docs" dependency group of ../pyproject.toml.
#
#   make html     build both languages
#   make update   update locales/ja/LC_MESSAGES/*.po after the English pages
#                 were changed; then translate the new and the fuzzy entries
#   make check    list the entries that are not translated or fuzzy
#   make clean    remove _build

SPHINXBUILD ?= sphinx-build
SPHINXINTL  ?= sphinx-intl
SPHINXOPTS  ?= -W --keep-going

.PHONY: html en ja update check clean

html: check en ja

en:
	$(SPHINXBUILD) -b html $(SPHINXOPTS) -d _build/doctrees/en . _build/html

ja:
	$(SPHINXBUILD) -b html $(SPHINXOPTS) -d _build/doctrees/ja -D language=ja . _build/html/ja

update:
	$(SPHINXBUILD) -b gettext $(SPHINXOPTS) -d _build/doctrees/gettext . _build/gettext
	$(SPHINXINTL) update -p _build/gettext -d locales -l ja -w 0

check:
	$(SPHINXBUILD) -q -b gettext $(SPHINXOPTS) -d _build/doctrees/gettext . _build/gettext
	python check_translations.py

clean:
	rm -rf _build
