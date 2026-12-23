/** Headline questions are fixed, so a shared link never carries text someone typed. */
export type BriefQuestion = { id: string; question: string; metrics: string[]; caveat: string; formula?: string };
const k = (metric: string, entity: string, period: string) => `${metric}~${entity}~${period}`;
export const QUESTIONS: BriefQuestion[] = [
  { id: "how-many-governments", question: "How many governments serve this place?", metrics: [k("government-units", "government:all", "2022"), k("government-units", "government:school-district", "2022"), k("government-units", "government:special-district", "2022")], caveat: "The count excludes Tribal governments and does not show how large a government is. The parts overlap with the total: do not add them to it." },
  { id: "public-workforce", question: "How many people work for state and local government here?", metrics: [k("public-employment-fte", "state-local:total", "2023"), k("public-employment-headcount", "state-local:total", "2023"), k("resident-population", "population:resident", "2023")], caveat: "Full-time equivalents and headcount are different measures. A staffing ratio does not measure quality.", formula: "Full-time equivalents per 1,000 residents = 1,000 × FTE ÷ residents" },
  { id: "state-local-spending", question: "What do state and local governments spend on services here?", metrics: [k("state-local-expenditure", "state-local:direct-general", "2022"), k("state-local-expenditure", "state-local:education", "2022"), k("resident-population", "population:resident", "2022")], caveat: "Spending differs with prices, needs and which services are public. Higher spending does not prove better service." },
  { id: "school-students", question: "How many students do public schools serve here?", metrics: [k("public-school-enrollment", "students:public-k12", "2024"), k("resident-population", "population:resident", "2024")], caveat: "A fall enrollment count. It does not count schools or districts." },
  { id: "federal-awards", question: "How much federal contract and grant money was promised here?", metrics: [k("federal-award-obligations", "award:contracts", "2025"), k("federal-award-obligations", "award:grants", "2025")], caveat: "Obligations are promises, not payments. Place of performance may differ from where the recipient is based." },
  { id: "election-administration", question: "How large was election administration here in 2024?", metrics: [k("election-registered-voters", "eavs:a1a", "2024"), k("election-voters-participating", "eavs:f1a", "2024"), k("election-polling-places", "eavs:d2a", "2024")], caveat: "Self-reported administrative totals. They are not results and say nothing about any voter or place." },
];
export type BriefMetric = { metric: string; entity: string; period: string };
export const parseKey = (x: string): BriefMetric | null => { const m = /^([a-z0-9-]{2,60})~([a-z0-9:-]{2,80})~(\d{4})$/.exec(x); return m ? { metric: m[1], entity: m[2], period: m[3] } : null; };
/** Only a known question id, known figures of that question and a place code (US or a two-digit state code) are read from a link. */
export function readBrief(q: { question?: string; place?: string; figures?: string }) {
  const question = QUESTIONS.find((x) => x.id === q.question) ?? QUESTIONS[0];
  const place = /^(US|\d{2})$/.test(q.place ?? "") ? q.place! : "US";
  const picked = (q.figures ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= question.metrics.length);
  const figures = picked.length ? [...new Set(picked)].sort() : question.metrics.map((_, i) => i + 1);
  return { question, place, figures };
}
export const briefPath = (id: string, place: string, figures: number[], total: number) => `/reports/brief?question=${id}&place=${place}${figures.length === total ? "" : `&figures=${figures.join(",")}`}`;
