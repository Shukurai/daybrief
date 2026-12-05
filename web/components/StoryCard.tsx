"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { inPage } from "@/lib/click";
import type { Lang, Story } from "@/lib/data";
import { SUB_NAMES, TEXT, TOPIC_NAMES } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";

export function timeAgo(iso: string, locale: string): string {
  const minutes = Math.round((Date.parse(iso) - Date.now()) / 60000);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  if (Math.abs(minutes) < 60) return format.format(minutes, "minute");
  if (Math.abs(minutes) < 48 * 60) return format.format(Math.round(minutes / 60), "hour");
  return format.format(Math.round(minutes / 1440), "day");
}

type Props = {
  story: Story;
  read: boolean;
  saved: boolean;
  fresh: boolean;
  selected: boolean;
  showTopic: boolean;
  /** Set when the list mixes languages. */
  showLang: boolean;
  lead?: boolean;
  onRead: (value: boolean) => void;
  onSave: () => void;
  onOpen: () => void;
  /** Headline and teaser in the reader's language, if translating is on and there is one. */
  translated: (url: string, lang: Lang) => readonly [string, string, ...string[]] | undefined;
  target: Lang;
};

export default function StoryCard(props: Props) {
  const { story, read, saved, fresh, selected } = props;
  const { prefs } = usePrefs();
  const [broken, setBroken] = useState(false);
  // Machine translation can be wrong, so each card can switch back to the original.
  const [original, setOriginal] = useState(false);
  const t = TEXT[prefs.ui];
  const [first, ...rest] = story.sources;
  // Other languages get a line with their headline; further outlets are listed by name.
  const versions = rest.filter(
    (source, index) =>
      source.lang && source.lang !== story.lang && rest.findIndex((s) => s.lang === source.lang) === index,
  );
  const others = rest.filter((source) => !versions.includes(source));
  const opened = () => props.onRead(true);
  const external = { target: "_blank", rel: "noopener noreferrer", onClick: opened, onAuxClick: opened };
  // The picture and the headline open the story here.
  const here = { ...external, onClick: inPage(props.onOpen) };

  const found = props.translated(story.url, story.lang);
  const translation = original ? undefined : found;
  const title = translation?.[0] ?? story.title;
  const summary = translation ? translation[1] : story.summary;
  const language = translation ? props.target : story.lang;
  const translatable = found || versions.some((v) => props.translated(v.url, v.lang!));

  const classes = ["card", props.lead && "lead", read && "read", selected && "selected"];

  return (
    <article className={classes.filter(Boolean).join(" ")}>
      {prefs.images &&
        (story.image && !broken ? (
          // Images stay on the publisher's server; no referrer is sent.
          <a className="media" href={story.url} tabIndex={-1} aria-hidden="true" {...here}>
            <img
              src={story.image}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setBroken(true)}
            />
          </a>
        ) : (
          <div className="media placeholder" aria-hidden="true">
            {TOPIC_NAMES[prefs.ui][story.topic]}
          </div>
        ))}
      <div className="card-body">
        <div className="meta">
          {props.lead && <b className="tag top">{t.topStory}</b>}
          {fresh && !read && <b className="tag new">{t.isNew}</b>}
          {(props.showLang || versions.length > 0 || translation) && (
            <span className="tag lang" data-lang={story.lang}>
              {story.lang.toUpperCase()}
              {translation && ` → ${props.target.toUpperCase()}`}
            </span>
          )}
          <span className="tag">{first.name}</span>
          {/* With a summary the popup shows that instead of the article. */}
          {story.full && !story.brief && <span className="tag full">{t.fullTag}</span>}
          {story.brief && <span className="tag full">{t.briefTitle}</span>}
          {/* The subtopic says more than the topic, so it wins. */}
          {story.sub ? (
            <span className="tag">{SUB_NAMES[prefs.ui][story.sub]}</span>
          ) : (
            props.showTopic && <span className="tag">{TOPIC_NAMES[prefs.ui][story.topic]}</span>
          )}
          <time dateTime={story.published}>{timeAgo(story.published, prefs.ui)}</time>
        </div>
        <h3 lang={language}>
          <a href={story.url} aria-haspopup="dialog" {...here}>
            {title}
          </a>
        </h3>
        {summary && <p lang={language}>{summary}</p>}
        {versions.length > 0 && (
          <ul className="versions">
            {versions.map((source) => {
              const version = original ? undefined : props.translated(source.url, source.lang!);
              return (
                <li key={source.url} data-lang={source.lang}>
                  <a href={source.url} lang={version ? props.target : source.lang} {...external}>
                    {version?.[0] ?? source.title}
                  </a>
                  <small>
                    {source.lang!.toUpperCase()}
                    {version && ` → ${props.target.toUpperCase()}`} · {source.name}
                  </small>
                </li>
              );
            })}
          </ul>
        )}
        {others.length > 0 && (
          <div className="meta also">
            {others.map((source) => (
              <a key={source.url} href={source.url} title={source.title} {...external}>
                + {source.name}
              </a>
            ))}
          </div>
        )}
        <div className="actions">
          <button onClick={props.onSave} aria-pressed={saved}>
            <Icon name="save" />
            {saved ? t.unsave : t.save}
          </button>
          <button onClick={() => props.onRead(!read)}>
            <Icon name="check" />
            {read ? t.markUnread : t.markRead}
          </button>
          {translatable && (
            <button onClick={() => setOriginal(!original)}>
              <Icon name="globe" />
              {original ? t.showTranslation : t.original}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
