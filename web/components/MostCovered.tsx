"use client";

import Icon from "@/components/Icon";
import { inPage } from "@/lib/click";
import type { Lang, Story } from "@/lib/data";
import { TEXT } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";

type Props = {
  /** Every story matching the personal settings. */
  stories: Story[];
  onRead: (story: Story) => void;
  onOpen: (story: Story) => void;
  translated: (url: string, lang: Lang) => readonly [string, string, ...string[]] | undefined;
  target: Lang;
};

const outletsOf = (story: Story) => new Set(story.sources.map((source) => source.name)).size;
const languagesIn = (story: Story) => [...new Set(story.sources.map((source) => source.lang ?? story.lang))];

/** The row at the very top: the events reported by the most outlets. */
export default function MostCovered(props: Props) {
  const { prefs } = usePrefs();
  const t = TEXT[prefs.ui];

  const top = props.stories
    .filter((story) => outletsOf(story) > 1)
    .sort((a, b) => outletsOf(b) - outletsOf(a) || b.published.localeCompare(a.published))
    .slice(0, 4);
  if (!top.length) return null;

  return (
    <section className="panel most">
      <h2>
        <Icon name="feeds" />
        {t.mostCovered}
      </h2>
      <ol className="queue">
        {top.map((story) => (
          <li key={story.id}>
            <a
              className={languagesIn(story).length > 1 ? "multi" : undefined}
              href={story.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-haspopup="dialog"
              onClick={inPage(() => props.onOpen(story))}
              onAuxClick={() => props.onRead(story)}
            >
              <b lang={props.translated(story.url, story.lang) ? props.target : story.lang}>
                {props.translated(story.url, story.lang)?.[0] ?? story.title}
              </b>
              <span className="meta">
                <span className="tag">
                  {t.outlets}: {outletsOf(story)}
                </span>
                {languagesIn(story).map((lang) => (
                  <span key={lang} className="tag lang" data-lang={lang}>
                    {lang.toUpperCase()}
                  </span>
                ))}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
