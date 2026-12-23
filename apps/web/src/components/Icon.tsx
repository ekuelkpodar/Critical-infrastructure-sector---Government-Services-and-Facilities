// Original line glyphs drawn for this Atlas on a 24 x 24 grid. No official seals, flags or agency marks.
const P: Record<string, string> = {
  gauge: "M4 17a8 8 0 1 1 16 0M12 17l4-6M8 20h8",
  layers: "M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4",
  map: "M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14",
  scale: "M12 4v16M7 20h10M5 8h14M5 8l-2 6h4zM19 8l-2 6h4z",
  graph: "M6 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 6.5l8 2M7 8l2 8M16.500 10.500l-6 6",
  links: "M4 8h7v8H4zM15 5h5v5h-5zM15 14h5v5h-5zM11 11l4-3M11 13l4 3",
  globe: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM4 12h16M12 4c3 2.500 3 13.500 0 16M12 4c-3 2.500-3 13.500 0 16",
  institution: "M4 10l8-5 8 5zM6 10v7M10 10v7M14 10v7M18 10v7M4 20h16M5 17h14",
  people: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 2-5 5-5s5 2 5 5M16.500 12a2.500 2.500 0 1 0 0-5M16 15c3 0 5 1.500 5 4",
  counter: "M3 13h18v3H3zM5 16v4M19 16v4M12 10a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8 13c0-2 1.500-3 4-3s4 1 4 3",
  book: "M12 7c-2-2-5-2-8-2v13c3 0 6 0 8 2 2-2 5-2 8-2V5c-3 0-6 0-8 2zM12 7v13",
  ballot: "M4 13h16v7H4zM8 13l2-8h7l-2 8M11 9h3M9 16h6",
  monument: "M10 6l2-3 2 3v11h-4zM8 17h8v3H8zM5 20h14",
  building: "M6 20V5h9v15M15 10h4v10M3 20h18M9 8h1M12 8h0M9 12h1M12 12h0M9 16h1M12 16h0",
  key: "M8 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 11h9M18 11v4M21 11v3",
  clock: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2",
  access: "M12 6a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM5 8l7 1.500L19 8M12 9.500V14M12 14l-3 7M12 14l3 7",
  wrench: "M14 7a4 4 0 0 1 5-3l-2.500 2.500 1 2 2 1L22 7a4 4 0 0 1-5 5l-8 8-3-3 8-8a4 4 0 0 1 0-2z",
  bolt: "M13 3L5 14h6l-1 7 9-12h-6z",
  coins: "M9 10c3 0 5-1 5-2.500S12 5 9 5 4 6 4 7.500 6 10 9 10zM4 7.500V12c0 1.500 2 2.500 5 2.500M15 19c3 0 5-1 5-2.500S18 14 15 14s-5 1-5 2.500 2 2.500 5 2.500zM10 16.500V19c0 1.500 2 2 5 2s5-.5 5-2v-2.500M14 7.500V11",
  flow: "M4 5h5v5H4zM15 5h5v5h-5zM15 15h5v5h-5zM9 7.500h6M17.500 10v5M15 17.500H8",
  cart: "M3 5h3l2 10h10l2-7H7M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  award: "M5 4h14v11H5zM8 8h8M8 11h5M14 15v6l2-1.500L18 21v-6",
  screen: "M3 5h18v11H3zM9 20h6M12 16v4M7 9h5M7 12h8",
  table: "M4 5h16v14H4zM4 10h16M4 14.500h16M10 5v14",
  file: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
  badge: "M4 6h16v13H4zM9 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 17c0-1.500 1-2.500 3-2.500s3 1 3 2.500M14.500 10H18M14.500 13.500H18M10 6V4h4v2",
  cloud: "M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 10.500 3.800 3.800 0 0 0 7 18z",
  spark: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM19 3v3M20.500 4.500h-3",
  shield: "M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6zM9 12l2 2 4-4",
  lock: "M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3M12 15v2",
  door: "M7 21V4h9v17M4 21h16M13 12.500h.5M16 8h3l-1.500-1.500M19 8l-1.500 1.500",
  loop: "M5 12a7 7 0 0 1 12-5l2 2M19 5v4h-4M19 12a7 7 0 0 1-12 5l-2-2M5 19v-4h4",
  history: "M4 12a8 8 0 1 0 3-6M4 4v4h4M12 8v4l3 2",
  law: "M5 4h11l3 3v13H5zM8 9h8M8 12h8M8 15h5M16 4v3h3",
  checklist: "M4 6l1.500 1.500L8 5M4 12l1.500 1.500L8 11M4 18l1.500 1.500L8 17M11 6.500h9M11 12.500h9M11 18.500h9",
  flask: "M10 3h4M11 3v6l-6 10c-.5 1 0 2 1 2h12c1 0 1.500-1 1-2L13 9V3M8 15h8",
  cap: "M2 9l10-5 10 5-10 5zM6 11.500V16c3 2.500 9 2.500 12 0v-4.500M22 9v6",
  journal: "M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2zM5 18.500h14M9 7h6M9 10.500h6",
  chat: "M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5",
  print: "M7 9V3h10v6M5 9h14v8h-2M7 17H5M7 14h10v7H7z",
  bookmark: "M6 3h12v18l-6-4-6 4z",
  library: "M4 4h4v16H4zM8 6h4v14H8zM14 5l4-1 3 15.500-4 1zM3 20h9",
  ruler: "M3 15L15 3l6 6L9 21zM8 10l2 2M11 7l2 2M5.500 12.500l1.500 1.500",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6zM15.500 17h3",
  process: "M5 5h6v4H5zM13 15h6v4h-6zM8 9v4h8v2",
};

export function Icon({ name, size = 18, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden focusable="false">
      <path d={P[name] ?? "M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"} />
    </svg>
  );
}

/** The Atlas mark: a doorway inside a ring of paths. It is not a government emblem. */
export function Mark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false">
      <rect width="32" height="32" rx="7" fill="#e5b95c" />
      <path d="M6 25h20M9 25V14a7 7 0 0 1 14 0v11M14 25v-8a2 2 0 0 1 4 0v8" fill="none" stroke="#10241f" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
