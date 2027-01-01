"""Check the site before a commit. Standard library only, no network.

    python3 _tools/check_site.py

Checks that:
  - every internal link, image, script and #anchor exists
  - every page has one h1, a title, a description, a canonical URL that
    matches its folder, and a share image
  - images have alt text and dimensions
  - links that open a new tab have rel="noopener"
  - the homepage's featured projects match the top of /projects/
  - every project with a page is in the sitemap
  - project pages show their newest release (_tools/latest_release.py)
  - CSS and JS links carry the current version (_tools/version_assets.py)
  - no em dashes
"""
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

sys.dont_write_bytecode = True  # no __pycache__ folder in the repo
from latest_release import latest, updated
from version_assets import versioned

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://fisayo.dev"
SKIP = {"_tools", "_notes", "internal", "design-canvas", ".claude", ".git"}


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.path, self.tags, self.ids, self.rows = path, [], set(), []
        self.title, self.inside = "", None
        self.feed(path.read_text())

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.tags.append((tag, a))
        if a.get("id"):
            self.ids.add(a["id"])
        if tag == "title":
            self.inside = "title"
        if "project-row-title" in (a.get("class") or ""):
            self.rows.append("")
            self.inside = "row"

    def handle_endtag(self, tag):
        if tag in ("title", "h3", "div"):
            self.inside = None

    def handle_data(self, data):
        if self.inside == "title":
            self.title += data
        elif self.inside == "row":
            self.rows[-1] += data

    def all(self, tag, **want):
        return [a for t, a in self.tags if t == tag and all(a.get(k) == v for k, v in want.items())]

    @property
    def url(self):
        rel = self.path.relative_to(ROOT).as_posix()
        return "/" + rel.removesuffix("index.html") if hasattr(str, "removesuffix") else "/" + re.sub(r"index\.html$", "", rel)


def files(pattern):
    return [p for p in sorted(ROOT.rglob(pattern)) if not SKIP & set(p.relative_to(ROOT).parts)]


def main():
    problems = []
    pages = {p.url: p for p in map(Page, files("*.html"))}

    def target(ref, page):
        """The file a site-relative reference points at, and its #anchor."""
        parts = urlsplit(ref)
        path = unquote(parts.path) or page.url
        file = ROOT / path.lstrip("/") if path.startswith("/") else page.path.parent / path
        return (file / "index.html" if file.is_dir() else file), parts.fragment

    for url, page in pages.items():
        def bad(message):
            problems.append(f"{page.path.relative_to(ROOT)}: {message}")

        refs = [a[k] for _, a in page.tags for k in ("href", "src") if a.get(k)]
        for a in page.all("img"):
            refs += [s.split()[0] for s in (a.get("srcset") or "").split(",") if s.strip()]
            if "alt" not in a:
                bad(f"image without alt: {a.get('src')}")
            if not (a.get("width") and a.get("height")):
                bad(f"image without width and height: {a.get('src')}")
        refs += [m["content"] for m in page.all("meta") if m.get("property") == "og:image"]

        for ref in refs:
            ref = ref[len(SITE):] or "/" if ref.startswith(SITE) else ref
            if urlsplit(ref).scheme or ref.startswith("//"):
                continue
            file, anchor = target(ref, page)
            if url == "/404.html" and not ref.startswith(("/", "#")):
                bad(f"404 page links must start with /: {ref}")
            if not file.exists() and ref != "/404.html":
                bad(f"broken link: {ref}")
            elif anchor and file.suffix == ".html":
                there = next((p for p in pages.values() if p.path == file.resolve()), None)
                if there and anchor not in there.ids:
                    bad(f"no #{anchor} on {file.relative_to(ROOT)}")

        for a in page.all("a", target="_blank"):
            if "noopener" not in (a.get("rel") or ""):
                bad(f'new tab without rel="noopener": {a.get("href")}')
        html = page.path.read_text()
        if versioned(html) != html:
            bad("CSS or JS version out of date, run python3 _tools/version_assets.py")
        if len(page.all("h1")) != 1:
            bad(f"{len(page.all('h1'))} h1 headings, expected 1")
        if not page.title.strip():
            bad("no title")
        if not page.all("meta", name="description"):
            bad("no description")
        if not [m for m in page.all("meta") if m.get("property") == "og:image"]:
            bad("no share image")
        if not page.all("meta", name="robots", content="noindex"):
            canonical = [a.get("href") for a in page.all("link", rel="canonical")]
            if canonical != [SITE + url]:
                bad(f"canonical is {canonical}, expected {SITE + url}")
            if f"<loc>{SITE}{url}</loc>" not in (ROOT / "sitemap.xml").read_text():
                bad("missing from sitemap.xml")

    def rows(url):
        return [re.sub(r"\s+", " ", r).strip() for r in pages[url].rows]

    featured, full = rows("/"), rows("/projects/")
    if not featured or featured != full[: len(featured)]:
        problems.append(f"index.html: featured projects {featured} do not match the top of /projects/ {full[:len(featured)]}")

    for project, block in latest().items():
        page = f"projects/{project}/index.html"
        if updated(project, block) != (ROOT / page).read_text():
            problems.append(f"{page}: latest release out of date, run python3 _tools/latest_release.py")

    for p in files("*.html") + files("*.css") + files("*.js"):
        for n, line in enumerate(p.read_text().splitlines(), 1):
            if "\u2014" in line:
                problems.append(f"{p.relative_to(ROOT)}:{n}: em dash")

    print("\n".join(problems) or f"{len(pages)} pages, no problems.")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
