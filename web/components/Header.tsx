"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import Select from "@/components/Select";
import { LANGS, type Lang } from "@/lib/data";
import { TEXT } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";

/** The side bar: pages, the topic menu, translation and the interface language; on a phone it sits at the top. */
export default function Header() {
  const { prefs, update } = usePrefs();
  const path = usePathname();
  const t = TEXT[prefs.ui];
  // The width itself is CSS on <html data-rail>, set before the first paint by the layout.
  const [mini, setMini] = useState(false);
  useEffect(() => setMini(document.documentElement.dataset.rail === "mini"), []);
  const toggle = () => {
    const next = !mini;
    setMini(next);
    if (next) document.documentElement.dataset.rail = "mini";
    else delete document.documentElement.dataset.rail;
    try {
      localStorage.setItem("daybrief.rail", next ? "mini" : "full");
    } catch {
      // Storage can be blocked; the choice then lasts until the page is closed.
    }
  };
  const pages: [string, string, IconName][] = [
    ["/", t.feed, "news"],
    ["/settings/", t.settings, "settings"],
    ["/stats/", t.stats, "stats"],
  ];

  const languages = LANGS.map((lang) => ({ value: lang, label: lang.toUpperCase() }));

  return (
    <header className="rail">
      <div className="rail-head">
        <Link href="/" className="logo" aria-label="Daybrief" title="Daybrief">
          <Icon name="logo" />
          <span>Daybrief</span>
        </Link>
        <button
          type="button"
          className="collapse"
          aria-expanded={!mini}
          aria-label={mini ? t.expand : t.collapse}
          title={mini ? t.expand : t.collapse}
          onClick={toggle}
        >
          <Icon name="collapse" />
        </button>
      </div>
      <nav className="nav">
        {pages.map(([href, label, icon]) => (
          <Link
            key={href}
            href={href}
            aria-label={label}
            title={label}
            aria-current={path === href ? "page" : undefined}
          >
            <Icon name={icon} />
          </Link>
        ))}
      </nav>
      {/* The news page draws its topic menu here. */}
      <div className="rail-slot" id="rail-slot" />
      <div className="rail-foot" id="rail-foot" />
      <div className="rail-lang">
        <div className="translate">
          <label title={`${t.translateTo}: ${prefs.translateTo.toUpperCase()}`}>
            <input
              type="checkbox"
              checked={prefs.translate}
              onChange={(event) => update({ translate: event.target.checked })}
            />
            <Icon name="globe" />
            <span>{t.translation}</span>
          </label>
          <Select
            label={t.translateTo}
            value={prefs.translateTo}
            options={languages}
            onChange={(value) => update({ translateTo: value as Lang, translate: true })}
          />
        </div>
        <div className="interface">
          <span>{t.interfaceShort}</span>
          <Select
            label={t.uiLanguage}
            value={prefs.ui}
            options={languages}
            onChange={(value) => update({ ui: value as Lang })}
          />
        </div>
      </div>
    </header>
  );
}
