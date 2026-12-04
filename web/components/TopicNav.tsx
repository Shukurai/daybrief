"use client";

import Icon, { type IconName } from "@/components/Icon";
import type { Sub, Topic } from "@/lib/data";
import { TEXT } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";

type Item<T> = { id: T; label: string; count: number };

type Props<F> = {
  /** Ready-made lists: all news, saved, keywords. */
  feeds: (Item<F> & { icon: IconName })[];
  /** The open list; undefined while topics are chosen. */
  feed: F | undefined;
  topics: Item<Topic>[];
  picked: Topic[];
  /** Subtopics of the only chosen topic. */
  subs: Item<Sub>[];
  sub: Sub | "";
  onFeed: (feed: F) => void;
  onTopic: (topic: Topic) => void;
  onSub: (sub: Sub | "") => void;
  onReset: () => void;
};

/** What to read, shown in the side bar: lists, then topics that can be combined. */
export default function TopicNav<F extends string>(props: Props<F>) {
  const { prefs } = usePrefs();
  const t = TEXT[prefs.ui];
  const only = props.picked.length === 1 ? props.picked[0] : undefined;

  return (
    <nav className="filters" aria-label={t.topicsLabel}>
      <ul>
        {props.feeds.map((item) => (
          <li key={item.id}>
            <button
              title={`${item.label}: ${item.count}`}
              aria-current={props.feed === item.id ? "true" : undefined}
              onClick={() => props.onFeed(item.id)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
              <small>{item.count}</small>
            </button>
          </li>
        ))}
      </ul>

      {props.topics.length > 0 && (
        <>
          <div className="filters-head">
            <h2>{t.topicsLabel}</h2>
            {props.picked.length > 0 && (
              <button className="reset" onClick={props.onReset}>
                {t.reset}
              </button>
            )}
          </div>
          <ul>
            {props.topics.map((item) => (
              <li key={item.id}>
                <button
                  title={`${item.label}: ${item.count}`}
                  aria-pressed={props.picked.includes(item.id)}
                  onClick={() => props.onTopic(item.id)}
                >
                  {/* The wide side bar shows the tick box, the narrow one the icon. */}
                  <i className="box" aria-hidden="true" />
                  <Icon name={item.id} />
                  <span>{item.label}</span>
                  <small>{item.count}</small>
                </button>
                {item.id === only && props.subs.length > 0 && (
                  <ul className="subs" aria-label={t.subtopicsLabel}>
                    {props.subs.map((sub) => (
                      <li key={sub.id}>
                        {/* A second click on the chosen subtopic shows the whole topic again. */}
                        <button
                          aria-pressed={props.sub === sub.id}
                          onClick={() => props.onSub(props.sub === sub.id ? "" : sub.id)}
                        >
                          <span>{sub.label}</span>
                          <small>{sub.count}</small>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </nav>
  );
}
