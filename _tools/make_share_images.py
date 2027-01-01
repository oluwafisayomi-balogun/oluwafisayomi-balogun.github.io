"""Draw og/<page>.png (1200x630) for every page, plus apple-touch-icon.png.

    pip install playwright && playwright install chromium
    python3 _tools/make_share_images.py

The words come from each page's own <h1> and description, so run this again
after changing either one.
"""
import asyncio
import html
import re
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
FONT = (ROOT / "fonts").as_uri()

CSS = f"""
@font-face {{ font-family: DM; font-weight: 300; src: url({FONT}/dm-mono-300.woff2); }}
@font-face {{ font-family: DM; font-weight: 400; src: url({FONT}/dm-mono-400.woff2); }}
* {{ box-sizing: border-box; margin: 0; }}
body {{ background: #faf9f6; color: #1c1b1f; font-family: DM; }}
.board {{ position: absolute; background: conic-gradient(#ecebe7 25%, transparent 0 50%, #ecebe7 0 75%, transparent 0); }}
"""

CARD = """<style>{css}
body {{ width: 1200px; height: 630px; padding: 72px; display: flex; flex-direction: column; }}
.board {{ inset: 0 0 0 auto; width: 420px; background-size: 210px 210px; }}
p, h1, div {{ position: relative; }}
.who {{ font-size: 26px; }}
h1 {{ margin-top: auto; font-size: {size}px; font-weight: 300; line-height: 1.12; letter-spacing: -0.02em; text-wrap: balance; }}
.desc {{ margin-top: 28px; font-size: 27px; line-height: 1.5; text-wrap: pretty; }}
</style><div class="board"></div><p class="who">fisayo.dev</p><h1>{title}</h1><p class="desc">{desc}</p>"""

ICON = """<style>{css}
body {{ width: 180px; height: 180px; background: #1c1b1f; color: #faf9f6; display: grid; place-items: center; }}
b {{ font-weight: 400; font-size: 84px; letter-spacing: -0.06em; }}
</style><b>~/f</b>"""


def cards():
    for page in [ROOT / "index.html", ROOT / "releases/index.html", *sorted(ROOT.glob("projects/**/index.html"))]:
        text = page.read_text()
        name = re.search(r'og:image" content="https://fisayo\.dev/og/([\w-]+)\.png"', text)
        if not name:
            print(f"skipped {page.relative_to(ROOT)}: it does not use an og/ image")
            continue
        title = re.sub(r"<span.*?</span>", "", re.search(r"<h1[^>]*>(.*?)</h1>", text, re.S)[1], flags=re.S).strip()
        desc = html.unescape(re.search(r'name="description"\s+content="(.*?)"', text, re.S)[1])
        yield name[1], title, desc


async def main():
    (ROOT / "og").mkdir(exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch()

        async def draw(path, body, width, height):
            page = await browser.new_page(viewport={"width": width, "height": height})
            tmp = ROOT / "og" / f".{path.stem}.html"  # a file, so the fonts may load
            tmp.write_text('<!doctype html><meta charset="utf-8">' + body)
            try:
                await page.goto(tmp.as_uri())
                await page.evaluate("document.fonts.ready")
                await page.screenshot(path=path)
            finally:
                tmp.unlink()
            await page.close()
            print(path.relative_to(ROOT), path.stat().st_size // 1024, "KB")

        jobs = [draw(ROOT / "apple-touch-icon.png", ICON.format(css=CSS), 180, 180)]
        for name, title, desc in cards():
            size = 76 if len(title) < 30 else 62
            body = CARD.format(css=CSS, title=title, desc=html.escape(desc), size=size)
            jobs.append(draw(ROOT / "og" / f"{name}.png", body, 1200, 630))
        await asyncio.gather(*jobs)
        await browser.close()


asyncio.run(main())
