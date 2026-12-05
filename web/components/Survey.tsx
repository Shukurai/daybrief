"use client";

import { useEffect, useRef, useState } from "react";
import { LANGS, LANGUAGE_LABELS, subtopicsOf, TOPICS, type Lang, type Sub, type Topic } from "@/lib/data";
import { coverAustria, langsFor, toggleRequired } from "@/lib/filter";
import { SUB_NAMES, TEXT, TOPIC_NAMES } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";

/** Asks once what the reader is interested in. */
export function FirstVisit() {
  const { prefs } = usePrefs();
  return prefs.onboarded ? null : <Survey first />;
}

type Props = {
  /** The first visit starts with no topic ticked; asking again starts with the current choice. */
  first?: boolean;
  onClose?: () => void;
};

export default function Survey({ first = false, onClose }: Props) {
  const { prefs, update } = usePrefs();
  const dialog = useRef<HTMLDialogElement>(null);
  // Nothing changes behind the dialog until "Done".
  const [ui, setUi] = useState<Lang>(prefs.ui);
  const [newsLangs, setNewsLangs] = useState<Lang[]>(prefs.newsLangs);
  const [topics, setTopics] = useState<Topic[]>(first ? [] : prefs.topics);
  const [offSubs, setOffSubs] = useState<Sub[]>(prefs.offSubs);
  const t = TEXT[ui];

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const finish = (change: Parameters<typeof update>[0]) => {
    update({ ...change, onboarded: true });
    onClose?.();
  };

  const chooseUi = (lang: Lang) => {
    // Someone who has not picked news languages yet reads in the language they just chose.
    if (first && newsLangs.length === 1 && newsLangs[0] === ui) setNewsLangs([lang]);
    setUi(lang);
  };

  const done = () =>
    finish({
      ui,
      newsLangs: LANGS.filter((lang) => newsLangs.includes(lang)),
      topics: topics.length ? TOPICS.filter((topic) => topics.includes(topic)) : [...TOPICS],
      offSubs,
      // Only for a ticked topic, not when "nothing ticked" switches all of them on.
      topicLangs: coverAustria(topics, newsLangs, prefs.topicLangs),
      ...(first && { translateTo: ui }),
    });

  const needsGerman = topics.includes("austria") && !langsFor("austria", newsLangs, prefs.topicLangs).includes("de");

  return (
    <dialog
      ref={dialog}
      className="survey"
      lang={ui}
      aria-labelledby="survey-title"
      // Escape. Not on the cleanup's close(), which happens after an answer.
      onClose={() => !dialog.current?.open && finish({})}
    >
      <div className="body">
        <h2 id="survey-title">{t.surveyTitle}</h2>
        <p className="muted">{t.surveyNote}</p>

        <fieldset>
          <legend>{t.uiLanguage}</legend>
          <div className="chips single">
            {LANGS.map((lang) => (
              <button key={lang} type="button" aria-pressed={ui === lang} onClick={() => chooseUi(lang)}>
                {LANGUAGE_LABELS[lang]}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="ticks">
          <legend>{t.newsLanguages}</legend>
          {LANGS.map((lang) => (
            <label key={lang}>
              <input
                type="checkbox"
                checked={newsLangs.includes(lang)}
                onChange={() => setNewsLangs(toggleRequired(newsLangs, lang))}
              />
              {LANGUAGE_LABELS[lang]}
            </label>
          ))}
        </fieldset>

        <fieldset className="ticks">
          <legend>{t.topicsLabel}</legend>
          <p className="muted note">{t.surveyAll}</p>
          <div className="topics">
            {TOPICS.map((topic) => (
              <label key={topic}>
                <input
                  type="checkbox"
                  checked={topics.includes(topic)}
                  onChange={() =>
                    setTopics(topics.includes(topic) ? topics.filter((x) => x !== topic) : [...topics, topic])
                  }
                />
                {TOPIC_NAMES[ui][topic]}
              </label>
            ))}
          </div>
          {needsGerman && <p className="muted note">{t.surveyAustria}</p>}
        </fieldset>

        {topics.some((topic) => subtopicsOf(topic).length > 0) && (
          <fieldset>
            <legend>{t.subtopicsLabel}</legend>
            <p className="muted note">{t.subtopicsNote}</p>
            {TOPICS.filter((topic) => topics.includes(topic) && subtopicsOf(topic).length > 0).map((topic) => (
              <div key={topic} className="sub-row">
                <span>{TOPIC_NAMES[ui][topic]}</span>
                <div className="chips" role="group" aria-label={TOPIC_NAMES[ui][topic]}>
                  {subtopicsOf(topic).map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      aria-pressed={!offSubs.includes(sub)}
                      onClick={() =>
                        setOffSubs(offSubs.includes(sub) ? offSubs.filter((x) => x !== sub) : [...offSubs, sub])
                      }
                    >
                      {SUB_NAMES[ui][sub]}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </fieldset>
        )}
      </div>

      <div className="survey-actions">
        <button type="button" className="primary" onClick={done}>
          {t.done}
        </button>
        <button type="button" onClick={() => finish({})}>
          {first ? t.skip : t.close}
        </button>
      </div>
    </dialog>
  );
}
