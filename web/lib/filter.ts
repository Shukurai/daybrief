/** Pure filtering rules, kept free of React so they can be tested with `npm test`. */

import type { Lang, Story, Sub, Topic } from "./data";

/** Languages chosen for single topics. A topic without an entry follows the general choice. */
export type TopicLangs = Partial<Record<Topic, Lang[]>>;

export function langsFor(topic: Topic, general: Lang[], own: TopicLangs): Lang[] {
  return own[topic] ?? general;
}

/**
 * Switch one language of one topic on or off. The last language stays on. A choice equal
 * to the general one is dropped, so the topic follows later changes of the general choice.
 */
export function toggleTopicLang(
  all: readonly Lang[],
  general: Lang[],
  own: TopicLangs,
  topic: Topic,
  lang: Lang,
): TopicLangs {
  const current = langsFor(topic, general, own);
  if (current.length === 1 && current[0] === lang) return own;
  const next = all.filter((item) => (item === lang) !== current.includes(item));
  const result = { ...own, [topic]: next };
  if (next.join() === all.filter((item) => general.includes(item)).join()) delete result[topic];
  return result;
}

/** Add or remove an item of a list that must not become empty. */
export function toggleRequired<T>(list: T[], item: T): T[] {
  if (!list.includes(item)) return [...list, item];
  return list.length > 1 ? list.filter((x) => x !== item) : list;
}

/** Austrian news exists only in German: without this, choosing the topic could show nothing. */
export function coverAustria(topics: readonly Topic[], general: Lang[], own: TopicLangs): TopicLangs {
  if (!topics.includes("austria") || langsFor("austria", general, own).includes("de")) return own;
  return { ...own, austria: ["de"] };
}

/**
 * One card per event: the versions in other languages are folded into the one whose
 * language comes first in `preferred`. Pass only the stories the reader wants, so a
 * language that is switched off never shows up. The card takes the place of the first version.
 */
export function groupEvents(stories: Story[], preferred: readonly Lang[]): Story[] {
  const versions = new Map<string, Story[]>();
  for (const story of stories) {
    if (story.event) versions.set(story.event, [...(versions.get(story.event) ?? []), story]);
  }
  const done = new Set<string>();
  return stories.flatMap((story) => {
    const all = story.event ? versions.get(story.event)! : [story];
    if (all.length < 2) return [story];
    if (done.has(story.event!)) return [];
    done.add(story.event!);
    const [main, ...rest] = [...all].sort((a, b) => preferred.indexOf(a.lang) - preferred.indexOf(b.lang));
    return [
      {
        ...main,
        image: main.image ?? rest.find((v) => v.image)?.image ?? null,
        published: all.map((v) => v.published).sort().at(-1)!,
        sources: [main, ...rest].flatMap((v) => v.sources.map((source) => ({ ...source, lang: v.lang }))),
      },
    ];
  });
}

/**
 * Take turns between languages: the first story of each, then the second of each, and so on.
 * Otherwise the language with more outlets would fill the top of a mixed list.
 */
export function balanceLanguages(stories: Story[]): Story[] {
  const counts = new Map<Lang, number>();
  return stories
    .map((story) => {
      const place = counts.get(story.lang) ?? 0;
      counts.set(story.lang, place + 1);
      return { story, place };
    })
    .sort((a, b) => a.place - b.place)
    .map((item) => item.story);
}

/** A story is wanted if its topic is on and its subtopic is not switched off. */
export function isWanted(story: Story, topics: readonly Topic[], offSubs: readonly Sub[]): boolean {
  return topics.includes(story.topic) && !(story.sub && offSubs.includes(story.sub));
}

/**
 * The topics to switch on, given saved settings. A topic added after the settings were
 * saved (not in `known`) starts switched on, otherwise nobody would ever see it.
 */
export function restoreTopics<T>(all: readonly T[], saved: readonly T[], known: readonly T[]): T[] {
  return all.filter((topic) => saved.includes(topic) || !known.includes(topic));
}

/** True if the text contains one of the words, matched at the start of a word. */
export function wordMatcher(words: string[]): (text: string) => boolean {
  const escaped = words
    .map((word) => word.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .filter(Boolean);
  if (!escaped.length) return () => false;
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${escaped.join("|")})`, "iu");
  return (text) => pattern.test(text);
}

/**
 * Remove switched-off outlets from a story. Returns null if none is left.
 * If the main outlet is switched off, the next one provides headline and link,
 * so a headline is never shown under another outlet's name.
 */
export function withoutSources(story: Story, off: ReadonlySet<string>): Story | null {
  const sources = story.sources.filter((source) => !off.has(source.name));
  if (!sources.length) return null;
  if (sources.length === story.sources.length) return story;
  if (sources[0] === story.sources[0]) return { ...story, sources };
  return {
    ...story,
    sources,
    title: sources[0].title,
    url: sources[0].url,
    summary: "",
    image: null,
  };
}

export function hasUrl(story: Story, urls: ReadonlySet<string>): boolean {
  return story.sources.some((source) => urls.has(source.url));
}

/** Front page layout: one lead story, then a few stories for every topic that has any. */
export function frontPage(stories: Story[], topics: readonly Topic[], perTopic: number) {
  const lead = stories.find((story) => story.image) ?? stories[0];
  const blocks = topics
    .map((topic) => ({
      topic,
      items: balanceLanguages(stories.filter((s) => s !== lead && s.topic === topic)).slice(0, perTopic),
      total: stories.filter((s) => s.topic === topic).length,
    }))
    .filter((block) => block.items.length);
  return { lead, blocks };
}

export function sortStories(stories: Story[], order: "top" | "new"): Story[] {
  // "top" is the order delivered by the collector.
  return order === "top" ? stories : [...stories].sort((a, b) => b.published.localeCompare(a.published));
}
