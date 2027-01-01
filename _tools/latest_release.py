"""Copy each project's newest release from /releases/ to its own page.

    python3 _tools/latest_release.py

releases/index.html is the only place a release is written. This puts the
newest one for each project between the latest-release markers at the bottom
of projects/<name>/index.html. check_site.py reports a page that is out of
date, or a project with releases and no markers.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RELEASE = re.compile(r'<details class="release" id="[^"]+" data-project="([^"]+)".*?</details>', re.S)
MARKED = re.compile(r"( *)<!-- latest-release:start -->.*?<!-- latest-release:end -->", re.S)


def latest():
    """{project folder: HTML for its newest release}"""
    found = {}
    for match in RELEASE.finditer((ROOT / "releases/index.html").read_text()):
        project, block = match[1], match[0]
        if project in found:
            continue  # newest first, so the first one wins

        def part(pattern):
            return re.search(pattern, block, re.S)[1]

        name = part(r'class="release-product">(.*?)</span>')
        changes = part(r'(<dl class="release-changes">.*?</dl>)')
        found[project] = f"""<!-- latest-release:start -->
      <section class="release-latest" aria-labelledby="latest-release">
        <h2 id="latest-release">Latest release</h2>
        <div class="release">
          <div class="release-head">
            {part(r"(<time.*?</time>)")}
            <span class="release-version">{part(r'class="release-version">(.*?)</span>')}</span>
            <h3>{part(r"<h2>(.*?)</h2>")}</h3>
          </div>
          <div class="release-body">
            {changes}
          </div>
        </div>
        <a class="release-all" href="/releases/?project={project}">See all {name} releases</a>
      </section>
      <!-- latest-release:end -->"""
    return found


def updated(project, block):
    """The project page with its newest release in place, or None without markers."""
    html = (ROOT / "projects" / project / "index.html").read_text()
    if not MARKED.search(html):
        return None
    return MARKED.sub(lambda m: m[1] + block, html)


def main():
    for project, block in latest().items():
        page = ROOT / "projects" / project / "index.html"
        new = updated(project, block)
        if new is None:
            print(f"no latest-release markers in {page.relative_to(ROOT)}")
        elif new != page.read_text():
            page.write_text(new)
            print(f"updated {page.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
