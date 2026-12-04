"use client";

import { useEffect, useState } from "react";
import type { Lang } from "./data";

/** Story address to [headline, teaser, fingerprint], written by collector/translate.py. */
export type Translations = Record<string, [string, string, string]>;

/** The translations into `target`, loaded only while translating is on. */
export function useTranslations(target: Lang | null) {
  const [loaded, setLoaded] = useState<{ lang: Lang; map: Translations | null } | null>(null);

  useEffect(() => {
    if (!target) return;
    let wanted = true;
    fetch(`/data/tr/${target}.json`, { cache: "no-cache" })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json();
      })
      .then((map) => wanted && setLoaded({ lang: target, map }))
      .catch(() => wanted && setLoaded({ lang: target, map: null }));
    return () => {
      wanted = false;
    };
  }, [target]);

  const current = loaded && loaded.lang === target ? loaded : null;
  return { map: current?.map ?? null, failed: current !== null && current.map === null };
}
