"use client";

import { useState } from "react";
import Select from "@/components/Select";
import Survey from "@/components/Survey";
import { LANGS, LANGUAGE_LABELS, subtopicsOf, TOPICS, useJson, type Latest, type Sub } from "@/lib/data";
import { langsFor, toggleRequired, toggleTopicLang } from "@/lib/filter";
import { SUB_NAMES, TEXT, TOPIC_NAMES } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";

const THEME_KEY = "daybrief.theme";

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
  const { prefs, update, reset } = usePrefs();
  const { data } = useJson<Latest>("/data/latest.json");
  const [theme, setTheme] = useState(storedTheme);
  const [asking, setAsking] = useState(false);
  // Resetting takes a second press. The count also empties the keyword boxes afterwards.
  const [sure, setSure] = useState(false);
  const [resets, setResets] = useState(0);
  const t = TEXT[prefs.ui];

  const chooseTheme = (value: string) => {
    setTheme(value);
    document.documentElement.dataset.theme = value;
    try {
      localStorage.setItem(THEME_KEY, value);
    } catch {}
  };

  const resetAll = () => {
    if (!sure) return setSure(true);
    setSure(false);
    setResets(resets + 1);
    chooseTheme("dark");
    // Without the "onboarded" mark the questions of the first visit come up again.
    reset();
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

      <div className="setup">
        <button type="button" onClick={() => setAsking(true)}>
          {t.setupAgain}
        </button>
        <button type="button" onClick={resetAll} onBlur={() => setSure(false)}>
          {sure ? t.resetConfirm : t.resetSettings}
        </button>
        <small className="muted">{t.resetNote}</small>
      </div>
      {asking && <Survey onClose={() => setAsking(false)} />}

      <fieldset className="ticks">
        <legend>{t.newsLanguages}</legend>
        {LANGS.map((lang) => (
          <label key={lang}>
            <input
              type="checkbox"
              checked={prefs.newsLangs.includes(lang)}
              onChange={() => update({ newsLangs: toggleRequired(prefs.newsLangs, lang) })}
            />
            {LANGUAGE_LABELS[lang]}
          </label>
        ))}
      </fieldset>

      <fieldset className="ticks">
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
                      const next = toggleRequired(prefs.topics, topic);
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

      <fieldset className="ticks sources">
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

      <Words key={`followed-${resets}`} label={t.followedLabel} value={prefs.followed} onChange={(followed) => update({ followed })} />
      <Words key={`muted-${resets}`} label={t.mutedLabel} value={prefs.muted} onChange={(muted) => update({ muted })} />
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
