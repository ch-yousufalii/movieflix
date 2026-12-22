"""Extract public watch-page links from one MovieBoxHD listing. No video downloads."""
import json
import re
import sys
from html.parser import HTMLParser
from urllib.parse import parse_qs, urljoin, urlsplit


class Listing(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = {}
        self.current = None
        self.page = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta" and attrs.get("property") in ("og:title", "og:url"):
            self.page[attrs["property"]] = attrs.get("content") or ""
        if tag == "a":
            self.current = self.add(attrs.get("href"))
        elif self.current is not None and attrs.get("title"):
            classes = (attrs.get("class") or "").split()
            for key in ("title", "meta"):
                if "poster-" + key in classes:
                    self.current[key] = attrs["title"]

    def add(self, href):
        url = urlsplit(urljoin("https://movieboxhd.net/", href or ""))
        if url.scheme != "https" or url.netloc != "movieboxhd.net":
            return
        if not re.fullmatch(r"/(?:[a-z]{2,3}/)?play/[\w-]{1,240}-[A-Za-z0-9]{6,24}/?", url.path, re.ASCII):
            return
        entry = self.links.setdefault(url.path, {"url": "https://movieboxhd.net" + url.path})
        provider_id = parse_qs(url.query).get("id", [""])[0]
        if re.fullmatch(r"[0-9]{1,24}", provider_id):
            entry["url"] = "https://movieboxhd.net" + url.path + "?id=" + provider_id
        return entry

    def handle_endtag(self, tag):
        if tag == "a":
            self.current = None


if __name__ == "__main__":
    parser = Listing()
    parser.feed(sys.stdin.read())
    parser.close()
    current = parser.add(parser.page.get("og:url"))
    if current and parser.page.get("og:title"):
        current["title"] = parser.page["og:title"].removesuffix(" - MovieBox")
    if not parser.links:
        sys.exit("No MovieBoxHD /play/ links found. Provide listing HTML on standard input.")
    print(json.dumps(list(parser.links.values()), ensure_ascii=False, indent=2))
