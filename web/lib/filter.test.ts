import assert from "node:assert/strict";
import { test } from "node:test";
import type { Story } from "./data.ts";
import {
  balanceLanguages,
  frontPage,
  groupEvents,
  isWanted,
  restoreTopics,
  sortStories,
  coverAustria,
  toggleRequired,
  toggleTopicLang,
  withoutSources,
  wordMatcher,
} from "./filter.ts";

const story: Story = {
  id: "1",
  title: "Headline A",
  summary: "Teaser A",
  url: "https://a.example/1",
  image: "https://a.example/1.jpg",
  lang: "en",
  topic: "world",
  published: "2026-01-01T10:00:00+00:00",
  sources: [
    { name: "A", title: "Headline A", url: "https://a.example/1" },
    { name: "B", title: "Headline B", url: "https://b.example/1" },
  ],
};

test("words match at the start of a word, in any alphabet", () => {
  assert.equal(wordMatcher(["wien"])("Neues aus Wiener Bezirken"), true);
  assert.equal(wordMatcher(["wien"])("Slowieniec"), false);
  assert.equal(wordMatcher(["выбор"])("Итоги выборов"), true);
});

test("empty word list matches nothing, special characters are safe", () => {
  assert.equal(wordMatcher([" "])("anything"), false);
  assert.equal(wordMatcher(["c++"])("New C++ standard"), true);
});

test("switching off the main outlet swaps headline and link together", () => {
  const result = withoutSources(story, new Set(["A"]))!;
  assert.deepEqual([result.title, result.url, result.image], ["Headline B", "https://b.example/1", null]);
});

test("switching off another outlet keeps the headline", () => {
  assert.equal(withoutSources(story, new Set(["B"]))!.title, "Headline A");
  assert.equal(withoutSources(story, new Set(["A", "B"])), null);
});

test("newest first", () => {
  const later = { ...story, id: "2", published: "2026-01-01T11:00:00+00:00" };
  assert.deepEqual(sortStories([story, later], "new").map((s) => s.id), ["2", "1"]);
});

test("front page: the lead has a picture and is not repeated below", () => {
  const plain = { ...story, id: "2", image: null };
  const tech = { ...story, id: "3", image: null, topic: "tech" as const };
  const { lead, blocks } = frontPage([plain, story, tech], ["tech", "world", "sport"], 6);
  assert.equal(lead!.id, "1");
  assert.deepEqual(
    blocks.map((b) => [b.topic, b.total, b.items.map((s) => s.id)]),
    [["tech", 1, ["3"]], ["world", 2, ["2"]]],
  );
});

test("a switched-off subtopic hides its stories, stories without one stay", () => {
  const europe = { ...story, sub: "europe" as const };
  assert.equal(isWanted(europe, ["world"], []), true);
  assert.equal(isWanted(europe, ["world"], ["europe"]), false);
  assert.equal(isWanted(story, ["world"], ["europe"]), true);
  assert.equal(isWanted(europe, ["tech"], []), false);
});

test("topics added after the settings were saved start switched on", () => {
  const all = ["world", "sport", "health"];
  assert.deepEqual(restoreTopics(all, ["world"], ["world", "sport"]), ["world", "health"]);
  assert.deepEqual(restoreTopics(all, ["world"], all), ["world"]);
});

test("a topic gets its own languages and returns to the general choice", () => {
  const all = ["de", "en", "ru"] as const;
  const added = toggleTopicLang(all, ["ru"], {}, "tech", "en");
  assert.deepEqual(added, { tech: ["en", "ru"] });
  assert.deepEqual(toggleTopicLang(all, ["ru"], added, "tech", "en"), {});
});

test("the last language of a topic cannot be switched off", () => {
  const all = ["de", "en", "ru"] as const;
  assert.deepEqual(toggleTopicLang(all, ["ru"], {}, "tech", "ru"), {});
  assert.deepEqual(toggleTopicLang(all, ["ru"], { tech: ["en"] }, "tech", "en"), { tech: ["en"] });
});

test("mixed languages take turns and keep their own order", () => {
  const of = (id: string, lang: "ru" | "en") => ({ ...story, id, lang });
  const mixed = [of("r1", "ru"), of("r2", "ru"), of("r3", "ru"), of("e1", "en"), of("e2", "en")];
  assert.deepEqual(balanceLanguages(mixed).map((s) => s.id), ["r1", "e1", "r2", "e2", "r3"]);
});

test("versions of an event become one card in the preferred language", () => {
  const en = { ...story, id: "en", event: "e", image: "https://a.example/en.jpg" };
  const ru = {
    ...story,
    id: "ru",
    event: "e",
    lang: "ru" as const,
    image: null,
    published: "2026-01-01T12:00:00+00:00",
    sources: [{ name: "C", title: "Заголовок", url: "https://c.example/1" }],
  };
  const other = { ...story, id: "x" };
  const [card, next] = groupEvents([en, other, ru], ["ru", "en", "de"]);
  assert.deepEqual([card.id, next.id], ["ru", "x"]);
  assert.deepEqual(card.sources.map((s) => `${s.lang} ${s.name}`), ["ru C", "en A", "en B"]);
  assert.equal(card.image, en.image);
  assert.equal(card.published, ru.published);
});

test("a single language of an event is an ordinary story", () => {
  const alone = { ...story, event: "e" };
  assert.deepEqual(groupEvents([alone], ["ru", "en", "de"]), [alone]);
});

test("the last item of a required list stays", () => {
  assert.deepEqual(toggleRequired(["de"], "de"), ["de"]);
  assert.deepEqual(toggleRequired(["de"], "ru"), ["de", "ru"]);
  assert.deepEqual(toggleRequired(["de", "ru"], "de"), ["ru"]);
});

test("a chosen Austria topic gets German", () => {
  assert.deepEqual(coverAustria(["austria"], ["ru"], {}), { austria: ["de"] });
  assert.deepEqual(coverAustria(["austria"], ["de", "ru"], {}), {});
  assert.deepEqual(coverAustria(["tech"], ["ru"], {}), {});
});
