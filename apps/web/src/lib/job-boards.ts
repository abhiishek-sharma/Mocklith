import { readFileSync, statSync } from "node:fs";
import { z } from "zod";

export const jobBoardSystems = ["greenhouse", "ashby", "lever", "workable", "smartrecruiters", "recruitee"] as const;

/** Employers whose own career pages publish a public job list, with the hiring system that serves it. */
export interface JobBoard {
  system: typeof jobBoardSystems[number];
  slug: string;
  employer: string;
  /** Refresh this board every four hours. */
  priority?: boolean;
  /** Index job facts and links without retaining the description. */
  metadataOnly?: boolean;
  /** Ask only for jobs in India, for employers with thousands of jobs elsewhere. */
  indiaOnly?: boolean;
}

// Employers that hire in India come first in each list, so their jobs load first.
const greenhouse = {
  razorpaysoftwareprivatelimited: "Razorpay", monzo: "Monzo", deliveroo: "Deliveroo",
  wikimedia: "Wikimedia Foundation", khanacademy: "Khan Academy", groww: "Groww", slice: "slice", inmobi: "InMobi",
  commerceiq: "CommerceIQ", cloudsek: "CloudSEK", sigmoid: "Sigmoid", enterpret: "Enterpret", eudia: "Eudia",
  earnin: "EarnIn", fluxon: "Fluxon", cresta: "Cresta", konovo: "Konovo", dialpad: "Dialpad", degreed: "Degreed",
  dunnhumby: "dunnhumby", doordashindia: "DoorDash India", speechify: "Speechify", okx: "OKX", capco: "Capco",
  bottomlinetechnologies: "Bottomline", endorlabs: "Endor Labs", purestorage: "Pure Storage",
  clearwater: "Clearwater", commvault: "Commvault", sonicwall: "SonicWall", particle41llc: "Particle41",
  techholding: "Tech Holding", modulrfinance: "Modulr", blenheimchalcotindia: "Blenheim Chalcot India",
  appian: "Appian", zyngacareers: "Zynga", envoyglobalinc: "Envoy Global", definian: "Definian",
  globalhealthcareexchangeinc: "GHX", agoda: "Agoda", coupang: "Coupang", harnessinc: "Harness", quince: "Quince",
  fictiv: "Fictiv", hyreo: "Hyreo", onetrust: "OneTrust", legion: "Legion", genea: "Genea",
  theeconomistgroup: "The Economist Group", ownwell: "Ownwell", zscaler: "Zscaler", braze: "Braze",
  avepoint: "AvePoint", encora10: "Encora", nebius: "Nebius", sumup: "SumUp", verkada: "Verkada",
  govtech: "GovTech Singapore", xometry: "Xometry", episodesix: "Episode Six", lucidmotors: "Lucid Motors",
  "6sense": "6sense", databricks: "Databricks", stripe: "Stripe", anthropic: "Anthropic", cloudflare: "Cloudflare",
  elastic: "Elastic", mongodb: "MongoDB", datadog: "Datadog", waymo: "Waymo", okta: "Okta", toast: "Toast",
  canonical: "Canonical", samsara: "Samsara", coreweave: "CoreWeave", brex: "Brex", coinbase: "Coinbase",
  gitlab: "GitLab", airbnb: "Airbnb", flexport: "Flexport", fivetran: "Fivetran", scaleai: "Scale AI",
  pinterest: "Pinterest", robinhood: "Robinhood", grafanalabs: "Grafana Labs", ebury: "Ebury", lyft: "Lyft",
  reddit: "Reddit", klaviyo: "Klaviyo", figma: "Figma", mozilla: "Mozilla", twilio: "Twilio", intercom: "Intercom",
  chainguard: "Chainguard", asana: "Asana", instacart: "Instacart", vercel: "Vercel", togetherai: "Together AI",
  gusto: "Gusto", mercury: "Mercury", tailscale: "Tailscale", alpaca: "Alpaca", tide: "Tide", faire: "Faire",
  humaninterest: "Human Interest", duolingo: "Duolingo", fastly: "Fastly", instawork: "Instawork", cabify: "Cabify",
  turing: "Turing", pagerduty: "PagerDuty", apolloio: "Apollo.io", hudl: "Hudl", dropbox: "Dropbox",
  mixpanel: "Mixpanel", checkr: "Checkr", coursera: "Coursera", singlestore: "SingleStore",
  daybreakhealth: "Daybreak Health", seatgeek: "SeatGeek", bitwarden: "Bitwarden", datacamp: "DataCamp",
  maymobility: "May Mobility", akidolabs: "Akido Labs", algolia: "Algolia", gigs: "Gigs", hackerrank: "HackerRank",
  godaddy: "GoDaddy", ifit: "iFit", prolific: "Prolific", colabsoftware: "CoLab", kalshi: "Kalshi",
  customerio: "Customer.io", generalassembly: "General Assembly", nearform: "Nearform", discord: "Discord",
  odeko: "Odeko", honeycomb: "Honeycomb", udacity: "Udacity", mesh: "Mesh", fleetio: "Fleetio",
  fingerprint: "Fingerprint", assemblyai: "AssemblyAI", coast: "Coast", thrivemarket: "Thrive Market",
  xendit: "Xendit", qventus: "Qventus", goatgroup: "GOAT Group", dashlane: "Dashlane", equalexperts: "Equal Experts",
  circleci: "CircleCI", pelago: "Pelago", doximity: "Doximity", momentic: "Momentic", prodigal: "Prodigal",
  cockroachlabs: "Cockroach Labs", givecampus: "GiveCampus", stitchfix: "Stitch Fix", brave: "Brave",
  consensys: "Consensys", planetscale: "PlanetScale", appinio: "Appinio", bitmovin: "Bitmovin",
  mattermost: "Mattermost", observeai: "Observe.AI", recidiviz: "Recidiviz", veriff: "Veriff", karat: "Karat",
  labelbox: "Labelbox", muckrack: "Muck Rack", saltsecurity: "Salt Security", scandit: "Scandit",
  securityscorecard: "SecurityScorecard", airtable: "Airtable", prospa: "Prospa", zerocater: "Zerocater",
  platformsh: "Platform.sh", aestudio: "AE Studio", locusrobotics: "Locus Robotics", novacredit: "Nova Credit",
  roofr: "Roofr", calendly: "Calendly", diligent: "Diligent", octopusdeploy: "Octopus Deploy",
  openzeppelin: "OpenZeppelin", submittable: "Submittable", upwork: "Upwork", ghost: "Ghost", lob: "Lob",
  warp: "Warp",
};

const ashby = {
  sarvam: "Sarvam AI", baseten: "Baseten", mercor: "Mercor", perplexity: "Perplexity", pinecone: "Pinecone",
  sierra: "Sierra", outmarket: "Outmarket AI", secfix: "Secfix", finvest: "Finvest", andercore: "Andercore",
  oscilar: "Oscilar", ciroos: "Ciroos", uptimeai: "UptimeAI", smallest: "Smallest AI", headout: "Headout",
  bolna: "Bolna AI", metaforms: "Metaforms", uipath: "UiPath", gainsight: "Gainsight", weave: "Weave",
  Commure: "Commure", Certa: "Certa", Aspora: "Aspora", "level-ai": "Level AI", "Meraki-Labs": "Meraki Labs",
  "pramaana-labs": "Pramaana Labs", openai: "OpenAI", snowflake: "Snowflake", legora: "Legora",
  clickhouse: "ClickHouse", ramp: "Ramp", notion: "Notion", plaid: "Plaid", alan: "Alan", lightspeedhq: "Lightspeed",
  elevenlabs: "ElevenLabs", cerebras: "Cerebras", cohere: "Cohere", "trm-labs": "TRM Labs", langchain: "LangChain",
  headway: "Headway", lambda: "Lambda", temporal: "Temporal", "1password": "1Password", vanta: "Vanta",
  supabase: "Supabase", truelogic: "Truelogic", exa: "Exa", deepgram: "Deepgram", instructure: "Instructure",
  amplitude: "Amplitude", benchling: "Benchling", docker: "Docker", tailor: "Tailor", campfire: "Campfire",
  clickup: "ClickUp", twenty: "Twenty", stepful: "Stepful", voize: "Voize", modal: "Modal", afterquery: "AfterQuery",
  roboflow: "Roboflow", sardine: "Sardine", sentry: "Sentry", adaptyv: "Adaptyv", confido: "Confido",
  encord: "Encord", harperinsure: "Harper", juicebox: "Juicebox", reducto: "Reducto", render: "Render", snyk: "Snyk",
  clipboard: "Clipboard", mapbox: "Mapbox", taktile: "Taktile", pleo: "Pleo", eightsleep: "Eight Sleep",
  fieldguide: "Fieldguide", moss: "Moss", plane: "Plane", linear: "Linear", outset: "Outset", onebrief: "Onebrief",
  skydropx: "SkydropX", speak: "Speak", replit: "Replit", candidhealth: "Candid Health", nerdwallet: "NerdWallet",
  tremendous: "Tremendous", vetcove: "Vetcove", toku: "Toku", workos: "WorkOS", openrouter: "OpenRouter",
  pylon: "Pylon", permitflow: "PermitFlow", shepherd: "Shepherd", goteleport: "Teleport", webflow: "Webflow",
  anyscale: "Anyscale", curri: "Curri", firecrawl: "Firecrawl", aiprise: "AiPrise", airgarage: "AirGarage",
  broccoli: "Broccoli AI", nash: "Nash", "gecko-robotics": "Gecko Robotics", lemfi: "LemFi", tennr: "Tennr",
  virtahealth: "Virta Health", conveo: "Conveo", claimsorted: "ClaimSorted", padlet: "Padlet",
  "retell-ai": "Retell AI", alchemy: "Alchemy", astronomer: "Astronomer", substack: "Substack",
  "sygaldry-technologies": "Sygaldry Technologies", tavus: "Tavus", blacksmith: "Blacksmith", kombo: "Kombo",
  meridianlink: "MeridianLink", quindar: "Quindar", rescale: "Rescale", solveintelligence: "Solve Intelligence",
  "turion-space": "Turion Space", "david-ai": "David AI", kastle: "Kastle", metriport: "Metriport",
  middesk: "Middesk", phonely: "Phonely", thndr: "Thndr", runtrellis: "Trellis AI", uplane: "Uplane",
  bland: "Bland AI", "codes-health": "Codes Health", greptile: "Greptile", litellm: "LiteLLM", mach9: "Mach9",
  "odys-aviation": "Odys Aviation", reacher: "Reacher", classdojo: "ClassDojo", firstwork: "FirstWork",
  airbyte: "Airbyte", "charge-robotics": "Charge Robotics", mintlify: "Mintlify", numeral: "Numeral",
  pointone: "PointOne", resend: "Resend", salient: "Salient", telli: "Telli", "topline-pro": "Topline Pro",
  triomics: "Triomics", bree: "Bree", eloquentai: "Eloquent AI", miro: "Miro", morpho: "Morpho", percona: "Percona",
  relling: "Relling", signoz: "SigNoz", ziina: "Ziina", abacum: "Abacum", avoca: "Avoca", gumloop: "Gumloop",
  infisical: "Infisical", lucis: "Lucis", novig: "Novig", searchapi: "SearchApi", spade: "Spade",
};

const lever = {
  meesho: "Meesho", paytm: "Paytm", paytmpayments: "Paytm Payments Services", hevodata: "Hevo Data",
  Sprinto: "Sprinto", mindtickle: "Mindtickle", safe: "Safe Security", zimperium: "Zimperium",
  jumpcloud: "JumpCloud", merklescience: "Merkle Science", acceldata: "Acceldata", drivetrain: "Drivetrain",
  shyftlabs: "ShyftLabs", weekdayworks: "Weekday", thinkahead: "AHEAD", coupa: "Coupa",
  endpointclinical: "Endpoint Clinical", perforce: "Perforce", lingarogroup: "Lingaro",
  aeratechnology: "Aera Technology", gohighlevel: "HighLevel", kobie: "Kobie Marketing", greenlight: "Greenlight",
  cyderes: "Cyderes", moonpay: "MoonPay", ion: "ION Group", rws: "RWS", megaport: "Megaport", aeva: "Aeva",
  xsolla: "Xsolla", ninjavan: "Ninja Van", lalamove: "Lalamove", sonarsource: "Sonar", kpler: "Kpler",
  ciandt: "CI&T", crypto: "Crypto.com", insiderone: "Insider One", pigment: "Pigment", "brillio-2": "Brillio",
  "smart-working-solutions": "Smart Working Solutions", "cscgeneration-2": "CSC Generation", veeva: "Veeva Systems",
  palantir: "Palantir", spotify: "Spotify", extremenetworks: "Extreme Networks", tryjeeves: "Jeeves",
  sysdig: "Sysdig", bounteous: "Bounteous", toptal: "Toptal", bluecatnetworks: "BlueCat Networks", heetch: "Heetch",
  captivateiq: "CaptivateIQ", netomi: "Netomi", fampay: "FamPay", gridware: "Gridware", snappr: "Snappr",
  verygoodsecurity: "VGS", appen: "Appen", h1: "H1", superside: "Superside",
  canarytechnologies: "Canary Technologies", multiplylabs: "Multiply Labs", pyka: "Pyka", mytos: "Mytos",
  prosper: "Prosper", sonatype: "Sonatype", bazaarvoice: "Bazaarvoice", tovala: "Tovala",
  activecampaign: "ActiveCampaign", britecore: "BriteCore", emilabs: "Emi Labs", mashgin: "Mashgin", neon: "Neon",
  "90seconds": "90 Seconds", logrocket: "LogRocket", maverickx: "MaverickX", teamsnap: "TeamSnap", doola: "Doola",
};

const workable = {
  cloudfactory: "CloudFactory", exus: "EXUS", lucidya: "Lucidya", quantumloopai: "QuantumLoopAI", crewai: "CrewAI",
  xenon7: "Xenon7", mediaradar: "MediaRadar", vestd: "Vestd", pricelabs: "PriceLabs", apna: "Apna",
  quanticate: "Quanticate", maxwellenergy: "Maxwell Energy", virallens: "Virallens", tecsys: "Tecsys",
  advantmed: "Advantmed", ajaia: "Ajaia", "prox-works": "Proximity Works", "weekday-1": "Weekday AI",
  "zenara-health": "Zenara Health", "lokal-app": "Lokal", "tentworks-interactive": "Tentworks Interactive",
  "astrome-technologies": "Astrome Technologies", "gsstech-group": "GSSTech Group", "2070health": "2070 Health",
  seeq: "Seeq", povio: "Povio", airhelp: "AirHelp",
};

const smartRecruiters = {
  Freshworks: "Freshworks", Version1: "Version 1", Eurofins: "Eurofins", jitterbit: "Jitterbit",
  Miratech1: "Miratech", Nexthink: "Nexthink", MirafraTechnology: "Mirafra Technologies", KITSPvtLtd: "KITS",
  SWIGGY: "Swiggy",
};

const smartRecruitersIndia = {
  BoschGroup: "Bosch", WesternDigital: "Western Digital", Intuit2: "Intuit", visa: "Visa", servicenow: "ServiceNow",
  renesaselectronics: "Renesas", SopraSteria1: "Sopra Steria", hitachisolutions: "Hitachi Solutions",
  deliveryhero: "Delivery Hero", Devoteam: "Devoteam", Socotec: "Socotec", sgs: "SGS", alten: "Alten",
  AECOM2: "AECOM", turnertownsend: "Turner & Townsend", wabtec: "Wabtec", egisgroup: "Egis", ramboll3: "Ramboll",
};

const list = (system: JobBoard["system"], boards: Record<string, string>, indiaOnly?: boolean): JobBoard[] =>
  Object.entries(boards).map(([slug, employer]) => ({ system, slug, employer, ...(indiaOnly && { indiaOnly }) }));

// Employer-provided Recruitee careers feeds are configured by their public subdomain.
const defaultRecruitee: Record<string, string> = { jumpseller: "Jumpseller", make: "Make", aidigital: "AI Digital", epilot: "epilot" };
const recruitee = [...new Set((process.env.MOCKLITH_RECRUITEE_BOARDS ?? Object.keys(defaultRecruitee).join(",")).split(",").map((slug) => slug.trim().toLowerCase()))]
  .filter((slug) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug))
  .slice(0, 50)
  .map((slug): JobBoard => ({ system: "recruitee", slug, employer: defaultRecruitee[slug] ?? slug }));

export const jobBoards: JobBoard[] = [
  ...list("greenhouse", greenhouse), ...list("ashby", ashby), ...list("lever", lever), ...list("workable", workable),
  ...recruitee, ...list("smartrecruiters", smartRecruiters), ...list("smartrecruiters", smartRecruitersIndia, true),
];

const priorityBoards = new Set([
  "ashby:sarvam", "ashby:smallest", "ashby:bolna", "ashby:metaforms", "ashby:level-ai",
  "ashby:uptimeai", "lever:drivetrain", "lever:shyftlabs", "workable:lokal-app",
]);

const registrySchema = z.array(z.strictObject({
  system: z.enum(jobBoardSystems),
  slug: z.string().regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9_-]{0,98}[a-zA-Z0-9])?$/),
  employer: z.string().trim().min(1).max(200),
  priority: z.boolean().optional(),
  metadataOnly: z.boolean().optional(),
  indiaOnly: z.boolean().optional(),
}).superRefine(({ system, slug, indiaOnly }, context) => {
  if (system === "recruitee" && !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug)) {
    context.addIssue({ code: "custom", path: ["slug"], message: "Use a lowercase Recruitee subdomain" });
  }
  if (indiaOnly && system !== "smartrecruiters") {
    context.addIssue({ code: "custom", path: ["indiaOnly"], message: "Only SmartRecruiters supports this feed setting" });
  }
})).max(30_000);

export const boardKey = ({ system, slug }: JobBoard) => `${system}:${slug.toLowerCase()}`;

export function mergeEmployerRegistry(entries: unknown, builtIn = jobBoards): JobBoard[] {
  const boards = new Map(builtIn.map((board) => {
    const key = boardKey(board);
    return [key, priorityBoards.has(key) ? { ...board, priority: true } : board];
  }));
  const imported = new Set<string>();
  for (const board of registrySchema.parse(entries)) {
    const key = boardKey(board);
    if (imported.has(key)) throw new Error(`Duplicate employer board: ${key}`);
    imported.add(key);
    boards.set(key, { ...boards.get(key), ...board });
  }
  return [...boards.values()];
}

export function loadEmployerRegistry(path = process.env.MOCKLITH_EMPLOYER_REGISTRY): JobBoard[] {
  if (!path) return mergeEmployerRegistry([]);
  try {
    if (statSync(path).size > 10_000_000) throw new Error("Registry exceeds 10 MB");
    return mergeEmployerRegistry(JSON.parse(readFileSync(path, "utf8")));
  } catch (error) {
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      throw new Error(`Invalid employer registry ${path}: ${issue.path.join(".")} ${issue.message}`, { cause: error });
    }
    throw new Error(`Could not load employer registry ${path}: ${(error as Error).message}`, { cause: error });
  }
}
