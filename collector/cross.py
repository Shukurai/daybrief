"""Link stories about the same event in different languages.

dedupe.py compares words, so it only works within one language. Here a small multilingual
sentence model turns headline and teaser into a vector; vectors of texts with the same
meaning lie close together, whatever the language. The model runs locally.

Linking is deliberately cautious, because a wrong merge hides a story:
- two stories must be each other's closest match among all stories of the two languages;
- an event holds at most one story per language;
- every pair inside an event has to reach the threshold.

The stories stay separate in the data and only share an `event` id, so the website can
show one card to a reader of several languages and the usual card to everybody else.
"""

import os
import sys
from itertools import combinations
from pathlib import Path

MODEL = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
MODEL_DIR = Path(__file__).resolve().parent / ".models"
THRESHOLD = 0.70


def text_of(story: dict) -> str:
    return f"{story['title']}. {story['summary']}".strip()


def embed(texts: list[str]):
    """Unit vectors, one row per text."""
    os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
    import numpy
    from fastembed import TextEmbedding

    model = TextEmbedding(MODEL, cache_dir=str(MODEL_DIR))
    vectors = numpy.array(list(model.embed(texts)))
    return vectors / numpy.linalg.norm(vectors, axis=1, keepdims=True)


def link(langs: list[str], similar, threshold: float = THRESHOLD) -> list[list[int]]:
    """Groups of two or more story positions. `similar[i][j]` is the likeness of two stories."""
    by_lang: dict[str, list[int]] = {}
    for position, lang in enumerate(langs):
        by_lang.setdefault(lang, []).append(position)

    pairs = []
    for first, second in combinations(sorted(by_lang), 2):
        left, right = by_lang[first], by_lang[second]
        closest_right = {i: max(right, key=lambda j: similar[i][j]) for i in left}
        closest_left = {j: max(left, key=lambda i: similar[i][j]) for j in right}
        pairs += [
            (similar[i][j], i, j)
            for i, j in closest_right.items()
            if closest_left[j] == i and similar[i][j] >= threshold
        ]

    group_of = {i: [i] for i in range(len(langs))}
    for _, i, j in sorted(pairs, reverse=True):
        a, b = group_of[i], group_of[j]
        if a is b or {langs[x] for x in a} & {langs[x] for x in b}:
            continue
        if any(similar[x][y] < threshold for x in a for y in b):
            continue
        merged = a + b
        for position in merged:
            group_of[position] = merged
    return [group for i, group in group_of.items() if len(group) > 1 and min(group) == i]


def mark(stories: list, groups: list[list[int]]) -> None:
    """Give the stories of each group a shared event id, topic and subtopic."""
    for group in groups:
        members = [stories[i] for i in sorted(group)]
        # As within one language: a specific section beats the general "world".
        topic = next((s["topic"] for s in members if s["topic"] != "world"), "world")
        sub = next((s["sub"] for s in members if s["topic"] == topic and s["sub"]), None)
        event = min(s["id"] for s in members)
        for story in members:
            story.update(event=event, topic=topic, sub=sub)


def add_events(stories: list) -> int:
    """Mark events in place and return their number. Never fails the daily run."""
    if len({s["lang"] for s in stories}) < 2:
        return 0
    try:
        vectors = embed([text_of(s) for s in stories])
    except Exception as error:  # no model, no network: the site works without events
        print(f"  cross-language merging skipped: {type(error).__name__}: {error}", file=sys.stderr)
        return 0
    groups = link([s["lang"] for s in stories], (vectors @ vectors.T).tolist())
    mark(stories, groups)
    return len(groups)
