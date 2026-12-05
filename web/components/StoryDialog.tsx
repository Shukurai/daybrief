"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { timeAgo } from "@/components/StoryCard";
import { useJson, type Brief, type Lang, type Longer, type Story } from "@/lib/data";
import { SUB_NAMES, TEXT, TOPIC_NAMES } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";

type Props = {
  story: Story;
  saved: boolean;
  onSave: () => void;
  onClose: () => void;
  translated: (url: string, lang: Lang) => readonly [string, string, ...string[]] | undefined;
  target: Lang;
};

/** A story opened over the list: the AI summary, or else the feed text, and the way to the original. */
export default function StoryDialog(props: Props) {
  const { story } = props;
  const { prefs } = usePrefs();
  const t = TEXT[prefs.ui];
  const dialog = useRef<HTMLDialogElement>(null);
  const [original, setOriginal] = useState(false);
  // Longer feed texts by story address. A story saved on an earlier day may have none.
  const { data: longer } = useJson<Record<string, Longer>>("/data/more.json");

  const { data: briefs, failed: noBriefs } = useJson<Record<string, Brief>>("/data/briefs.json");

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const [first, ...rest] = story.sources;
  const found = props.translated(story.url, story.lang);
  const translation = original ? undefined : found;
  const entry = longer?.[story.url];
  const full = typeof entry === "object" ? entry : undefined;
  const text = typeof entry === "string" ? entry : entry?.text;
  const language = translation ? props.target : story.lang;
  // The summary exists in all three languages: the reading language, else the interface's.
  const briefLang = prefs.translate ? props.target : prefs.ui;
  const brief = story.brief ? briefs?.[story.url] : undefined;
  // A summary replaces what the feeds say. Wait for it instead of showing the feed text first;
  // if it cannot be had, the feed text is better than an empty box.
  const aiOnly = Boolean(brief) || (story.brief === true && !briefs && !noBriefs);
  // Only headline and teaser are translated, so a longer text stays in its own language.
  const teaser = translation ? translation[1] : text ? "" : story.summary;
  const close = () => dialog.current?.close();
  const external = { target: "_blank", rel: "noopener noreferrer" };

  return (
    <dialog
      ref={dialog}
      className="reader"
      aria-labelledby="reader-title"
      // Not on the cleanup's close(), which must not reset the page's state.
      onClose={() => !dialog.current?.open && props.onClose()}
      // A click on the dimmed page around the box lands on the dialog itself.
      onClick={(event) => event.target === dialog.current && close()}
    >
      <article>
        <button className="close" onClick={close} aria-label={t.close} title={t.close}>
          ×
        </button>
        {prefs.images && story.image && (
          <img
            src={story.image}
            alt=""
            referrerPolicy="no-referrer"
            onError={(event) => (event.currentTarget.hidden = true)}
          />
        )}
        <div className="meta">
          <span className="tag lang" data-lang={story.lang}>
            {story.lang.toUpperCase()}
            {translation && ` → ${props.target.toUpperCase()}`}
          </span>
          <span className="tag">{first.name}</span>
          <span className="tag">
            {story.sub ? SUB_NAMES[prefs.ui][story.sub] : TOPIC_NAMES[prefs.ui][story.topic]}
          </span>
          <time dateTime={story.published}>{timeAgo(story.published, prefs.ui)}</time>
        </div>
        <h2 id="reader-title" lang={language}>
          {translation?.[0] ?? story.title}
        </h2>
        {brief && (
          <section className="brief">
            <h3>{t.briefTitle}</h3>
            <p lang={briefLang}>{brief[briefLang]}</p>
            <small>
              {t.briefNote}{" "}
              {brief.from.map((item, index) => (
                <span key={item.url}>
                  {index > 0 && ", "}
                  <a href={item.url} {...external}>
                    {item.name}
                  </a>
                </span>
              ))}
            </small>
          </section>
        )}
        {!aiOnly && teaser && <p lang={language}>{teaser}</p>}
        {!aiOnly && text && (
          <div className="longer" lang={story.lang}>
            {translation && (
              <small lang={prefs.ui}>
                {t.fromFeed} ({story.lang.toUpperCase()}, {t.untranslated})
              </small>
            )}
            {/* The licences ask for author, link and licence at the top. */}
            {full && (
              <small className="credit" lang={prefs.ui}>
                {full.by} ·{" "}
                <a href={story.url} {...external}>
                  {first.name}
                </a>{" "}
                ·{" "}
                <a href={full.licenseUrl} {...external}>
                  {full.license}
                </a>{" "}
                · {t.textOnly}
              </small>
            )}
            {text.split("\n").map((line, index) => (
              <p key={index}>{line}</p>
            ))}
          </div>
        )}
        {!aiOnly && longer && !full && <p className="note">{text ? t.fullAtSource : t.onlyTeaser}</p>}
        <div className="actions">
          <a className="go" href={story.url} {...external}>
            {t.readAt} {first.name} ↗
          </a>
          <button onClick={props.onSave} aria-pressed={props.saved}>
            <Icon name="save" />
            {props.saved ? t.unsave : t.save}
          </button>
          {found && (
            <button onClick={() => setOriginal(!original)}>
              <Icon name="globe" />
              {original ? t.showTranslation : t.original}
            </button>
          )}
        </div>
        {/* The summary already links every item it was made from. */}
        {!aiOnly && rest.length > 0 && (
          <>
            <h3>{t.otherOutlets}</h3>
            <ul>
              {rest.map((source) => {
                const lang = source.lang ?? story.lang;
                const version = original ? undefined : props.translated(source.url, lang);
                return (
                  <li key={source.url}>
                    <a href={source.url} lang={version ? props.target : lang} {...external}>
                      {version?.[0] ?? source.title}
                    </a>
                    <small>
                      {lang.toUpperCase()}
                      {version && ` → ${props.target.toUpperCase()}`} · {source.name}
                    </small>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </article>
    </dialog>
  );
}
