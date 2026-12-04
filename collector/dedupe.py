"""Group articles that report the same story.

Each article becomes a TF-IDF vector over the word stems of its headline and teaser:
words that are rare on that day (names, places) weigh much more than common ones.
An article joins the group whose members are on average most similar to it, if that
average reaches a threshold. No model and no extra dependency, so every decision can
be explained. It does not match stories across languages.
"""

import math
import re
from collections import Counter
from urllib.parse import urlsplit

STOPWORDS = set(
    """
    a an and are as at be been but by for from has have he her his how in into is it its
    more new not of on or over says she that the their they this to up was were what when
    who why will with after you your live
    der die das den dem des ein eine einer einem einen und oder aber auch auf aus bei bis
    durch fuer für im in ist mit nach nicht noch nur sich sie sind so über um von vor war
    wie wird zu zum zur es er ihr als am an mehr neue neuer neues
    и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только
    ее мне было вот от меня еще нет о из ему теперь когда даже ну ли если уже или ни быть
    был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где
    есть надо ней для мы тебя их чем была сам чтоб без будто при об после над
    """.split()
)

STEM_LENGTH = 5
TITLE_WEIGHT = 2.0
MIN_SHARED = 3
# Chosen on hand-labelled pairs from one day of news, see README.
THRESHOLD = 0.26
# Sport results follow templates ("X wins silver over 200 m"), so more overlap is needed.
TOPIC_THRESHOLDS = {"sport": 0.45}


def stems(text: str) -> list:
    words = re.findall(r"\w+", text.lower())
    return [
        w[:STEM_LENGTH] for w in words if w not in STOPWORDS and (len(w) > 2 or w.isdigit())
    ]


def canonical_url(url: str) -> str:
    parts = urlsplit(url)
    return parts.netloc.lower().removeprefix("www.") + parts.path.rstrip("/")


def vectorize(articles: list) -> list:
    """One normalised {stem: weight} vector per article. Rarity is counted per language."""
    weighted = []
    for article in articles:
        vector = dict.fromkeys(stems(article["summary"]), 1.0)
        vector.update(dict.fromkeys(stems(article["title"]), TITLE_WEIGHT))
        weighted.append(vector)

    totals = Counter(a["lang"] for a in articles)
    frequency = Counter((a["lang"], stem) for a, v in zip(articles, weighted) for stem in v)

    vectors = []
    for article, vector in zip(articles, weighted):
        lang = article["lang"]
        scaled = {s: w * math.log(totals[lang] / frequency[lang, s]) for s, w in vector.items()}
        length = math.sqrt(sum(w * w for w in scaled.values())) or 1.0
        vectors.append({s: w / length for s, w in scaled.items()})
    return vectors


def similarity(a: dict, b: dict) -> float:
    """Cosine similarity; zero if too few stems are shared to mean anything."""
    shared = a.keys() & b.keys()
    if len(shared) < MIN_SHARED:
        return 0.0
    return sum(a[s] * b[s] for s in shared)


def cluster(articles: list) -> list:
    """Return a list of groups. An article is compared with all members of a group on
    average, so one look-alike headline is not enough to chain unrelated stories."""
    ordered = sorted(articles, key=lambda a: a["published"])
    vectors = vectorize(ordered)
    groups = []  # lists of indexes into `ordered`
    by_url = {}
    for index, article in enumerate(ordered):
        url = canonical_url(article["url"])
        if url in by_url:  # the same article listed in several feeds
            by_url[url].append(index)
            continue
        best, best_score = None, TOPIC_THRESHOLDS.get(article["topic"], THRESHOLD)
        for group in groups:
            if ordered[group[0]]["lang"] != article["lang"]:
                continue
            score = sum(similarity(vectors[index], vectors[i]) for i in group) / len(group)
            if score >= best_score:
                best, best_score = group, score
        if best is None:
            best = []
            groups.append(best)
        best.append(index)
        by_url[url] = best
    return [[ordered[i] for i in group] for group in groups]
