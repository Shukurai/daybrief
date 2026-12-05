"use client";

import { useEffect, useState } from "react";

export const LANGS = ["de", "en", "ru"] as const;
export type Lang = (typeof LANGS)[number];
export const LANGUAGE_LABELS: Record<Lang, string> = { de: "Deutsch", en: "English", ru: "Русский" };

export const TOPICS = [
  "world",
  "austria",
  "business",
  "tech",
  "science",
  "health",
  "culture",
  "sport",
  "games",
  "lifestyle",
] as const;
export type Topic = (typeof TOPICS)[number];

/** Must match the subtopics the collector can assign (sources.json and subtopics.py). */
export const SUBTOPICS = {
  world: ["europe", "americas", "asia", "mideast", "africa"],
  austria: ["politics", "vienna", "regions"],
  business: ["companies", "money", "realestate"],
  tech: ["ai", "security", "gadgets", "dev"],
  science: ["space", "climate"],
  health: [],
  culture: ["film", "music", "books", "media", "art", "stage"],
  sport: ["football", "hockey", "tennis", "basketball", "motorsport", "cycling", "winter", "combat"],
  games: ["pc", "playstation", "xbox", "nintendo"],
  lifestyle: ["travel", "food", "fashion", "cars"],
} as const satisfies Record<Topic, readonly string[]>;
export type Sub = (typeof SUBTOPICS)[Topic][number];

export function subtopicsOf(topic: Topic): readonly Sub[] {
  return SUBTOPICS[topic];
}

/** A string is a longer excerpt from the feed; an object a whole article under an open licence. */
export type Longer = string | { text: string; by: string; license: string; licenseUrl: string };

/** An AI summary of an event in each language, and the feed items it was made from. */
export type Brief = Record<Lang, string> & { from: { name: string; url: string }[] };

export type Story = {
  id: string;
  title: string;
  summary: string;
  url: string;
  image: string | null;
  lang: Lang;
  topic: Topic;
  /** Null if the story fits no subtopic; missing in stories saved by an older version. */
  sub?: Sub | null;
  published: string;
  /** The whole article can be read here (openly licensed outlet). */
  full?: boolean;
  /** There is an AI summary of the event (briefs.json). */
  brief?: boolean;
  /** Shared by stories about the same event in different languages. */
  event?: string;
  /** `lang` is set where a card combines several languages. */
  sources: { name: string; title: string; url: string; lang?: Lang }[];
};

export type RunStats = {
  date: string;
  feeds: number;
  failed: number;
  articles: number;
  stories: number;
  merged: number;
  /** Events found in more than one language; missing in older runs. */
  events?: number;
  seconds: number;
};

export type FeedReport = {
  name: string;
  lang: Lang;
  topic: Topic;
  sub: Sub | null;
  ok: boolean;
  count: number;
  ms: number;
  error?: string;
};

export type Latest = {
  stats: RunStats;
  feeds: FeedReport[];
  digest: Partial<Record<Lang, Partial<Record<Topic, string>>>>;
  stories: Story[];
};

export function useJson<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch(path, { cache: "no-cache" })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json();
      })
      .then(setData)
      .catch(() => setFailed(true));
  }, [path]);

  return { data, failed };
}
