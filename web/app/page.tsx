"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon, { type IconName } from "@/components/Icon";
import MostCovered from "@/components/MostCovered";
import Select from "@/components/Select";
import StoryCard from "@/components/StoryCard";
import StoryDialog from "@/components/StoryDialog";
import TopicNav from "@/components/TopicNav";
import {
  LANGS,
  subtopicsOf,
  TOPICS,
  useJson,
  type Lang,
  type Latest,
  type Story,
  type Sub,
  type Topic,
} from "@/lib/data";
import {
  balanceLanguages,
  frontPage,
  groupEvents,
  hasUrl,
  isWanted,
  langsFor,
  sortStories,
  toggleTopicLang,
  withoutSources,
  wordMatcher,
} from "@/lib/filter";
import { SUB_NAMES, TEXT, TOPIC_NAMES } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";
import { useReader } from "@/lib/reader";
import { useTranslations } from "@/lib/translations";

const PAGE = 24;

type View = "all" | "followed" | "saved";

/** The view, the topics, the AI filter and the search live in the address, so they survive reloads and can be bookmarked. */
function fromAddress(): { view: View; picked: Topic[]; sub: string; query: string; ai: boolean } {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("view") ?? "";
  const view: View = raw === "followed" || raw === "saved" ? raw : "all";
  // "view=<topic>" is the older form of a link to one topic.
  const wanted = (params.get("topics") ?? raw).split(",");
  return {
    view,
    picked: view === "all" ? TOPICS.filter((topic) => wanted.includes(topic)) : [],
    sub: params.get("sub") ?? "",
    query: params.get("q") ?? "",
    ai: params.get("ai") === "1",
  };
}

export default function Home() {
  const { prefs, update } = usePrefs();
  const { data, failed } = useJson<Latest>("/data/latest.json");
  const reader = useReader();
  const target = prefs.translateTo;
  const translations = useTranslations(prefs.translate ? target : null);
  const translated = (url: string, lang: Lang) => (lang === target ? undefined : translations.map?.[url]);
  const [start] = useState(fromAddress);
  const [view, setView] = useState<View>(start.view);
  // Topics switched on in the side bar; none means no topic filter.
  const [picked, setPicked] = useState<Topic[]>(start.picked);
  const [sub, setSub] = useState(start.sub);
  const [query, setQuery] = useState(start.query);
  // Only stories that have an AI summary.
  const [ai, setAi] = useState(start.ai);
  const [source, setSource] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [cursor, setCursor] = useState(-1);
  // The story opened in the dialog, if any.
  const [opened, setOpened] = useState<Story | null>(null);
  // "Unread only" works on a snapshot, so a story does not vanish the moment it is opened.
  const [hidden, setHidden] = useState(reader.read);
  const [marked, setMarked] = useState<Story[]>([]);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // The topic menu and the read counter belong to this page's state but are drawn in the side bar.
  const [slots, setSlots] = useState<{ menu: HTMLElement; foot: HTMLElement } | null>(null);
  useEffect(() => {
    const menu = document.getElementById("rail-slot");
    const foot = document.getElementById("rail-foot");
    if (menu && foot) setSlots({ menu, foot });
  }, []);
  // How many cards fit in a row, so a front page section fills whole rows.
  const [columns, setColumns] = useState(4);
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    // Mirrors the .grid rule: columns of at least 270px with 14px between them.
    const observer = new ResizeObserver(([entry]) => setColumns(Math.floor((entry.contentRect.width + 14) / 284)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [data]);
  const t = TEXT[prefs.ui];
  const names = TOPIC_NAMES[prefs.ui];

  useEffect(() => {
    const params = new URLSearchParams();
    if (view !== "all") params.set("view", view);
    if (picked.length) params.set("topics", picked.join(","));
    if (sub) params.set("sub", sub);
    if (query) params.set("q", query);
    if (ai) params.set("ai", "1");
    const suffix = params.size ? `?${params}` : "";
    window.history.replaceState(window.history.state, "", window.location.pathname + suffix);
  }, [view, picked, sub, query, ai]);

  const reset = () => {
    setLimit(PAGE);
    setCursor(-1);
    setHidden(reader.read);
    setMarked([]);
  };

  const open = (next: View, topics: Topic[] = []) => {
    setView(next);
    setPicked(topics);
    setSub("");
    setSource("");
    reset();
    window.scrollTo({ top: 0 });
  };
  const toggle = (item: Topic) =>
    open("all", picked.includes(item) ? picked.filter((other) => other !== item) : [...picked, item]);
  const byName = (a: Topic, b: Topic) => names[a].localeCompare(names[b], prefs.ui);

  // 1. Everything that matches the personal settings.
  const off = new Set(prefs.offSources);
  const isMuted = wordMatcher(prefs.muted);
  const isFollowed = wordMatcher(prefs.followed);
  const text = (story: Story) => `${story.title} ${story.summary}`;
  const anyLanguage: Story[] = (data?.stories ?? []).flatMap((story) => {
    if (!isWanted(story, prefs.topics, prefs.offSubs)) return [];
    const kept = withoutSources(story, off);
    return kept && !isMuted(text(kept)) ? [kept] : [];
  });
  const languagesOf = (topic: Topic) => langsFor(topic, prefs.newsLangs, prefs.topicLangs);
  // An event reported in several of the chosen languages is one card. Its main version is in the
  // language being translated into (nothing to translate then), else in the interface language.
  const mine = groupEvents(
    anyLanguage.filter((s) => languagesOf(s.topic).includes(s.lang)),
    [...new Set([...(prefs.translate ? [target] : []), prefs.ui, ...LANGS])],
  );
  const headlines = (story: Story) => story.sources.map((s) => `${s.name} ${s.title}`).join(" ");

  // 2. The current section.
  const inView = (target: View): Story[] => {
    if (target === "saved") return reader.saved;
    if (target === "followed") return mine.filter((s) => isFollowed(`${text(s)} ${headlines(s)}`));
    return mine;
  };
  const whole = picked.length ? mine.filter((s) => picked.includes(s.topic)) : inView(view);
  // With exactly one topic: its languages and the subtopics that have stories today.
  const topic = picked.length === 1 ? picked[0] : undefined;
  const subs = topic ? subtopicsOf(topic).filter((item) => whole.some((s) => s.sub === item)) : [];
  const chosenSub: Sub | "" = subs.find((item) => item === sub) ?? "";
  const section = chosenSub ? whole.filter((s) => s.sub === chosenSub) : whole;
  // Saved stories are from earlier days too, whose summaries are gone: no AI filter there.
  const summed = view === "saved" ? [] : section.filter((s) => s.brief);
  const aiOn = ai && view !== "saved";
  const pool = aiOn ? summed : section;
  const sourceNames = [...new Set(pool.flatMap((s) => s.sources.map((x) => x.name)))].sort();
  const chosenSource = sourceNames.includes(source) ? source : "";

  // 3. Toolbar filters.
  const needle = query.trim().toLocaleLowerCase();
  const filtered = pool.filter(
    (story) =>
      (!chosenSource || story.sources.some((s) => s.name === chosenSource)) &&
      (!needle ||
        // The search also finds a story by its translated headline and teaser.
        `${text(story)} ${headlines(story)} ${story.sources
          .map((x) => translated(x.url, x.lang ?? story.lang)?.slice(0, 2).join(" ") ?? "")
          .join(" ")}`
          .toLocaleLowerCase()
          .includes(needle)) &&
      !(prefs.unreadOnly && view !== "saved" && hasUrl(story, hidden)),
  );
  const ordered =
    view === "saved"
      ? filtered
      : prefs.sort === "top"
        ? balanceLanguages(filtered)
        : sortStories(filtered, prefs.sort);
  const mixed = new Set(filtered.map((s) => s.lang)).size > 1;
  // The unfiltered start view is a front page; everything else is one plain grid.
  const grouped = view === "all" && !picked.length && prefs.sort === "top" && !needle && !chosenSource && !aiOn;
  const front = grouped ? frontPage(ordered, prefs.topics, columns >= 3 ? columns : 4) : null;
  // Stories in the order they appear on screen, for keyboard control.
  const shown = front
    ? [...(front.lead ? [front.lead] : []), ...front.blocks.flatMap((block) => block.items)]
    : ordered.slice(0, limit);

  const openStory = (story: Story) => {
    setOpened(story);
    reader.setRead([story], true);
  };

  // Keyboard control. Physical key codes, so it also works with a Cyrillic layout.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (opened || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.closest("dialog")) return;
      if (target.closest("input, textarea")) {
        if (event.key === "Escape") target.blur();
        return;
      }
      const story = shown[cursor];
      if (event.code === "KeyJ") setCursor(Math.min(cursor + 1, shown.length - 1));
      else if (event.code === "KeyK") setCursor(Math.max(cursor - 1, 0));
      else if (event.key === "Enter" && story && !target.closest("a, button, summary")) openStory(story);
      else if (event.code === "KeyO" && story) {
        window.open(story.url, "_blank", "noopener,noreferrer");
        reader.setRead([story], true);
      } else if (event.code === "KeyS" && story) reader.toggleSaved(story);
      else if (event.code === "KeyM" && story) reader.setRead([story], !reader.isRead(story));
      else if (event.key === "/") search.current?.focus();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    list.current?.querySelector(".selected")?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  if (failed) return <p className="notice">{t.failed}</p>;
  if (!data) return <p className="notice">{t.loading}</p>;

  const sections: View[] = ["all", "saved", ...(prefs.followed.length ? (["followed"] as View[]) : [])];
  const topicTabs = prefs.topics.filter((item) => anyLanguage.some((s) => s.topic === item)).sort(byName);
  const label = (item: View) => (item === "all" ? t.all : item === "followed" ? t.followed : t.saved);
  const unreadIn = (stories: Story[]) => stories.filter((s) => !reader.isRead(s)).length;
  const count = (item: View) => (item === "saved" ? reader.saved.length : unreadIn(inView(item)));
  const icons: Record<View, IconName> = { all: "all", saved: "save", followed: "feeds" };
  const chosen = [...picked].sort(byName).map((item) => names[item]);
  // A long selection is shortened, so the heading stays one or two lines.
  const heading = !chosen.length
    ? label(view)
    : chosen.length > 3
      ? `${chosen.slice(0, 2).join(", ")} +${chosen.length - 2}`
      : chosen.join(", ");
  const title = chosenSub ? `${heading} · ${SUB_NAMES[prefs.ui][chosenSub]}` : heading;

  const digestLang = prefs.newsLangs.includes(prefs.ui) ? prefs.ui : prefs.newsLangs[0];
  const digest = Object.entries(data.digest[digestLang] ?? {}).filter(([topic]) =>
    picked.length
      ? picked.includes(topic as Topic)
      : view === "all" && prefs.topics.includes(topic as Topic),
  );
  const updated = new Intl.DateTimeFormat(prefs.ui, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(data.stats.date));
  const unread = filtered.filter((s) => !reader.isRead(s));
  const card = (story: Story, lead = false) => (
    <StoryCard
      key={story.id}
      story={story}
      lead={lead}
      read={reader.isRead(story)}
      saved={reader.isSaved(story)}
      fresh={reader.isNew(story)}
      selected={shown.indexOf(story) === cursor}
      showTopic={!front || lead}
      showLang={mixed}
      onRead={(value) => reader.setRead([story], value)}
      onSave={() => reader.toggleSaved(story)}
      onOpen={() => openStory(story)}
      translated={translated}
      target={target}
    />
  );

  const sources = data.stats.feeds - data.stats.failed;
  const readCount = mine.filter(reader.isRead).length;
  const multilingual = mine.filter((s) => new Set(s.sources.map((x) => x.lang ?? s.lang)).size > 1).length;
  const today = new Intl.DateTimeFormat(prefs.ui, { weekday: "long", day: "numeric", month: "long" }).format(
    new Date(),
  );
  const pills: [IconName, string, string | number][] = [
    ["news", t.storiesShort, mine.length],
    ["unread", t.unreadShort, unreadIn(mine)],
    ["feeds", t.feedsShort, `${sources}/${data.stats.feeds}`],
    ...(multilingual ? ([["globe", t.multiShort, multilingual]] as [IconName, string, number][]) : []),
  ];

  return (
    <>
      <MostCovered
        stories={mine}
        onRead={(story) => reader.setRead([story], true)}
        onOpen={openStory}
        translated={translated}
        target={target}
      />

      <div className="topbar">
        <dl className="pills">
          {pills.map(([icon, name, value]) => (
            <div key={icon}>
              <Icon name={icon} />
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="search">
          <Icon name="search" />
          <input
            ref={search}
            type="search"
            placeholder={t.search}
            aria-label={t.search}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setCursor(-1);
            }}
          />
          <kbd aria-hidden="true">/</kbd>
        </div>
      </div>

      {!prefs.hintClosed && (
        <p className="hint">
          <span>
            {t.hint} <Link href="/settings/">{t.settings}</Link>.
          </span>
          <button className="link" onClick={() => update({ hintClosed: true })}>
            {t.close}
          </button>
        </p>
      )}

      {prefs.translate && translations.failed && <p className="hint">{t.noTranslations}</p>}
      {/* Translating shows no change while only the target language is switched on, so say why. */}
      {prefs.translate && mine.length > 0 && mine.every((s) => s.sources.every((x) => (x.lang ?? s.lang) === target)) && (
        <p className="hint">
          <span>
            {t.translateTo} {target.toUpperCase()}: {t.allInTarget}
          </span>
          <button className="link primary" onClick={() => update({ newsLangs: [...LANGS], topicLangs: {} })}>
            {t.addLanguages}
          </button>
        </p>
      )}

      <div className="title-row">
        <div>
          <h1>{title}</h1>
          <p>
            {today} · {t.storiesShort}: {filtered.length}
            {view !== "saved" && ` · ${t.updated} ${updated}`}
          </p>
        </div>
        <div className="toolbar">
          {/* Stays while switched on, so it can be switched off in a section without summaries. */}
          {view !== "saved" && (summed.length > 0 || ai) && (
            <div className="chips">
              <button
                aria-pressed={ai}
                onClick={() => {
                  setAi(!ai);
                  setSource("");
                  reset();
                }}
              >
                {t.briefTitle}
                <small>{summed.length}</small>
              </button>
            </div>
          )}
          <Select
            label={t.source}
            value={chosenSource}
            options={[
              { value: "", label: t.allSources },
              ...sourceNames.map((name) => ({ value: name, label: name })),
            ]}
            onChange={(value) => {
              setSource(value);
              reset();
            }}
          />
          {view !== "saved" && (
            <>
              <Select
                label={`${t.sortTop} / ${t.sortNew}`}
                value={prefs.sort}
                options={[
                  { value: "top", label: t.sortTop },
                  { value: "new", label: t.sortNew },
                ]}
                onChange={(value) => {
                  update({ sort: value as "top" | "new" });
                  reset();
                }}
              />
              <label>
                <input
                  type="checkbox"
                  checked={prefs.unreadOnly}
                  onChange={(event) => {
                    update({ unreadOnly: event.target.checked });
                    reset();
                  }}
                />
                {t.unreadOnly}
              </label>
            </>
          )}
        </div>
      </div>

      {slots &&
        createPortal(
          <TopicNav
            feeds={sections.map((item) => ({ id: item, label: label(item), count: count(item), icon: icons[item] }))}
            feed={picked.length ? undefined : view}
            topics={topicTabs.map((item) => ({
              id: item,
              label: names[item],
              count: unreadIn(mine.filter((s) => s.topic === item)),
            }))}
            picked={picked}
            subs={subs.map((item) => ({
              id: item,
              label: SUB_NAMES[prefs.ui][item],
              count: unreadIn(whole.filter((s) => s.sub === item)),
            }))}
            sub={chosenSub}
            onFeed={open}
            onTopic={toggle}
            onSub={(item) => {
              setSub(item);
              setSource("");
              reset();
              window.scrollTo({ top: 0 });
            }}
            onReset={() => open("all")}
          />,
          slots.menu,
        )}
      {slots &&
        createPortal(
          <p className="read-count" title={t.progress}>
            <Icon name="check" />
            <span className="sr-only">{t.progress}: </span>
            <b>{readCount}</b>
            <span>/ {mine.length}</span>
          </p>,
          slots.foot,
        )}

      {topic && (
        <div className="topic-filters">
          <div className="chips languages" role="group" aria-label={t.languagesLabel}>
            <span>{t.languagesLabel}</span>
            {LANGS.map((lang) => (
              <button
                key={lang}
                aria-pressed={languagesOf(topic).includes(lang)}
                onClick={() => {
                  update({
                    topicLangs: toggleTopicLang(LANGS, prefs.newsLangs, prefs.topicLangs, topic, lang),
                  });
                  setSource("");
                  reset();
                }}
              >
                {lang.toUpperCase()}
                <small>{unreadIn(anyLanguage.filter((s) => s.topic === topic && s.lang === lang))}</small>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="feed">
        <div className="status">
          {marked.length > 0 ? (
            <button
              className="link"
              onClick={() => {
                reader.setRead(marked, false);
                setMarked([]);
              }}
            >
              {t.undo}
            </button>
          ) : (
            view !== "saved" &&
            unread.length > 0 && (
              <button
                className="link primary"
                onClick={() => {
                  reader.setRead(unread, true);
                  setMarked(unread);
                }}
              >
                {t.markAll}
              </button>
            )
          )}
        </div>

        {digest.length > 0 && !needle && !chosenSub && (
          <details className="digest" open>
            <summary>{t.digest}</summary>
            {digest.map(([topic, summary]) => (
              <p key={topic} lang={digestLang}>
                <b>{names[topic as Topic]}.</b> {summary}
              </p>
            ))}
            <small>{t.digestNote}</small>
          </details>
        )}

        {!shown.length && (
          <p className="notice">{view === "saved" && !needle ? t.emptySaved : t.empty}</p>
        )}
        <div ref={list}>
          {front ? (
            <>
              {front.lead && card(front.lead, true)}
              {front.blocks.map((block) => (
                <section key={block.topic}>
                  <div className="section-head">
                    <h2>{names[block.topic]}</h2>
                    <button className="link" onClick={() => open("all", [block.topic])}>
                      {t.showAll} ({block.total})
                    </button>
                  </div>
                  <div className="grid">{block.items.map((story) => card(story))}</div>
                </section>
              ))}
            </>
          ) : (
            <div className="grid">{shown.map((story) => card(story))}</div>
          )}
        </div>
        {!front && ordered.length > limit && (
          <button className="more" onClick={() => setLimit(limit + PAGE)}>
            {t.showMore}
          </button>
        )}
        <p className="keys">{t.keys}</p>
      </div>

      {opened && (
        <StoryDialog
          key={opened.id}
          story={opened}
          saved={reader.isSaved(opened)}
          onSave={() => reader.toggleSaved(opened)}
          onClose={() => setOpened(null)}
          translated={translated}
          target={target}
        />
      )}
    </>
  );
}
