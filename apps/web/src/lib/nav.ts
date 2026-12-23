// The 36 modules, organised into seven navigation groups. `n` is the module number in the specification.
export type Module = { n: number; href: string; title: string; purpose: string; icon: string };
export type NavGroup = { key: string; title: string; blurb: string; modules: Module[] };

export const NAV: NavGroup[] = [
  { key: "explore", title: "Explore", blurb: "Start here: the sector at a glance, on the map and as a network of ideas.", modules: [
    { n: 1, href: "/overview", title: "National Overview", purpose: "Executive chemical sector dashboard", icon: "LayoutDashboard" },
    { n: 2, href: "/ecosystem", title: "Industry Ecosystem", purpose: "Interactive industry structure", icon: "Network" },
    { n: 12, href: "/atlas", title: "Geographic Atlas", purpose: "Aggregated geographic industry statistics", icon: "Map" },
    { n: 20, href: "/graph", title: "Knowledge Graph", purpose: "Interactive semantic relationships", icon: "Share2" },
    { n: 19, href: "/cross-sector", title: "Cross-Sector Dependencies", purpose: "Connections to other infrastructure sectors", icon: "Waypoints" },
  ]},
  { key: "industry", title: "Industry", blurb: "What the sector makes, where it happens and who takes part.", modules: [
    { n: 3, href: "/industries", title: "Chemical Manufacturing", purpose: "Manufacturing industry categories", icon: "Factory" },
    { n: 4, href: "/chemicals", title: "Chemical Encyclopedia", purpose: "Chemical substances and applications", icon: "FlaskConical" },
    { n: 5, href: "/fertilizer", title: "Fertilizer Intelligence", purpose: "Agricultural chemical industry", icon: "Sprout" },
    { n: 6, href: "/segments/petrochemicals", title: "Petrochemical Intelligence", purpose: "Petrochemical value chains", icon: "Fuel" },
    { n: 7, href: "/segments/industrial-gases", title: "Industrial Gases", purpose: "Industrial gas production and uses", icon: "Wind" },
    { n: 8, href: "/segments/specialty-chemicals", title: "Specialty Chemicals", purpose: "Specialized products and applications", icon: "Sparkles" },
    { n: 9, href: "/segments/pharmaceutical-chemicals", title: "Pharmaceutical Chemicals", purpose: "Chemical inputs for healthcare", icon: "Pill" },
    { n: 10, href: "/segments/polymers-materials", title: "Polymers and Materials", purpose: "Plastics, resins and synthetic materials", icon: "Layers" },
    { n: 11, href: "/facilities", title: "Industrial Facility Taxonomy", purpose: "Educational profiles of facility types", icon: "Building2" },
    { n: 13, href: "/organizations", title: "Corporate Ecosystem", purpose: "Public company and organization profiles", icon: "Landmark" },
  ]},
  { key: "intelligence", title: "Intelligence", blurb: "Statistics, supply chains, trade and the economy - each number with its source.", modules: [
    { n: 14, href: "/supply-chain", title: "Supply Chain Intelligence", purpose: "Industry-level value chain relationships", icon: "GitBranch" },
    { n: 15, href: "/raw-materials", title: "Raw Materials", purpose: "Resources and feedstock categories", icon: "Mountain" },
    { n: 16, href: "/statistics", title: "Production Statistics", purpose: "National production and shipment statistics", icon: "BarChart3" },
    { n: 17, href: "/trade", title: "Trade Intelligence", purpose: "Imports, exports and trade trends", icon: "Ship" },
    { n: 18, href: "/economy", title: "Economic Intelligence", purpose: "Revenue, employment and economic indicators", icon: "TrendingUp" },
    { n: 26, href: "/environment", title: "Environmental Intelligence", purpose: "Releases, waste, emissions and sustainability", icon: "Leaf" },
  ]},
  { key: "security", title: "Security and Safety", blurb: "How organisations protect people, the environment and operations.", modules: [
    { n: 21, href: "/technology", title: "Industrial Technology", purpose: "IT, OT and automation education", icon: "Cpu" },
    { n: 22, href: "/cyber", title: "Cybersecurity Intelligence", purpose: "Industrial cyber defense education", icon: "ShieldAlert" },
    { n: 23, href: "/cyber-defense", title: "Cyber Defense Center", purpose: "Defensive controls and implementation guidance", icon: "ShieldCheck" },
    { n: 24, href: "/physical-security", title: "Physical Security", purpose: "Protective security principles", icon: "Lock" },
    { n: 25, href: "/process-safety", title: "Process Safety", purpose: "Industrial accident prevention", icon: "HardHat" },
    { n: 27, href: "/incidents", title: "Incident Intelligence", purpose: "Historical safety and cyber incident lessons", icon: "History" },
    { n: 28, href: "/regulations", title: "Regulatory Intelligence", purpose: "Laws, standards and guidance", icon: "Scale" },
    { n: 29, href: "/emergency", title: "Emergency Preparedness", purpose: "Preparedness and recovery education", icon: "Siren" },
    { n: 30, href: "/resilience", title: "Resilience Intelligence", purpose: "Business and operational resilience", icon: "LifeBuoy" },
  ]},
  { key: "research", title: "Research and Simulation", blurb: "Experiment with fictional systems and follow the research.", modules: [
    { n: 31, href: "/simulation", title: "Simulation Laboratory", purpose: "Synthetic educational simulations", icon: "Activity" },
    { n: 32, href: "/research", title: "Research Intelligence", purpose: "Papers, reports and scientific developments", icon: "BookOpen" },
    { n: 33, href: "/emerging-tech", title: "Emerging Technologies", purpose: "AI, automation and future manufacturing", icon: "Rocket" },
  ]},
  { key: "learn", title: "Learn", blurb: "Courses, quizzes and things to share.", modules: [
    { n: 34, href: "/academy", title: "Learning Academy", purpose: "Interactive educational courses", icon: "GraduationCap" },
    { n: 35, href: "/reports", title: "Reports and Sharing", purpose: "Publish and export educational insights", icon: "FileText" },
  ]},
  { key: "data", title: "Data and Administration", blurb: "Where every number comes from, and how it is reviewed.", modules: [
    { n: 36, href: "/data", title: "Data and Methodology", purpose: "Dataset sources, definitions and limitations", icon: "Database" },
  ]},
];

export const EXTRA_LINKS = [
  { href: "/assistant", title: "Chemical Intelligence Assistant", purpose: "Ask questions answered from Atlas content", icon: "MessagesSquare" },
  { href: "/assessment", title: "Security Maturity Self-Assessment", purpose: "Private, voluntary organisational self-assessment", icon: "ClipboardCheck" },
];

export const ALL_MODULES: Module[] = NAV.flatMap((g) => g.modules);

export function findModule(pathname: string): { group: NavGroup; module: Module } | null {
  let best: { group: NavGroup; module: Module } | null = null;
  for (const group of NAV) for (const module of group.modules) {
    if (pathname === module.href || pathname.startsWith(module.href + "/")) {
      if (!best || module.href.length > best.module.href.length) best = { group, module };
    }
  }
  return best;
}
