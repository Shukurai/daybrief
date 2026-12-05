# Daybrief

A morning news briefing for the topics and languages you choose (German, English, Russian).
Every day a Python pipeline collects public RSS feeds, merges duplicate stories and publishes
the result to a static Next.js site.

**Live:** https://daybrief-kappa.vercel.app

```
RSS feeds ──> collector (Python) ──> JSON files ──> website (Next.js, static)
                 │  GitHub Actions, daily
                 ├─ clean and filter (last 36 hours, safe links only)
                 ├─ merge duplicates across outlets
                 ├─ link the same event across languages (local model)
                 ├─ rank by number of outlets, then recency
                 ├─ translate headlines and teasers (local model)
                 └─ optional AI summaries and digest (Claude API)
```

## Features

- 10 topics with subtopics (Europe, AI, space, film, football, …) from 113 feeds; topics,
  subtopics, news languages and single outlets can be switched on and off
- Followed keywords get their own section; muted keywords are hidden
- Read marks with undo, "unread only", saved stories that survive the daily update
- Each topic can have its own languages (say, technology in English and Russian, the rest in
  German); mixed lists take turns between languages
- Search, filter by source, sort by coverage or time; topic, subtopic and search are kept in the URL
- Dashboard layout: a collapsible side bar with a multi-select topic menu, subtopics and a read counter; the most covered stories in a row on top
- Keyboard control (J / K, O, S, M, /), dark and light themes, mobile layout, interface in DE / EN / RU
- Visual style inspired by the [Haulix dashboard concept](https://dribbble.com/shots/27229691-UI-UX-Design-for-Logistics-Dashboard-Haulix) by Phenomenon Studio; no assets are taken from it
- Optional translation of headlines and teasers into DE, EN or RU (local model, no API key), with the original one click away
- One entry per story, with links to every outlet that reported it
- One click shows only the stories that have an AI summary
- A story opens over the list with a button to the original. It shows the AI summary if there is one;
  otherwise the longer text its feed offers (if any), openly licensed outlets in full with author and licence
- An event reported in several of your languages is one card, with the other headlines inside
- The first visit asks for interface language, news languages and topics; the settings can run that again or reset
- Everything personal stays in the browser: no account, no tracking
- Statistics page: articles collected, duplicates merged, broken feeds, run history
- A single broken feed never stops a run; an empty run never overwrites good data

## Run locally

Requires Python 3.12+ and Node.js 20+. Commands are for PowerShell, from the project root.

```powershell
python -m venv collector\.venv
collector\.venv\Scripts\pip install -r collector\requirements.txt
collector\.venv\Scripts\python collector\collect.py
cd web
npm install
npm run dev
```

Then open http://localhost:3000.

Tests: `python -m unittest discover -s collector` (collector) and `npm test` in `web` (filters,
needs Node.js 22.18+ or 24).

## Deploy

1. Push this folder to a GitHub repository.
2. Import the repository in Vercel and set **Root Directory** to `web`.
3. The workflow in `.github/workflows/daily.yml` commits new data every morning, and Vercel
   redeploys on each commit. Start it once by hand under **Actions → Daily briefing**.

### AI summaries and digest (optional, paid)

Add the repository secret `ANTHROPIC_API_KEY`. Without it everything else works the same.

- **Event summaries:** for events reported by at least two outlets, the model writes a few
  sentences in German, English and Russian from the headlines and teasers of those outlets'
  feeds. Article pages are never fetched. The popup labels it as written by AI and links the
  sources. One request per event, at most 150 per run (`DAYBRIEF_MAX_BRIEFS`); unchanged events
  are not summarised again.
- **Digest:** a short briefing per topic on the front page.

The daily GitHub run uses `claude-haiku-5-5` (a run by hand defaults to `claude-opus-5-5`);
`DAYBRIEF_MODEL` changes it (in GitHub Actions a repository variable). Token use of the summaries is printed
in the run's log. The quality of the summaries has only been spot-checked by hand: they can attribute a claim
to the wrong outlet or contain awkward wording.

## Design decisions and limits

- **Files instead of a database.** The data is read-only and changes once a day, so JSON in
  the repository is enough and free to host. The repository grows with every run; long-term
  history or user accounts would need a database.
- **Subtopics** come from the outlet's section feed where one exists. Otherwise the section in the
  article address and then words in the headline decide (`collector/subtopics.py`). This is
  simple and explainable, but it misses stories and can misplace some; their accuracy has not
  been measured. Coverage differs by language: it depends on the feeds outlets offer.
- **Duplicate detection** uses TF-IDF similarity of headline and teaser with average linkage.
  It was compared with the first version (headline word overlap) on candidate pairs from one
  day (832 articles), labelled by hand with unclear pairs left out:

  | Method | Precision | Recall |
  |---|---|---|
  | Headline word overlap | 1.00 | 0.25 |
  | TF-IDF, threshold 0.26, sport 0.45 | 0.92 | 0.79 |

  Read these as optimistic: the thresholds were chosen on the same pairs, one person labelled
  them, and recall only counts duplicates among the candidates. It still does not match
  stories across languages (see below), and of several articles from one outlet in a group
  only one is linked.
- **Across languages** a small multilingual sentence model
  (`paraphrase-multilingual-MiniLM-L12-v2`, Apache 2.0, about 250 MB, runs locally through
  fastembed) compares the finished stories. Two stories are linked only if each is the other's
  closest match and their similarity is at least 0.70 (`collector/cross.py`). The threshold was
  chosen on one day's data: of 41 pairs checked by hand at or above it, 38 were the same event,
  2 related but different and 1 wrong. That is optimistic for the same reasons as above, and
  how many events are missed was not measured. The first run downloads the model; if that
  fails, the run continues without linking.
- **Translation** uses NLLB-200 distilled 600M by Meta, as the int8 conversion
  [JustFrederik/nllb-200-distilled-600M-ct2-int8](https://huggingface.co/JustFrederik/nllb-200-distilled-600M-ct2-int8)
  (pinned revision, about 650 MB), run through CTranslate2. **The model is licensed
  [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): non-commercial use only.** Before
  earning money with this site, replace it or remove `collector/translate.py`. The translations
  are not checked and their quality has not been measured; every card can show the original.
  It is by far the slowest step: about 0.9 s per story and
  target language on an 8-thread desktop CPU, so some 35 minutes for a full day in all three.
  `collect.py --translate-to ru` limits the languages; `--translate-to` alone skips the step. Unchanged stories are not translated twice.
- **Content.** Only what the publishers put into their own RSS feeds is shown: headlines,
  teasers, image links and, when a story is opened, up to 1,200 characters of a longer feed text
  (`more.json`). Article pages are never fetched, and every story links to the original.
  Whole articles are shown only for Global Voices (CC BY 3.0) and netzpolitik.org (CC BY-NC-SA 4.0),
  as set by `license` in `sources.json`; pieces they took over from others are skipped, recognised
  by their wording, which can miss some. Meduza does not allow reprinting, so only its teaser is
  used (`teaserOnly`). Check each publisher's feed terms before
  running this as a public or commercial service.

Sources are configured in `collector/sources.json`. A new topic or subtopic also has to be added
to `web/lib/data.ts` and `web/lib/i18n.ts`.
