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

export function indiaPortalSearchUrl(portal: IndiaJobPortal, keywords: string): string {
  switch (portal) {
    case "Naukri": {
      const role = keywords.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      return `https://www.naukri.com/${role ? `${role}-` : ""}jobs?jobAge=1`;
    }
    case "Indeed":
      return `https://in.indeed.com/jobs?${new URLSearchParams({ q: keywords, l: "India", fromage: "1" })}`;
    case "Instahyre":
      return "https://www.instahyre.com/";
    case "LinkedIn":
      return `https://www.linkedin.com/jobs/search/?${new URLSearchParams({ keywords, location: "India", f_TPR: "r86400" })}`;
  }
}
