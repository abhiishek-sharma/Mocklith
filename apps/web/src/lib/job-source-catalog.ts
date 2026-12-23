export const portalRefreshMinutes = {
  "Arbeitnow": 5,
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

const portalDomains: Record<IndiaJobPortal, string> = {
  Naukri: "naukri.com", Indeed: "indeed.com", Instahyre: "instahyre.com", LinkedIn: "linkedin.com",
};

export function jobPortalFromHost(hostname: string): IndiaJobPortal | undefined {
  return indiaJobPortals.find((portal) => hostname === portalDomains[portal] || hostname.endsWith(`.${portalDomains[portal]}`));
}
