export const portalRefreshMinutes = {
  "Arbeitnow": 5,
  "Hacker News": 60,
  "HN Who is hiring": 360,
  "Jobicy": 60,
  "Himalayas": 60,
  "Remote OK": 5,
  "We Work Remotely": 5,
  "Working Nomads": 5,
  "Remotive": 360,
  "Youth4work": 5,
  "Google Jobs": 60,
  "LinkedIn": 60,
  "Jooble India": 60,
  "JSearch": 60,
} as const;

export type JobPortal = keyof typeof portalRefreshMinutes;

export const indiaJobPortals = ["Naukri", "Indeed", "Instahyre", "LinkedIn"] as const;
export type IndiaJobPortal = typeof indiaJobPortals[number];

// Optional per-publisher searches are user-selected. Do not fan out routine
// job board searches or alerts to every publisher and increase API usage.
export const extraPublishers = ["LinkedIn", "Indeed", "Foundit", "TimesJobs", "Wellfound", "Cutshort", "Shine", "Internshala", "Y Combinator"] as const;
export type ExtraPublisher = typeof extraPublishers[number];
export type SearchPublisher = IndiaJobPortal | ExtraPublisher;
const portalDomains: Record<SearchPublisher, string> = {
  Foundit: "foundit.in", TimesJobs: "timesjobs.com", Wellfound: "wellfound.com", Cutshort: "cutshort.io",
  Shine: "shine.com", Internshala: "internshala.com", "Y Combinator": "ycombinator.com",
  Naukri: "naukri.com", Indeed: "indeed.com", Instahyre: "instahyre.com", LinkedIn: "linkedin.com",
};

const publishers = Object.keys(portalDomains) as SearchPublisher[];
export function jobPortalFromHost(hostname: string): SearchPublisher | undefined {
  if (hostname === "news.ycombinator.com") return;
  if (hostname === "workatastartup.com" || hostname === "www.workatastartup.com") return "Y Combinator";
  return publishers.find((portal) => hostname === portalDomains[portal] || hostname.endsWith(`.${portalDomains[portal]}`));
}
