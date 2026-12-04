"use client";

import { useState } from "react";
import Select from "@/components/Select";
import { LANGS, subtopicsOf, TOPICS, useJson, type Latest, type Sub } from "@/lib/data";
import { langsFor, toggleTopicLang } from "@/lib/filter";
import { SUB_NAMES, TEXT, TOPIC_NAMES } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";

const LANGUAGE_LABELS = { de: "Deutsch", en: "English", ru: "Русский" };
const THEME_KEY = "daybrief.theme";

/** Add or remove an item. The last item of a required list cannot be removed. */
function toggle<T>(list: T[], item: T): T[] {
  if (!list.includes(item)) return [...list, item];
  return list.length > 1 ? list.filter((x) => x !== item) : list;
}

function Words({ label, value, onChange }: { label: string; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join("\n"));
  return (
    <label className="words">
      {label}
      <textarea
        rows={4}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          onChange(event.target.value.split("\n").map((w) => w.trim()).filter(Boolean));
        }}
      />
    </label>
  );
}

function storedTheme(): string {
  try {
    return localStorage.getItem(THEME_KEY) || "dark";
  } catch {
    return "dark";
  }
}

export default function Settings() {
  const { prefs, update } = usePrefs();
  const { data } = useJson<Latest>("/data/latest.json");
  const [theme, setTheme] = useState(storedTheme);
  const t = TEXT[prefs.ui];

  const chooseTheme = (value: string) => {
    setTheme(value);
    document.documentElement.dataset.theme = value;
    try {
      localStorage.setItem(THEME_KEY, value);
    } catch {}
  };

  const toggleSub = (sub: Sub) =>
    update({
      offSubs: prefs.offSubs.includes(sub)
        ? prefs.offSubs.filter((x) => x !== sub)
        : [...prefs.offSubs, sub],
    });

  // Languages in use anywhere: the general ones and those of single topics.
  const usedLangs = LANGS.filter(
    (lang) =>
      prefs.newsLangs.includes(lang) ||
      prefs.topics.some((topic) => prefs.topicLangs[topic]?.includes(lang)),
  );

  const setSource = (name: string, on: boolean) =>
    update({
      offSources: on
        ? prefs.offSources.filter((x) => x !== name)
        : [...prefs.offSources, name],
    });

  return (
    <div className="page">
      <h1>{t.settings}</h1>
      <p className="muted">{t.localNote}</p>

      <fieldset>
        <legend>{t.newsLanguages}</legend>
        {LANGS.map((lang) => (
          <label key={lang}>
            <input
              type="checkbox"
              checked={prefs.newsLangs.includes(lang)}
              onChange={() => update({ newsLangs: toggle(prefs.newsLangs, lang) })}
            />
            {LANGUAGE_LABELS[lang]}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>{t.topicsLabel}</legend>
        <p className="muted note">{t.topicLangsNote}</p>
        <p className="muted note">{t.subtopicsNote}</p>
        {TOPICS.map((topic) => {
          const on = prefs.topics.includes(topic);
          return (
            <div key={topic} className="topic-row">
              <div className="topic-head">
                <label>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => {
                      const next = toggle(prefs.topics, topic);
                      update({ topics: TOPICS.filter((x) => next.includes(x)) });
                    }}
                  />
                  {TOPIC_NAMES[prefs.ui][topic]}
                </label>
                {on && (
                  <div className="chips languages" role="group" aria-label={`${TOPIC_NAMES[prefs.ui][topic]}: ${t.languagesLabel}`}>
                    {LANGS.map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        aria-pressed={langsFor(topic, prefs.newsLangs, prefs.topicLangs).includes(lang)}
                        onClick={() =>
                          update({
                            topicLangs: toggleTopicLang(LANGS, prefs.newsLangs, prefs.topicLangs, topic, lang),
                          })
                        }
                      >
                        {lang.toUpperCase()}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {on && subtopicsOf(topic).length > 0 && (
                <div className="chips subs" role="group" aria-label={`${TOPIC_NAMES[prefs.ui][topic]}: ${t.subtopicsLabel}`}>
                  {subtopicsOf(topic).map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      aria-pressed={!prefs.offSubs.includes(sub)}
                      onClick={() => toggleSub(sub)}
                    >
                      {SUB_NAMES[prefs.ui][sub]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </fieldset>

      <fieldset>
        <legend>{t.sourcesLabel}</legend>
        {usedLangs.map((lang) => {
          const names = [...new Set(data?.feeds.filter((f) => f.lang === lang).map((f) => f.name))];
          return (
            <div key={lang}>
              <h2>{LANGUAGE_LABELS[lang]}</h2>
              {names.sort().map((name) => (
                <label key={name}>
                  <input
                    type="checkbox"
                    checked={!prefs.offSources.includes(name)}
                    onChange={(event) => setSource(name, event.target.checked)}
                  />
                  {name}
                </label>
              ))}
            </div>
          );
        })}
      </fieldset>

      <Words label={t.followedLabel} value={prefs.followed} onChange={(followed) => update({ followed })} />
      <Words label={t.mutedLabel} value={prefs.muted} onChange={(muted) => update({ muted })} />
      <p className="muted">{t.onePerLine}</p>

      <fieldset>
        <legend>{t.appearance}</legend>
        <div className="field">
          {t.theme}
          <Select
            label={t.theme}
            value={theme}
            options={[
              { value: "dark", label: t.themeDark },
              { value: "light", label: t.themeLight },
              { value: "system", label: t.themeSystem },
            ]}
            onChange={chooseTheme}
          />
        </div>
        <label>
          <input
            type="checkbox"
            checked={prefs.images}
            onChange={(event) => update({ images: event.target.checked })}
          />
          {t.showImages}
        </label>
      </fieldset>
    </div>
  );
}
