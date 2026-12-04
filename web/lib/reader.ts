"use client";

import { useState } from "react";
import type { Story } from "./data";
import { hasUrl } from "./filter";
import { load, save } from "./storage";

const READ = "daybrief.read";
const SAVED = "daybrief.saved";
const VISIT = "daybrief.visit";
const READ_LIMIT = 3000;
const SAME_VISIT_MS = 30 * 60 * 1000;

/** Time of the previous visit. Reloads within half an hour count as the same visit. */
function previousVisit(): number {
  const visit = load(VISIT, { previous: 0, last: 0 });
  const now = Date.now();
  const previous = now - visit.last > SAME_VISIT_MS ? visit.last : visit.previous;
  save(VISIT, { previous, last: now });
  return previous;
}

/** Read marks and saved stories. Stories are identified by their article URLs. */
export function useReader() {
  const [read, setReadUrls] = useState(() => new Set<string>(load<string[]>(READ, [])));
  const [saved, setSaved] = useState(() => load<Story[]>(SAVED, []));
  const [since] = useState(previousVisit);

  const setRead = (stories: Story[], value: boolean) =>
    setReadUrls((old) => {
      const next = new Set(old);
      for (const story of stories) {
        for (const source of story.sources) {
          if (value) next.add(source.url);
          else next.delete(source.url);
        }
      }
      save(READ, [...next].slice(-READ_LIMIT));
      return next;
    });

  const savedUrls = new Set(saved.flatMap((story) => story.sources.map((s) => s.url)));

  const toggleSaved = (story: Story) =>
    setSaved((old) => {
      const urls = new Set(story.sources.map((s) => s.url));
      const rest = old.filter((item) => !hasUrl(item, urls));
      // The whole story is kept, because the daily data is replaced every morning.
      const next = rest.length < old.length ? rest : [story, ...old];
      save(SAVED, next);
      return next;
    });

  return {
    read,
    setRead,
    isRead: (story: Story) => hasUrl(story, read),
    saved,
    toggleSaved,
    isSaved: (story: Story) => hasUrl(story, savedUrls),
    isNew: (story: Story) => since > 0 && Date.parse(story.published) > since,
  };
}
