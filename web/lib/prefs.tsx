"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { LANGS, SUBTOPICS, TOPICS, type Lang, type Sub, type Topic } from "./data";
import { restoreTopics, type TopicLangs } from "./filter";
import { load, save } from "./storage";

export type Prefs = {
  ui: Lang;
  newsLangs: Lang[];
  topics: Topic[];
  /** Topics that existed when the settings were last saved. */
  knownTopics: Topic[];
  offSubs: Sub[];
  topicLangs: TopicLangs;
  followed: string[];
  muted: string[];
  offSources: string[];
  images: boolean;
  sort: "top" | "new";
  unreadOnly: boolean;
  hintClosed: boolean;
  /** Show headlines and teasers of other languages translated into `translateTo`. */
  translate: boolean;
  translateTo: Lang;
  /** The questions of the first visit were answered or skipped. */
  onboarded: boolean;
};

const KEY = "daybrief.prefs";
// Settings saved before `knownTopics` existed knew exactly these.
const FIRST_TOPICS: Topic[] = ["world", "austria", "business", "tech", "science", "culture", "sport", "games"];

type Context = { prefs: Prefs; update: (change: Partial<Prefs>) => void; reset: () => void };

const PrefsContext = createContext<Context | null>(null);

function defaults(): Prefs {
  const browser = navigator.language.slice(0, 2) as Lang;
  const ui = LANGS.includes(browser) ? browser : "en";
  return {
    ui,
    newsLangs: [ui],
    topics: [...TOPICS],
    knownTopics: [...TOPICS],
    offSubs: [],
    topicLangs: {},
    followed: [],
    muted: [],
    offSources: [],
    images: true,
    sort: "top",
    unreadOnly: false,
    hintClosed: false,
    translate: false,
    translateTo: ui,
    onboarded: false,
  };
}

function initial(): Prefs {
  const base = defaults();
  const { ui } = base;
  const saved = load<Partial<Prefs>>(KEY, {});
  const merged: Prefs = { ...base, ...saved };
  const list = <T,>(value: unknown): T[] => (Array.isArray(value) ? value : []);
  const topicLangs: TopicLangs = {};
  for (const topic of TOPICS) {
    const chosen = LANGS.filter((lang) => list<Lang>(merged.topicLangs?.[topic]).includes(lang));
    if (chosen.length) topicLangs[topic] = chosen;
  }
  return {
    ...merged,
    topicLangs,
    ui: LANGS.includes(merged.ui) ? merged.ui : ui,
    translate: merged.translate === true,
    onboarded: merged.onboarded === true,
    // Older saved settings have no target yet: it starts as the interface language.
    translateTo: LANGS.includes(saved.translateTo!) ? saved.translateTo! : LANGS.includes(merged.ui) ? merged.ui : ui,
    newsLangs: LANGS.filter((lang) => list<Lang>(merged.newsLangs).includes(lang)),
    topics: restoreTopics<Topic>(TOPICS, list(merged.topics), saved.knownTopics ?? FIRST_TOPICS),
    knownTopics: [...TOPICS],
    offSubs: Object.values(SUBTOPICS).flat().filter((sub) => list<Sub>(merged.offSubs).includes(sub)),
    followed: list(merged.followed),
    muted: list(merged.muted),
    offSources: list(merged.offSources),
  };
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs | null>(null);

  // Preferences live in the browser, so they are read after the first render.
  useEffect(() => setPrefs(initial()), []);

  useEffect(() => {
    if (!prefs) return;
    document.documentElement.lang = prefs.ui;
    save(KEY, prefs);
  }, [prefs]);

  if (!prefs) return null;

  const update = (change: Partial<Prefs>) => setPrefs((old) => ({ ...old!, ...change }));

  // Settings only: saved stories and read marks are kept elsewhere.
  const reset = () => setPrefs(defaults());

  return <PrefsContext.Provider value={{ prefs, update, reset }}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): Context {
  const context = useContext(PrefsContext);
  if (!context) throw new Error("usePrefs needs PrefsProvider");
  return context;
}
