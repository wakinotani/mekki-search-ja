"""Sphinx configuration of the mekki-search-ja documentation (see Makefile)."""

from importlib.metadata import version as package_version

project = "mekki-search-ja"
author = "Yoshiyuki Wakinotani"
copyright = "2026, Yoshiyuki Wakinotani"
version = release = package_version("mekki-search-ja")

# the pages are written in English; the Japanese ones are built with
# -D language=ja and the translations in locales/ja/LC_MESSAGES/*.po, and their
# search uses the extension itself (it does nothing for the English ones)
language = "en"
locale_dirs = ["locales"]
gettext_compact = False  # one .po file per page
extensions = ["mekki_search_ja"]
exclude_patterns = ["_build"]
templates_path = ["_templates"]

html_theme = "mekki"
html_title = f"mekki-search-ja {version}"
html_short_title = "mekki-search-ja"  # in the sidebar, which shows the version itself
html_theme_options = {
    "pygments_style_light": "tango",
    "pygments_style_dark": "one-dark",
    "show_sidebar_version": "true",
}
html_sidebars = {
    # the default sidebar of the theme after the links between the languages
    "**": ["languages.html", "globaltoc.html", "searchbox.html"],
}

# no "Show Source" links and no copies of the sources, and no index
html_show_sourcelink = False
html_copy_source = False
html_use_index = False
