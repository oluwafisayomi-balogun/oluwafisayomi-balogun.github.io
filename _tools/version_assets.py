"""Put a version on every CSS and JS link, such as /css/styles.css?v=1a2b3c4d.

    python3 _tools/version_assets.py

Browsers keep files from GitHub Pages for 10 minutes. The version makes a new
page ask for the CSS and JS it was built with, even when an older copy is
saved. It comes from the file's contents, so it only changes when the file
does. Run this after editing anything in css/ or js/. check_site.py reports
any link that is out of date.
"""
import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP = {"_tools", "_notes", "internal", "design-canvas", ".claude", ".git"}
LINK = re.compile(r'\b(href|src)="(/(?:css|js)/[^"?#]+\.(?:css|js))(?:\?[^"#]*)?"')


def versioned(html):
    """The same HTML with the current version on each CSS and JS link."""

    def link(match):
        attr, path = match.groups()
        file = ROOT / path.lstrip("/")
        if not file.is_file():
            return match[0]  # check_site.py reports it as a broken link
        version = hashlib.sha256(file.read_bytes()).hexdigest()[:8]
        return f'{attr}="{path}?v={version}"'

    return LINK.sub(link, html)


def main():
    changed = 0
    for page in sorted(ROOT.rglob("*.html")):
        if SKIP & set(page.relative_to(ROOT).parts):
            continue
        old = page.read_bytes().decode("utf-8")
        new = versioned(old)
        if new != old:
            page.write_bytes(new.encode("utf-8"))
            print(f"updated {page.relative_to(ROOT)}")
            changed += 1
    print(f"{changed} pages updated.")


if __name__ == "__main__":
    main()
