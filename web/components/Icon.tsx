/** A few line icons drawn here, so no icon package is needed. */
const PATHS = {
  logo: "M12 3v18M3 12h18M6.5 6.5l11 11M17.5 6.5l-11 11",
  all: "M8 6h12M8 12h12M8 18h12M4 6h.010M4 12h.010M4 18h.010",
  news: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  stats: "M5 20v-7M12 20V4M19 20v-11",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l4 4",
  unread: "M4 6h16v12H4zM4 7l8 6 8-6",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c2.5 2.4 3.5 5.5 3.5 9S14.5 18.600 12 21c-2.500-2.4-3.5-5.5-3.5-9S9.5 5.4 12 3",
  feeds: "M5 5a14 14 0 0 1 14 14M5 11a8 8 0 0 1 8 8M6 18h.01",
  save: "M6 4h12v16l-6-4-6 4z",
  check: "M4 12.500l5 5L20 6.500",
  collapse: "M14 6l-6 6 6 6",
  // One per topic, so the narrow side bar stays usable.
  world: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c2.5 2.4 3.5 5.5 3.5 9s-1 6.600-3.500 9c-2.500-2.400-3.500-5.500-3.500-9s1-6.600 3.500-9",
  austria: "M3 19l6.5-11 3.5 5.5 2-3L21 19z",
  business: "M4 19h16M5 15l4.5-5 3.5 3 6-7M14.5 6H19v4.5",
  tech: "M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4",
  science: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.800 3h10.400a2 2 0 0 0 1.800-3l-5-9V3M7.5 15h9",
  health: "M12 20s-8-4.700-8-10.500A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.500C20 15.300 12 20 12 20z",
  culture: "M9 18V6l11-2v12M9 18a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0M20 16a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0",
  sport: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 13v4M8 20h8M9.5 17h5",
  games: "M7 8h10a4 4 0 0 1 4 4v2a3 3 0 0 1-5.400 1.800L14.500 14h-5l-1.100 1.800A3 3 0 0 1 3 14v-2a4 4 0 0 1 4-4zM8 9.500v3M6.500 11h3M16 11h.010",
  lifestyle: "M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.500a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3",
} as const;

export type IconName = keyof typeof PATHS;

export default function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
