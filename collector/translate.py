"""Translate headlines and teasers, so a reader can read other languages in their own.

NLLB-200 (Meta, distilled 600M, int8) runs locally through CTranslate2: no key and no cost.
The model is licensed CC BY-NC 4.0, so it may not be used commercially. The files are a
third-party conversion, pinned to one revision.

A full run over one day takes tens of minutes on a desktop CPU; fewer targets take less.

For every target language there is one file, tr/<lang>.json:
{story address: [headline, teaser, fingerprint of the original]}.
It doubles as the cache: a story whose text has not changed is not translated again.
"""

import hashlib
import json
import os
import re
import sys
import time
from pathlib import Path

# The chunked "Xet" download stalled here for good; plain HTTPS resumes and finishes.
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

MODEL = "JustFrederik/nllb-200-distilled-600M-ct2-int8"
REVISION = "302d78f00e6fdb50a1064059df7c392b735e9d05"
FILES = ["config.json", "model.bin", "shared_vocabulary.txt", "tokenizer.json"]
MODEL_DIR = Path(__file__).resolve().parent / ".models" / "nllb-200-600M"
CODES = {"de": "deu_Latn", "en": "eng_Latn", "ru": "rus_Cyrl"}
MAX_TOKENS = 200

# A sentence ends at . ! ? … before a capital or a quote. The look-behind keeps German
# dates ("1. Dezember") and similar numbers together.
SENTENCE_END = re.compile(r"(?<=[^\d\s][.!?…])\s+(?=[«\"„“(]?[A-ZÄÖÜА-ЯЁ])")


def sentences(text: str) -> list[str]:
    """The model drops text when given several sentences at once, so they go one by one."""
    return [part for part in SENTENCE_END.split(text.strip()) if part]


def fingerprint(story: dict) -> str:
    return hashlib.sha1(f"{story['title']}\n{story['summary']}".encode()).hexdigest()[:10]


def build(stories: list, target: str, previous: dict, translate) -> tuple[dict, int]:
    """The translations of all stories not already in `target`, and how many were new.

    `translate(texts, source, target)` returns one translation per text.
    """
    result, missing = {}, []
    for story in stories:
        if story["lang"] == target:
            continue
        mark = fingerprint(story)
        known = previous.get(story["url"])
        if known and known[2] == mark:
            result[story["url"]] = known
        else:
            missing.append((story, mark))

    for source in sorted({story["lang"] for story, _ in missing}):
        batch = [(story, mark) for story, mark in missing if story["lang"] == source]
        # Each different sentence is translated once.
        wanted = list(dict.fromkeys(
            part
            for story, _ in batch
            for part in [story["title"], *sentences(story["summary"])]
        ))
        done = dict(zip(wanted, translate(wanted, source, target)))
        for story, mark in batch:
            title = done[story["title"]]
            summary = " ".join(done[part] for part in sentences(story["summary"]))
            if title:
                result[story["url"]] = [title, summary, mark]
    return result, len(missing)


class Model:
    """Loads the model on first use, downloading it if it is not there yet."""

    def __init__(self):
        self.translator = None

    def load(self):
        os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
        import ctranslate2
        import tokenizers
        from huggingface_hub import snapshot_download

        if not all((MODEL_DIR / name).is_file() for name in FILES):
            snapshot_download(MODEL, revision=REVISION, allow_patterns=FILES, local_dir=MODEL_DIR)
        self.translator = ctranslate2.Translator(
            str(MODEL_DIR),
            device="cpu",
            compute_type="int8",
            intra_threads=max(1, (os.cpu_count() or 2) // 2),
        )
        self.tokenizer = tokenizers.Tokenizer.from_file(str(MODEL_DIR / "tokenizer.json"))

    def __call__(self, texts: list[str], source: str, target: str) -> list[str]:
        if self.translator is None:
            self.load()
        # NLLB reads "<source language> tokens </s>" and is told the target as first word.
        inputs = [
            [CODES[source], *self.tokenizer.encode(text, add_special_tokens=False).tokens[:MAX_TOKENS], "</s>"]
            for text in texts
        ]
        results = self.translator.translate_batch(
            inputs,
            target_prefix=[[CODES[target]]] * len(inputs),
            beam_size=2,
            max_batch_size=32,
            max_decoding_length=MAX_TOKENS + 56,
            no_repeat_ngram_size=4,  # stops the model from looping on odd input
        )
        return [
            self.tokenizer.decode(
                [self.tokenizer.token_to_id(token) for token in result.hypotheses[0][1:]]
            ).strip()
            for result in results
        ]


def add_translations(stories: list, out_dir: Path, translate=None, targets=tuple(CODES)) -> str:
    """Write tr/<lang>.json for every target and say what happened. Never fails the run."""
    translate = translate or Model()
    folder = out_dir / "tr"
    started = time.monotonic()
    total = 0
    try:
        folder.mkdir(parents=True, exist_ok=True)
        for target in targets:
            path = folder / f"{target}.json"
            try:
                previous = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                previous = {}
            result, new = build(stories, target, previous, translate)
            temporary = path.with_suffix(".tmp")
            temporary.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), "utf-8")
            temporary.replace(path)
            total += new
            print(f"  translated into {target}: {new} new, {len(result)} in total", flush=True)
    except Exception as error:  # no model, no network: the site works without translations
        print(f"  translation skipped: {type(error).__name__}: {error}", file=sys.stderr)
        return "off"
    return f"{total} new in {time.monotonic() - started:.0f} s"


if __name__ == "__main__":
    # Translate the stories of an earlier run without fetching the feeds again.
    data_dir = Path(__file__).resolve().parent.parent / "web" / "public" / "data"
    latest = json.loads((data_dir / "latest.json").read_text(encoding="utf-8"))
    print(add_translations(latest["stories"], data_dir, targets=sys.argv[1:] or tuple(CODES)))
