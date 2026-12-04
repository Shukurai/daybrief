"use client";

import { useJson, type Latest, type RunStats } from "@/lib/data";
import { SUB_NAMES, TEXT, TOPIC_NAMES } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";

export default function Stats() {
  const { prefs } = usePrefs();
  const latest = useJson<Latest>("/data/latest.json");
  const history = useJson<RunStats[]>("/data/history.json");
  const t = TEXT[prefs.ui];

  if (latest.failed) return <p className="notice">{t.failed}</p>;
  if (!latest.data) return <p className="notice">{t.loading}</p>;

  const { stats, feeds } = latest.data;
  const date = new Intl.DateTimeFormat(prefs.ui, { dateStyle: "medium", timeStyle: "short" });
  const tiles = [
    [t.articles, stats.articles],
    [t.stories, stats.stories],
    [t.merged, stats.merged],
    [t.events, stats.events ?? 0],
    [t.feedsOk, `${stats.feeds - stats.failed} / ${stats.feeds}`],
    [t.duration, stats.seconds],
  ];

  return (
    <div className="page wide">
      <h1>{t.stats}</h1>
      <p className="muted updated">
        {t.updated}: {date.format(new Date(stats.date))}
      </p>
      <dl className="figures">
        {tiles.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <h2>{t.history}</h2>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{t.date}</th>
              <th>{t.count}</th>
              <th>{t.stories}</th>
              <th>{t.merged}</th>
              <th>{t.feedsOk}</th>
            </tr>
          </thead>
          <tbody>
            {[...(history.data ?? [])]
              .reverse()
              .slice(0, 14)
              .map((run) => (
                <tr key={run.date}>
                  <td>{date.format(new Date(run.date))}</td>
                  <td>{run.articles}</td>
                  <td>{run.stories}</td>
                  <td>{run.merged}</td>
                  <td>
                    {run.feeds - run.failed} / {run.feeds}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <h2>{t.source}</h2>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{t.source}</th>
              <th>{t.language}</th>
              <th>{t.topic}</th>
              <th>{t.status}</th>
              <th>{t.count}</th>
              <th>ms</th>
            </tr>
          </thead>
          <tbody>
            {/* One outlet can have several feeds per topic; the list is never reordered. */}
            {feeds.map((feed, index) => (
              <tr key={index}>
                <td>{feed.name}</td>
                <td>{feed.lang.toUpperCase()}</td>
                <td>
                  {TOPIC_NAMES[prefs.ui][feed.topic]}
                  {feed.sub && ` · ${SUB_NAMES[prefs.ui][feed.sub]}`}
                </td>
                <td title={feed.error}>{feed.ok ? "✓" : `✗ ${t.error}`}</td>
                <td>{feed.count}</td>
                <td>{feed.ms}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
