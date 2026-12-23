"""Fail if a message of the English pages has no Japanese translation.

Sphinx does not report missing translations; it shows them in English. Compares
_build/gettext/*.pot (see Makefile) with locales/ja/LC_MESSAGES/*.po.
"""

import sys
from pathlib import Path

from babel.messages.pofile import read_po

HERE = Path(__file__).parent

missing = []
for pot_path in sorted((HERE / "_build/gettext").glob("*.pot")):
    po_path = HERE / "locales/ja/LC_MESSAGES" / f"{pot_path.stem}.po"
    if not po_path.exists():
        missing.append(f"{po_path.name}: no such file")
        continue
    with pot_path.open("rb") as f:
        template = read_po(f)
    with po_path.open("rb") as f:
        catalog = read_po(f, locale="ja")
    for message in template:
        if not message.id:
            continue
        translated = catalog.get(message.id, message.context)
        if translated is None or not translated.string or translated.fuzzy:
            missing.append(f"{po_path.name}: {message.id}")

if missing:
    print("Not translated or fuzzy (run 'make update' and translate):", *missing, sep="\n  ", file=sys.stderr)
    sys.exit(1)
