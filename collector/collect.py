"""Daily collection run: fetch RSS feeds, clean, de-duplicate, write JSON for the website."""

import argparse
import calendar
import hashlib
import html
import json
import re
import sys
import time
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import feedparser

import briefs
import cross
import dedupe
import digest
import subtopics
import translate

ROOT = Path(__file__).resolve().parent
DEFAULT_OUT = ROOT.parent / "web" / "public" / "data"

USER_AGENT = "daybrief-feed-reader/1.0"
TIMEOUT_SECONDS = 20
MAX_FEED_BYTES = 8_000_000
WINDOW_HOURS = 36
PER_FEED_LIMIT = 30
SUMMARY_LENGTH = 240
MORE_LENGTH = 1200  # longer feed text, shown when a story is opened
# Link labels that feeds leave at the end of their text.
READ_ON = re.compile(
    r"(?i)^(continue reading|read more|read full story|comments|weiterlesen|mehr lesen|читать далее|читать дальше)\W*$"
)
HISTORY_LIMIT = 60


def clean_text(value: str) -> str:
    text = re.sub(r"<[^>]+>", " ", value or "")
    return " ".join(html.unescape(text).split())


def shorten(text: str, limit: int = SUMMARY_LENGTH) -> str:
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(" ", 1)[0].rstrip(".,;:–- ") + "…"


def paragraphs(value: str) -> str:
    """Plain text of a feed's HTML, one paragraph per line."""
    text = re.sub(r"(?is)<(script|style|figure)\b.*?</\1>", " ", value or "")
    text = re.sub(r"(?i)</(p|div|li|h[1-6]|blockquote)>|<br\s*/?>", "\n", text)
    # Inline tags go without leaving a gap, or "Hungary." would become "Hungary ."
    text = re.sub(r"(?i)</?(a|abbr|b|code|em|i|mark|span|strong|sub|sup|u)\b[^>]*>", "", text)
    lines = (clean_text(line) for line in text.split("\n"))
    # WordPress feeds end with "The post ... appeared first on ...".
    kept = (line for line in lines if line and not READ_ON.match(line))
    return "\n".join(line for line in kept if "appeared first on" not in line)


# Outlets whose own articles may be reposted in full, with attribution.
LICENSES = {
    "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
    "CC BY-NC-SA 4.0": "https://creativecommons.org/licenses/by-nc-sa/4.0/",
}
# Wording that marks an article taken over from someone else, which the licence does not cover.
TAKEN_OVER = re.compile(
    r"(?i)content[- ]sharing|content partnership|republished|first appeared|originally delivered|"
    r"originally published (?!on global voices)|соглашени\w* (об обмене|о сотрудничестве|о партн)|"
    r"перепубликов|(впервые|изначально) (\w+ )?опубликов|gastbeitrag|crosspost|zuerst (erschienen|veröffentlicht)"
)
CREDIT = re.compile(r'(?s)class="credit-label">(.*?)</span>\s*<a[^>]*>(.*?)</a>')


def full_text(entry, source: dict) -> dict | None:
    """The whole article, only for a source with an open licence and only if it is the outlet's own."""
    name = source.get("license")
    body = max((c.get("value", "") for c in entry.get("content", [])), key=len, default="")
    if not name or not body:
        return None
    # Global Voices names author and translator in a footer; others use the feed's author field.
    credit = "; ".join(f"{clean_text(role)}: {clean_text(who)}" for role, who in CREDIT.findall(body))
    credit = credit or ", ".join(a["name"] for a in entry.get("authors", []) if a.get("name"))
    if not credit or "Guest Contributor" in credit:  # the licence requires naming the author
        return None
    # Photo captions (their pictures have other licences), adverts, and the footer read above.
    body = body.split('<div class="gv-rss-footer"')[0]
    body = re.sub(r'(?s)<div[^>]*class="(?:wp-caption[ "]|netzpolitik-cta).*?</div>', " ", body)
    body = re.sub(r'(?s)<p class="originally-published">.*?</p>', " ", body)
    lines = [l for l in paragraphs(body).split("\n") if "Spende jetzt" not in l and l.strip("─✦ ")]
    tags = " ".join(t.get("term", "") for t in entry.get("tags", []))
    if not lines or TAKEN_OVER.search(" ".join([tags, *lines[:6], *lines[-3:]])):
        return None
    return {"text": "\n".join(lines), "by": credit, "license": name, "licenseUrl": LICENSES[name]}


def longer_text(entry, teaser_only: bool = False) -> str:
    """What the feed offers beyond the teaser on the card; empty if nothing.

    Only text the publisher put into its own feed: article pages are never fetched.
    """
    offered = [entry.get("summary", ""), *(c.get("value", "") for c in entry.get("content", []))]
    if teaser_only:
        offered = offered[:1]
    best = max((paragraphs(value) for value in offered), key=len)
    return shorten(best, MORE_LENGTH) if len(best) > SUMMARY_LENGTH else ""


def is_web_url(url: str) -> bool:
    return url.startswith(("https://", "http://"))


def find_image(entry) -> str | None:
    candidates = [m.get("url") for m in entry.get("media_content", [])]
    candidates += [m.get("url") for m in entry.get("media_thumbnail", [])]
    candidates += [
        link.get("href")
        for link in entry.get("links", [])
        if link.get("type", "").startswith("image/")
    ]
    body = entry.get("summary", "") + "".join(c.get("value", "") for c in entry.get("content", []))
    match = re.search(r'<img[^>]+src="([^"]+)"', body)
    if match:
        candidates.append(html.unescape(match.group(1)))
    return next((url for url in candidates if url and url.startswith("https://")), None)


def parse_entry(entry, source: dict, now: datetime) -> dict | None:
    title = clean_text(entry.get("title", ""))
    url = entry.get("link", "").strip()
    if not title or not is_web_url(url):
        return None
    stamp = entry.get("published_parsed") or entry.get("updated_parsed")
    published = datetime.fromtimestamp(calendar.timegm(stamp), timezone.utc) if stamp else now
    published = min(published, now)  # some feeds carry dates in the future
    if now - published > timedelta(hours=WINDOW_HOURS):
        return None
    summary = clean_text(entry.get("summary", ""))
    return {
        "title": title,
        "url": url,
        "summary": "" if summary == title else shorten(summary),
        "image": find_image(entry),
        # A dict is a full article under an open licence, a string a longer excerpt.
        "more": full_text(entry, source) or longer_text(entry, source.get("teaserOnly", False)),
        "published": published.isoformat(timespec="seconds"),
        "source": source["name"],
        "lang": source["lang"],
        "topic": source["topic"],
        "sub": source.get("sub") or subtopics.classify(source["topic"], url, title),
    }


def fetch(source: dict, now: datetime) -> tuple[list, dict]:
    started = time.monotonic()
    report = {key: source[key] for key in ("name", "lang", "topic")} | {"sub": source.get("sub")}
    try:
        request = urllib.request.Request(source["url"], headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            feed = feedparser.parse(response.read(MAX_FEED_BYTES))
        if feed.bozo and not feed.entries:
            raise ValueError("not a readable feed")
        parsed = (parse_entry(e, source, now) for e in feed.entries)
        articles = [a for a in parsed if a]
        articles.sort(key=lambda a: a["published"], reverse=True)
        articles = articles[:PER_FEED_LIMIT]
        report.update(ok=True, count=len(articles))
    except Exception as error:  # one broken feed must not stop the run
        articles = []
        report.update(ok=False, count=0, error=f"{type(error).__name__}: {error}"[:200])
    report["ms"] = round((time.monotonic() - started) * 1000)
    return articles, report


def to_story(group: list) -> dict:
    """Merge a group of articles into one card."""
    # An article that may be shown in full goes first, then one with a picture.
    main = max(group, key=lambda a: (isinstance(a.get("more"), dict), bool(a["image"]), len(a["summary"])))
    sources, seen = [], set()
    # The main article comes first: the card shows its source next to its headline.
    for article in [main, *group]:
        if article["source"] not in seen:
            seen.add(article["source"])
            sources.append({key: article[key] for key in ("title", "url")} | {"name": article["source"]})
    # A story in a specific section beats the same story in a general "world" feed.
    topic = next((a["topic"] for a in group if a["topic"] != "world"), main["topic"])
    return {
        "id": hashlib.sha1(main["url"].encode()).hexdigest()[:12],
        "title": main["title"],
        "summary": main["summary"],
        "url": main["url"],
        "image": main["image"],
        "lang": main["lang"],
        "topic": topic,
        "sub": next((a.get("sub") for a in group if a["topic"] == topic and a.get("sub")), None),
        "published": max(a["published"] for a in group),
        "sources": sources,
        "more": main.get("more", ""),
    }


def rank(stories: list) -> list:
    """Stories covered by more outlets first, then the newest.

    Versions of one event in other languages count as coverage too.
    """
    outlets = Counter()
    for story in stories:
        outlets[story.get("event")] += len(story["sources"])

    def key(story):
        event = story.get("event")
        return (outlets[event] if event else len(story["sources"]), story["published"])

    return sorted(stories, key=key, reverse=True)


def read_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def write_json(path: Path, data) -> None:
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")
    temporary.replace(path)


def run(out_dir: Path, targets: tuple = tuple(translate.CODES)) -> int:
    started = time.monotonic()
    now = datetime.now(timezone.utc)
    sources = json.loads((ROOT / "sources.json").read_text(encoding="utf-8"))

    with ThreadPoolExecutor(max_workers=10) as pool:
        results = list(pool.map(lambda s: fetch(s, now), sources))
    articles = [a for found, _ in results for a in found]
    reports = [report for _, report in results]

    if not articles:
        print("No articles fetched; keeping the previous data.", file=sys.stderr)
        return 1

    stories = [to_story(g) for g in dedupe.cluster(articles)]
    events = cross.add_events(stories)
    stories = rank(stories)
    # Kept in a file of its own, which the site loads only when a story is opened.
    longer = {story["url"]: text for story in stories if (text := story.pop("more"))}
    for story in stories:
        if isinstance(longer.get(story["url"]), dict):
            story["full"] = True  # the card says so
    summaries = digest.build(stories)
    out_dir.mkdir(parents=True, exist_ok=True)
    summed_up = briefs.build(stories, {a["url"]: a["summary"] for a in articles}, out_dir)
    stats = {
        "date": now.isoformat(timespec="seconds"),
        "feeds": len(reports),
        "failed": sum(not r["ok"] for r in reports),
        "articles": len(articles),
        "stories": len(stories),
        "merged": len(articles) - len(stories),
        "events": events,
        "seconds": round(time.monotonic() - started, 1),
    }

    write_json(out_dir / "briefs.json", summed_up)
    # Before latest.json, so the site never shows new stories with yesterday's translations.
    translated = translate.add_translations(stories, out_dir, targets=targets) if targets else "off"
    write_json(out_dir / "more.json", longer)
    write_json(
        out_dir / "latest.json",
        {"stats": stats, "feeds": reports, "digest": summaries, "stories": stories},
    )
    history = read_json(out_dir / "history.json", [])
    write_json(out_dir / "history.json", (history + [stats])[-HISTORY_LIMIT:])

    print(
        f"{stats['articles']} articles -> {stats['stories']} stories "
        f"({stats['merged']} duplicates merged, {events} events in several languages), {stats['failed']}/{stats['feeds']} feeds failed, "
        f"digest: {', '.join(summaries) or 'off'}, stories with an AI summary: {len(summed_up)}, "
        f"translations: {translated}"
    )
    for report in reports:
        if not report["ok"]:
            print(f"  failed: {report['name']} ({report['lang']}) {report['error']}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="output directory")
    parser.add_argument(
        "--translate-to",
        nargs="*",
        choices=sorted(translate.CODES),
        default=list(translate.CODES),
        help="languages to translate into; give none to skip translating (much faster)",
    )
    options = parser.parse_args()
    sys.exit(run(options.out, tuple(options.translate_to)))
