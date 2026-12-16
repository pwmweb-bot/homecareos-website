"""Run from the website root with python3 scripts/check_search.py."""
import json
import re
from pathlib import Path
from xml.etree import ElementTree
from html.parser import HTMLParser


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.tags = []
        self.blocks = []
        self.text = []
        self.mode = None
        self.feed(Path(path).read_text(encoding="utf8"))

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag, attrs))
        if tag in ("script", "style"):
            self.mode = "schema" if attrs.get("type") == "application/ld+json" else "skip"

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.mode = None

    def handle_data(self, data):
        if self.mode == "schema":
            self.blocks.append(json.loads(data))
        elif not self.mode:
            self.text.append(data)


def require(ok, context):
    if not ok:
        raise SystemExit("Search check failed for " + context)


def normal(value):
    return " ".join(value.split())


root = "https://www.homecareos.co.uk/"
urls = {node.text for node in ElementTree.parse("sitemap.xml").findall(".//{*}loc")}
for path, url in [("index.html", root), ("pricing.html", root + "pricing.html")]:
    page = Page(path)
    visible = normal(" ".join(page.text))
    require(url in urls, path + " sitemap")
    require([a.get("href") for t, a in page.tags if t == "link" and a.get("rel") == "canonical"] == [url], path + " canonical")
    for tag in ("title", "h1"):
        require(sum(t == tag for t, a in page.tags) == 1, path + " " + tag)
    require(any(a.get("name") == "description" and a.get("content") for t, a in page.tags if t == "meta"), path + " description")
    require("£99" in visible and not re.search(r"£49\b", visible), path + " new agency offer")
    require(any(a.get("data-plan") == "new-agency" for t, a in page.tags if t == "script"), path + " calculator plan")
    require(any('"price": "99.00"' in json.dumps(b) for b in page.blocks), path + " structured price")
    if path == "index.html":
        faq = next(b for b in page.blocks if b.get("@type") == "FAQPage")
        for item in faq["mainEntity"]:
            require(normal(item["acceptedAnswer"]["text"]) in visible, item["name"])
        for nation in ("cqc", "care-inspectorate", "ciw", "rqia"):
            target = nation + "-inspection-ready.html"
            require(root + target in urls and any(t == "a" and a.get("href") == "/" + target for t, a in page.tags), target)
    print(path, "passed")
summary = Path("llms.txt").read_text(encoding="utf8")
require(all(cost in summary for cost in ("£99", "£109", "£149")) and not re.search(r"£49\b", summary), "llms.txt")
print("llms.txt passed")
