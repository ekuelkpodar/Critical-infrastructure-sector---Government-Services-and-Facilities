// Route families of the Atlas. Every entry is a working page; tests check that none is a dead link.
export type Module = { href: string; title: string; purpose: string; icon: string };
export type NavGroup = { key: string; title: string; blurb: string; modules: Module[] };

/** Canonical sector entry. The same pages are also served from the site root. */
export const SECTOR_BASE = "/sectors/government-services-and-facilities";
/** Remove the sector prefix so both forms of a URL highlight and link the same way. */
export const localPath = (pathname: string) => (pathname === SECTOR_BASE ? "/" : pathname.startsWith(`${SECTOR_BASE}/`) ? pathname.slice(SECTOR_BASE.length) : pathname);

export const NAV: NavGroup[] = [
  { key: "explore", title: "Explore", blurb: "Start here: the sector at a glance, on the map and as a network of ideas.", modules: [
    { href: "/overview", title: "National overview", purpose: "Services, workforce, spending and property in six different counts", icon: "gauge" },
    { href: "/ecosystem", title: "Sector ecosystem", purpose: "How governments, services, buildings and channels fit together", icon: "layers" },
    { href: "/atlas", title: "Geographic atlas", purpose: "State and territory statistics on a map and in a table", icon: "map" },
    { href: "/comparison", title: "Comparison", purpose: "Test whether two figures can be compared, and why", icon: "scale" },
    { href: "/knowledge-graph", title: "Knowledge graph", purpose: "Follow a sourced relationship between records", icon: "graph" },
    { href: "/dependencies", title: "Cross-sector dependencies", purpose: "What government exchanges with the other 15 sectors", icon: "links" },
  ]},
  { key: "government", title: "Government", blurb: "Who decides, who pays, who does the work and who answers for it.", modules: [
    { href: "/jurisdictions", title: "Jurisdictions", purpose: "Federal, state, local, Tribal and territorial governments", icon: "globe" },
    { href: "/institutions", title: "Institutions", purpose: "Programs, agencies and independent bodies", icon: "institution" },
    { href: "/roles", title: "Roles and accountability", purpose: "Who authorizes, funds, administers and delivers", icon: "people" },
    { href: "/service-catalog", title: "Service catalog", purpose: "30 service profiles with a layered model", icon: "counter" },
    { href: "/education", title: "Education", purpose: "Schools, districts, colleges and student services", icon: "book" },
    { href: "/elections", title: "Elections", purpose: "How election administration is organized and counted", icon: "ballot" },
    { href: "/heritage", title: "Heritage", purpose: "Monuments, museums, archives and visitor sites", icon: "monument" },
  ]},
  { key: "facilities", title: "Facilities", blurb: "The places services use, and what keeps them open.", modules: [
    { href: "/archetypes", title: "Facility archetypes", purpose: "24 generic place types, with no real sites", icon: "building" },
    { href: "/ownership", title: "Ownership and occupancy", purpose: "Owned, leased and shared space", icon: "key" },
    { href: "/operations", title: "Operations", purpose: "Hours, staffing and the daily running of a service", icon: "clock" },
    { href: "/accessibility", title: "Accessibility", purpose: "Reaching a service in more than one way", icon: "access" },
    { href: "/maintenance", title: "Maintenance", purpose: "Planned upkeep, repair and asset condition", icon: "wrench" },
    { href: "/energy", title: "Energy and utilities", purpose: "Metering, floor area and energy use intensity", icon: "bolt" },
  ]},
  { key: "public-value", title: "Public value", blurb: "People, money and results, kept separate.", modules: [
    { href: "/workforce", title: "Workforce", purpose: "Headcount, full-time equivalents and payroll", icon: "people" },
    { href: "/finance", title: "Public finance", purpose: "Revenue, expenditure and accounts", icon: "coins" },
    { href: "/spending", title: "Spending stages", purpose: "Authority, obligations and outlays", icon: "flow" },
    { href: "/procurement", title: "Procurement", purpose: "How governments buy", icon: "cart" },
    { href: "/grants", title: "Grants", purpose: "Awards, subawards and assistance", icon: "award" },
    { href: "/service-performance", title: "Service performance", purpose: "Backlogs, completion times and rates", icon: "gauge" },
  ]},
  { key: "technology", title: "Technology", blurb: "The digital side of public service and its limits.", modules: [
    { href: "/digital-services", title: "Digital services", purpose: "Online channels and the alternatives beside them", icon: "screen" },
    { href: "/data-governance", title: "Data governance", purpose: "Definitions, quality, sharing and disclosure", icon: "table" },
    { href: "/records", title: "Public records", purpose: "From creation to release, preservation or disposal", icon: "file" },
    { href: "/identity", title: "Identity and access", purpose: "Proving who someone is without shutting people out", icon: "badge" },
    { href: "/cloud", title: "Cloud and shared technology", purpose: "Shared platforms and shared responsibility", icon: "cloud" },
    { href: "/building-technology", title: "Building technology", purpose: "Heating, lighting and access systems as managed assets", icon: "building" },
    { href: "/responsible-ai", title: "Responsible AI", purpose: "Five uses, their risks and the human review they need", icon: "spark" },
  ]},
  { key: "protection", title: "Protection", blurb: "Defensive practice, lessons and rules. No site detail.", modules: [
    { href: "/controls", title: "Controls library", purpose: "52 defensive controls across six functions", icon: "shield" },
    { href: "/privacy", title: "Privacy", purpose: "Collecting less and protecting what is kept", icon: "lock" },
    { href: "/physical-safety", title: "Physical safety", purpose: "Life safety and safe reopening, in general terms", icon: "door" },
    { href: "/continuity", title: "Continuity and recovery", purpose: "Keeping a service available when a place or system is not", icon: "loop" },
    { href: "/cases", title: "Case studies", purpose: "Public audits and reviews, with a lesson for each", icon: "history" },
    { href: "/regulations", title: "Laws and guidance", purpose: "37 dated records with their legal status", icon: "law" },
    { href: "/assessment", title: "Private self-assessment", purpose: "13 domains, kept private to you", icon: "checklist" },
  ]},
  { key: "practice", title: "Practice", blurb: "Work through fictional examples step by step.", modules: [
    { href: "/follow-a-request", title: "Follow a public records request", purpose: "One request, three searches, seven documents", icon: "file" },
    { href: "/follow-a-dollar", title: "Follow a public dollar", purpose: "Authority, obligation and outlay in one ledger", icon: "coins" },
    { href: "/simulation-lab", title: "Simulation lab", purpose: "Seven teaching models with stated assumptions", icon: "flask" },
    { href: "/scenario-comparison", title: "Compare continuity plans", purpose: "Two plans, one interruption, side by side", icon: "scale" },
  ]},
  { key: "learn", title: "Learn", blurb: "Courses, definitions, research and things to share.", modules: [
    { href: "/academy", title: "Learning academy", purpose: "24 short courses in six tracks", icon: "cap" },
    { href: "/glossary", title: "Glossary", purpose: "70 terms, each with what it is not", icon: "book" },
    { href: "/research", title: "Research library", purpose: "Publications sorted by type of evidence", icon: "journal" },
    { href: "/assistant", title: "Cited assistant", purpose: "Answers drawn only from Atlas records", icon: "chat" },
    { href: "/reports", title: "Reports and briefs", purpose: "Build a printable, cited brief", icon: "print" },
    { href: "/collections", title: "Collections", purpose: "Saved pages and shared public lists", icon: "bookmark" },
  ]},
  { key: "evidence", title: "Evidence", blurb: "Where every number comes from and how it is reviewed.", modules: [
    { href: "/sources", title: "Sources", purpose: "Publishers, links and terms of use", icon: "library" },
    { href: "/datasets", title: "Datasets", purpose: "Editions, checksums, row counts and quality reports", icon: "table" },
    { href: "/methodology", title: "Methodology", purpose: "Definitions, formulas and calculators", icon: "ruler" },
    { href: "/change-log", title: "Change log", purpose: "Every load, approval and retraction", icon: "history" },
    { href: "/coverage", title: "Coverage", purpose: "What is missing, and why", icon: "grid" },
  ]},
];

export const ADMIN_VIEWS = [
  { key: "ingestion", title: "Ingestion", purpose: "Import jobs and dataset editions" },
  { key: "review", title: "Review", purpose: "Staged editions waiting for a decision" },
  { key: "publishing", title: "Publishing", purpose: "Approve, retract or restore records" },
  { key: "users", title: "Users", purpose: "Accounts and roles" },
  { key: "audit", title: "Audit", purpose: "Security-relevant actions" },
] as const;

export const ALL_MODULES: Module[] = NAV.flatMap((g) => g.modules);

export function findModule(pathname: string): { group: NavGroup; module: Module } | null {
  const path = localPath(pathname);
  let best: { group: NavGroup; module: Module } | null = null;
  for (const group of NAV) for (const module of group.modules) {
    if (path === module.href || path.startsWith(module.href + "/")) {
      if (!best || module.href.length > best.module.href.length) best = { group, module };
    }
  }
  return best;
}
