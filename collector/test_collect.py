import json
import tempfile
import unittest
from pathlib import Path
from datetime import datetime, timezone
from unittest import mock

import briefs
import collect
import cross
import dedupe
import subtopics
import translate


def article(title, source="A", lang="en", url=None, topic="world"):
    return {
        "title": title,
        "url": url or f"https://example.com/{abs(hash((title, source)))}",
        "summary": "",
        "image": None,
        "published": "2026-01-01T00:00:00+00:00",
        "source": source,
        "lang": lang,
        "topic": topic,
    }


# Word rarity only means something among other articles, so tests add unrelated ones.
FILLER = [
    article(f"Topic{n} alpha{n} bravo{n} report", "Filler", url=f"https://filler.example/{n}")
    for n in range(40)
]


def groups_of(*articles):
    """Cluster the articles among the filler and return only their groups."""
    found = dedupe.cluster([*articles, *FILLER])
    return [g for g in found if g[0]["source"] != "Filler"]


class DedupeTest(unittest.TestCase):
    def test_same_story_from_two_outlets_is_merged(self):
        groups = groups_of(
            article("Parliament approves national climate budget", "A"),
            article("National climate budget approved by parliament", "B"),
        )
        self.assertEqual(len(groups), 1)

    def test_reworded_headline_is_matched_through_the_teaser(self):
        first = article("Five dead at nuclear centre", "A") | {
            "summary": "An explosion at the Sarov research institute killed five workers."
        }
        second = article("Sarov explosion kills workers", "B") | {
            "summary": "Five people died at the nuclear research institute, officials said."
        }
        self.assertEqual(len(groups_of(first, second)), 1)

    def test_different_stories_stay_apart(self):
        groups = groups_of(
            article("Parliament approves national climate budget", "A"),
            article("Parliament debates new school reform", "B"),
        )
        self.assertEqual(len(groups), 2)

    def test_sport_needs_more_overlap(self):
        # The same medium similarity merges world news but not sport results.
        with mock.patch.object(dedupe, "similarity", return_value=0.35):
            for topic, expected in (("world", 1), ("sport", 2)):
                pair = [article("a", "A", topic=topic), article("b", "B", topic=topic)]
                self.assertEqual(len(dedupe.cluster(pair)), expected, topic)

    def test_languages_are_never_mixed(self):
        title = "Apple Google Microsoft Amazon"
        groups = dedupe.cluster(
            [article(title, "A", lang="en"), article(title, "B", lang="de")]
        )
        self.assertEqual(len(groups), 2)

    def test_same_url_is_merged(self):
        url = "https://www.example.com/story"
        groups = dedupe.cluster(
            [article("One headline", url=url), article("Another one", url=url + "/?utm=x")]
        )
        self.assertEqual(len(groups), 1)


class CollectTest(unittest.TestCase):
    def test_clean_text_removes_markup(self):
        self.assertEqual(collect.clean_text("<p>Fish &amp;  <b>chips</b></p>"), "Fish & chips")

    def test_shorten_cuts_on_word_boundary(self):
        self.assertEqual(collect.shorten("alpha beta gamma", 12), "alpha beta…")

    def test_longer_feed_text_keeps_paragraphs_and_is_capped(self):
        body = "<p>" + "word " * 80 + "</p><script>x()</script><p>" + "more " * 300 + "</p>"
        text = collect.longer_text({"summary": "Short.", "content": [{"value": body}]})
        self.assertEqual(text.count("\n"), 1)
        self.assertNotIn("x()", text)
        self.assertLessEqual(len(text), collect.MORE_LENGTH + 1)

    licensed = {"license": "CC BY 3.0"}
    footer = '<div class="gv-rss-footer"><span class="credit-label">Written by</span> <a href="#">Ann Lee</a></div>'

    def test_full_text_needs_a_licence_and_keeps_the_credit(self):
        body = '<p>Fact.</p><div class="wp-caption x"><p>Photo by Bo.</p></div><p>More.</p>' + self.footer
        entry = {"content": [{"value": body}]}
        self.assertIsNone(collect.full_text(entry, {}))
        found = collect.full_text(entry, self.licensed)
        self.assertEqual((found["text"], found["by"]), ("Fact.\nMore.", "Written by: Ann Lee"))

    def test_taken_over_articles_are_not_shown_in_full(self):
        for note in (
            "An edited version is republished as part of a content-sharing agreement.",
            "Переведённая версия публикуется в рамках соглашения об обмене контентом.",
        ):
            entry = {"content": [{"value": f"<p>{note}</p><p>Text.</p>{self.footer}"}]}
            self.assertIsNone(collect.full_text(entry, self.licensed))

    def test_teaser_only_ignores_the_full_content(self):
        entry = {"summary": "Short.", "content": [{"value": "<p>" + "word " * 100 + "</p>"}]}
        self.assertEqual(collect.longer_text(entry, teaser_only=True), "")

    def test_inline_tags_leave_no_gap(self):
        self.assertEqual(collect.paragraphs('<p>In <a href="#">Hungary</a>.<br>Next</p>'), "In Hungary.\nNext")

    def test_link_labels_are_left_out(self):
        text = collect.paragraphs("<p>Fact.</p><p><a>Continue reading...</a></p><p>Читать далее →</p>")
        self.assertEqual(text, "Fact.")

    def test_a_short_teaser_has_no_longer_text(self):
        self.assertEqual(collect.longer_text({"summary": "<p>Short.</p>"}), "")

    def test_unsafe_links_are_rejected(self):
        entry = {"title": "x", "link": "javascript:alert(1)"}
        source = {"name": "A", "lang": "en", "topic": "world"}
        self.assertIsNone(collect.parse_entry(entry, source, datetime.now(timezone.utc)))

    def test_story_prefers_specific_topic_and_lists_each_source_once(self):
        story = collect.to_story(
            [article("t", "A"), article("t", "B", topic="tech"), article("t", "A")]
        )
        self.assertEqual(story["topic"], "tech")
        self.assertEqual([s["name"] for s in story["sources"]], ["A", "B"])

    def test_first_source_is_the_one_whose_headline_is_shown(self):
        with_image = article("t2", "B") | {"image": "https://example.com/a.jpg"}
        story = collect.to_story([article("t1", "A"), with_image])
        first = {"name": "B", "title": "t2", "url": story["url"]}
        self.assertEqual(story["sources"][0], first)

    def test_story_takes_the_subtopic_of_its_own_topic(self):
        group = [
            article("t", "A") | {"sub": "europe"},
            article("t", "B", topic="tech"),
            article("t", "C", topic="tech") | {"sub": "ai"},
        ]
        story = collect.to_story(group)
        self.assertEqual((story["topic"], story["sub"]), ("tech", "ai"))


class BriefTest(unittest.TestCase):
    @staticmethod
    def story(key, *outlets, event=None):
        sources = [{"name": o, "title": f"{o} headline", "url": f"{key}/{o}"} for o in outlets]
        return {"id": key, "url": sources[0]["url"], "event": event, "sources": sources}

    def build(self, stories, ask, folder):
        return briefs.build(stories, {"a/A": "Teaser."}, Path(folder), ask)

    def test_only_events_of_two_outlets_and_linked_languages_count_together(self):
        stories = [self.story("a", "A"), self.story("b", "B", "C"), self.story("c", "D", event="e"),
                   self.story("d", "E", "F", event="e")]
        found = briefs.events(stories, {})
        self.assertEqual([event["outlets"] for event in found], [3, 2])

    def test_two_feeds_of_one_house_are_one_outlet(self):
        self.assertEqual(briefs.events([self.story("a", "ORF Wien", "ORF Regionen")], {}), [])

    def test_summary_marks_every_version_and_is_not_paid_for_twice(self):
        calls = []

        def ask(items):
            calls.append(items)
            return {"de": "d", "en": "e", "ru": "r"}

        with tempfile.TemporaryDirectory() as folder:
            stories = [self.story("a", "A", event="e"), self.story("b", "B", event="e")]
            first = self.build(stories, ask, folder)
            self.assertEqual(sorted(first), ["a/A", "b/B"])
            self.assertTrue(all(s["brief"] for s in stories))
            (Path(folder) / "briefs.json").write_text(json.dumps(first), "utf-8")
            self.assertEqual(self.build(stories, ask, folder), first)
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0][0]["teaser"], "Teaser.")

    def test_failures_stop_asking_but_not_the_run(self):
        calls = []

        def ask(items):
            calls.append(items)
            raise RuntimeError("no credit")

        stories = [self.story(str(n), "A", "B") for n in range(10)]
        with tempfile.TemporaryDirectory() as folder, mock.patch("sys.stderr"):
            self.assertEqual(self.build(stories, ask, folder), {})
        self.assertEqual(len(calls), briefs.MAX_FAILURES)

    def test_without_credentials_nothing_happens(self):
        with mock.patch.dict("os.environ", {}, clear=True), tempfile.TemporaryDirectory() as folder:
            self.assertEqual(briefs.build([self.story("a", "A", "B")], {}, Path(folder)), {})


class SubtopicTest(unittest.TestCase):
    def test_address_section_decides_first(self):
        url = "https://www.theguardian.com/film/2026/some-story"
        self.assertEqual(subtopics.classify("culture", url, "A new album"), "film")

    def test_headline_words_in_three_languages(self):
        for topic, title, expected in [
            ("sport", "Спартак выиграл футбольный матч", "football"),
            ("tech", "OpenAI zeigt neues Modell", "ai"),
            ("science", "NASA delays Moon landing", "space"),
        ]:
            self.assertEqual(subtopics.classify(topic, "https://x.example/a", title), expected, title)

    def test_short_words_must_match_completely(self):
        url = "https://x.example/a"
        self.assertIsNone(subtopics.classify("tech", url, "Aim higher with kindness"))
        self.assertEqual(subtopics.classify("tech", url, "What AI cannot do"), "ai")

    def test_only_subtopics_of_the_own_topic(self):
        self.assertIsNone(subtopics.classify("health", "https://x.example/football/a", "NASA"))

    def test_every_feed_subtopic_is_known(self):
        sources = json.loads((collect.ROOT / "sources.json").read_text(encoding="utf-8"))
        feed_only = {"austria": {"vienna", "politics", "regions"}}
        for source in sources:
            if "sub" in source:
                known = set(subtopics.RULES[source["topic"]]) | feed_only.get(source["topic"], set())
                self.assertIn(source["sub"], known, source["url"])


def likeness(size, *pairs):
    """A similarity table: zero except for the given (i, j, value) pairs."""
    table = [[0.0] * size for _ in range(size)]
    for i, j, value in pairs:
        table[i][j] = table[j][i] = value
    return table


class CrossLanguageTest(unittest.TestCase):
    def test_only_other_languages_are_linked(self):
        table = likeness(3, (0, 1, 0.95), (0, 2, 0.9))
        self.assertEqual([sorted(g) for g in cross.link(["en", "en", "de"], table)], [[0, 2]])

    def test_a_pair_must_be_each_others_closest_match(self):
        # German story 1 is closer to English story 2, so story 0 must not take it.
        table = likeness(3, (0, 1, 0.8), (2, 1, 0.9))
        self.assertEqual([sorted(g) for g in cross.link(["en", "de", "en"], table)], [[1, 2]])

    def test_weak_likeness_is_ignored(self):
        self.assertEqual(cross.link(["en", "de"], likeness(2, (0, 1, 0.5))), [])

    def test_three_languages_need_every_pair_to_agree(self):
        langs = ["de", "en", "ru"]
        all_close = likeness(3, (0, 1, 0.9), (0, 2, 0.85), (1, 2, 0.8))
        self.assertEqual([sorted(g) for g in cross.link(langs, all_close)], [[0, 1, 2]])
        chain = likeness(3, (0, 1, 0.9), (1, 2, 0.85), (0, 2, 0.2))
        self.assertEqual([sorted(g) for g in cross.link(langs, chain)], [[0, 1]])

    def test_event_members_share_id_topic_and_subtopic(self):
        stories = [
            {"id": "b", "topic": "world", "sub": None},
            {"id": "a", "topic": "tech", "sub": "ai"},
        ]
        cross.mark(stories, [[0, 1]])
        for story in stories:
            self.assertEqual((story["event"], story["topic"], story["sub"]), ("a", "tech", "ai"))

    def test_a_missing_model_does_not_stop_the_run(self):
        stories = [{"lang": "en", "title": "t", "summary": ""}, {"lang": "de", "title": "t", "summary": ""}]
        with mock.patch.object(cross, "embed", side_effect=ImportError("no model")), mock.patch("sys.stderr"):
            self.assertEqual(cross.add_events(stories), 0)

    def test_other_languages_count_for_the_ranking(self):
        def story(name, outlets, event=None):
            found = {"name": name, "sources": [{}] * outlets, "published": "2026-01-01"}
            return found | ({"event": event} if event else {})

        ranked = collect.rank([story("alone", 2), story("en", 1, "e"), story("de", 2, "e")])
        self.assertEqual(ranked[-1]["name"], "alone")


class TranslationTest(unittest.TestCase):
    story = {"url": "u1", "lang": "en", "title": "Title", "summary": "One. Two."}

    @staticmethod
    def fake(texts, source, target):
        return [f"{target}:{text}" for text in texts]

    def test_sentences_keep_german_dates_together(self):
        self.assertEqual(
            translate.sentences("Ab dem 1. Jänner gilt das. Die Mieten sinken."),
            ["Ab dem 1. Jänner gilt das.", "Die Mieten sinken."],
        )

    def test_only_other_languages_are_translated_sentence_by_sentence(self):
        result, new = translate.build([self.story, dict(self.story, url="u2", lang="ru")], "ru", {}, self.fake)
        self.assertEqual(new, 1)
        self.assertEqual(result["u1"][:2], ["ru:Title", "ru:One. ru:Two."])
        self.assertNotIn("u2", result)

    def test_unchanged_stories_are_not_translated_again(self):
        first, _ = translate.build([self.story], "ru", {}, self.fake)
        again, new = translate.build([self.story], "ru", first, self.fake)
        self.assertEqual((again, new), (first, 0))
        changed, new = translate.build([dict(self.story, title="Other")], "ru", first, self.fake)
        self.assertEqual((changed["u1"][0], new), ("ru:Other", 1))

    def test_a_missing_model_does_not_stop_the_run(self):
        def broken(*_):
            raise ImportError("no model")

        with tempfile.TemporaryDirectory() as folder, mock.patch("sys.stderr"):
            self.assertEqual(translate.add_translations([self.story], Path(folder), broken), "off")


if __name__ == "__main__":
    unittest.main()
