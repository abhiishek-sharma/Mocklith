import { afterEach, expect, it, vi } from "vitest";
import { workplaceEvidence, type Preferences } from "./matching";
import { screenListing, screenBatch, finalDecision } from "./screening";
import type { JobPosting } from "../job-search";

const prefs: Preferences = { roles: ["science"], years:3, locations:["Noida"], country:"India", sources:["Career pages"],
  remote:true, keywords:[], screen:{workRights:"authorized",minimum:0,currency:"INR",fullTime:true,skills:["Python","SQL"]} };
const job: JobPosting = { id:"one", title:"Data Scientist", board:"Example", minimumYears:2, annualSalaries:[],
  locations:["Noida, India"], workplaceType:"Hybrid", applyUrl:"", jobUrl:"",
  description:"Full-time role. Develop customer analytics using Python and SQL. Build tools to forecast account growth in the next quarter. Design reproducible tests and explain findings clearly to other members of the product team." };
afterEach(() => {vi.unstubAllGlobals();vi.unstubAllEnvs();});

it("never lets high model scores override missing evidence or ineligibility", () => {
  expect(finalDecision(screenListing(job,prefs),.94).status).toBe("candidate");
  expect(finalDecision(screenListing(job,prefs),.89).status).toBe("review");
  for (const patch of [{minimumYears:6},{locations:["New York"]},{workplaceType:"Remote",remoteEligibility:{countries:["US"],worldwide:false,excludes:[]}},
      {title:"Contractor Data Scientist"},{title:"Sales Director"}]) {
    expect(finalDecision(screenListing({...job,...patch},prefs),1).status).toBe("skip");
  }
  for (const patch of [{minimumYears:null},{description:""},{requiredSkills:["R"]}]) {
    expect(finalDecision(screenListing({...job,...patch},prefs),1).status).toBe("review");
  }
});

it("checks sponsorship, salary currency and bounds", () => {
  const visa: Preferences = {...prefs, screen:{...prefs.screen!,workRights:"sponsorship"}};
  expect(finalDecision(screenListing(job,visa),1).status).toBe("review");
  expect(finalDecision(screenListing({...job,description:job.description+" No visa sponsorship."},visa),1).status).toBe("skip");
  const pay={...prefs,screen:{...prefs.screen!,minimum:800000}};
  const listing={...job, annualSalaries:[{currency:"INR",minimum:500000,maximum:700000}]};
  expect(finalDecision(screenListing(listing,pay),1).status).toBe("skip");
  expect(finalDecision(screenListing(job,pay),1).status).toBe("review");
});

it("does not send rejected roles or the raw description, and fails closed on malformed or partial results", async () => {
  vi.stubEnv("MOCKLITH_FIT_TOKEN","test");vi.stubEnv("MOCKLITH_FIT_URL","http://localhost:8090");
  const mock=vi.fn().mockResolvedValueOnce(Response.json({scores:[.97]}))
    .mockResolvedValueOnce(Response.json({scores:[.97,.98]}))
    .mockResolvedValueOnce(Response.json({scores:[2,.95]}));
  vi.stubGlobal("fetch",mock);
  expect((await screenBatch([job,{...job,minimumYears:8}],prefs)).map(r=>r.status)).toEqual(["candidate","skip"]);
  const body=JSON.parse(mock.mock.calls[0][1].body);
  expect(body.pairs).toHaveLength(1);
  expect(body.pairs[0].document).not.toContain("Full-time role.");
  expect((await screenBatch(Array.from({length:9}, (_,i)=>({...job,title:"Data Scientist "+i})),prefs)).every(r=>r.status==="review")).toBe(true);
});

it("keeps ambiguous experience, duties and transferable skills available to the model", () => {
  const listing = { ...job, title:"Senior Data Scientist", minimumYears:null, workplaceType:"",
    description:"Build REST APIs that serve our ranking model.", skills:["REST APIs"] };
  const pair=screenListing(listing,{...prefs,screen:{...prefs.screen!,fullTime:false,skills:["FastAPI","SQL"]}});
  expect(pair).toMatchObject({shared:0,document:expect.stringContaining("Build REST APIs")});
  const result=finalDecision(pair,.99);
  expect(result.status).toBe("review");
  expect(result.reason).toContain("Priority review");
  expect(result.reason).toContain("seniority");
  expect(result.reason).not.toContain("work mode");
  expect(result.reason).toContain("transferable skills");
  const junior=screenListing({...job,title:"Junior Data Scientist",minimumYears:null},prefs);
  expect(finalDecision(junior,.99).status).toBe("candidate");
  expect(finalDecision(screenListing({...job,minimumYears:null,description:job.description+" Requires 8 years of experience."},prefs),1).status).toBe("skip");
});

it("uses explicit workplace phrases and only needs a mode for restrictive preferences", () => {
  const local={...job,workplaceType:""};
  expect(finalDecision(screenListing(local,prefs),.96).status).toBe("candidate");
  expect(finalDecision(screenListing(local,{...prefs,remote:false}),.96).status).toBe("review");
  expect(finalDecision(screenListing({...local,description:local.description+" Remote work only in the UK."},prefs),.96).status).toBe("review");
  expect(workplaceEvidence({...local,description:"Noida, India (On-site)"}).workplaceType).toBe("On-site");
  expect(workplaceEvidence({...local,description:"Develop hybrid AI systems for remote sensing."}).workplaceType).toBe("");
  expect(workplaceEvidence({...local,description:"Work mode: Hybrid."}).workplaceType).toBe("Hybrid");
  expect(finalDecision(screenListing(local,{...prefs,locations:[]}),.99).status).toBe("skip");
});

it("flags unverified degrees and mandatory sections even for excellent semantic matches", () => {
  const ranked=(extra:string) => finalDecision(screenListing({...job,description:job.description+"\n"+extra},prefs),.99);
  expect(ranked("Ph.D. in computer science required.").status).toBe("review");
  expect(ranked("Mandatory/requires Skills :\nPlatform engineering").status).toBe("review");
  expect(ranked("Doctorate preferred.").status).toBe("candidate");
});

it("recognizes a teacher’s stated skills in duties and keeps unrelated mentions out", () => {
  const teacher: Preferences = { ...prefs, country: "Canada", locations: ["Toronto"], roles: [], keywords: ["Teacher"], years: 8,
    screen: { ...prefs.screen!, currency: "CAD", skills: ["Lesson planning", "Classroom management"] } };
  const listing = { ...job, title: "Teacher", locations: ["Toronto, Canada"], minimumYears: 5,
    description: "Responsibilities\nLead lesson planning and classroom management for primary school pupils." };
  expect(screenListing(listing, teacher)).toMatchObject({ shared: 0.4 });
  expect(screenListing({ ...listing, description: "Lead lesson planning for primary school pupils. Benefits include classroom management training." }, teacher))
    .toMatchObject({ shared: 0.2 });
  expect(finalDecision(screenListing(listing, { ...teacher, years: 2 }), 1).status).toBe("skip");
});

it("blocks experience conflicts even on highly ranked listings with stale metadata", () => {
  const stale = { ...job, title: "Data Scientist – 6 years of experience" };
  expect(finalDecision(screenListing(stale, prefs), 1).status).toBe("skip");
  const ambiguous = { ...job, description: job.description + " 5+ yrs in Python preferred." };
  expect(finalDecision(screenListing(ambiguous, prefs), 1).status).toBe("review");
});

it("keeps locally listed remote roles for review without overriding exclusions", () => {
  const remote = {...job, workplaceType:"Remote"};
  expect(finalDecision(screenListing(remote, prefs), 1)).toMatchObject({
    status:"review", reason:expect.stringContaining("remote eligibility"),
  });
  for (const remoteEligibility of [{worldwide:false,countries:[],excludes:["IN"]},
    {worldwide:false,countries:["GB"],excludes:[]}]) {
    expect(finalDecision(screenListing({...remote,remoteEligibility},prefs),1).status).toBe("skip");
  }
  expect(finalDecision(screenListing({...remote,locations:["London, UK"]},prefs),1).status).toBe("skip");
});

it("recognizes alternate QA titles while retaining the experience gate", () => {
  const search = {...prefs,roles:["qa"]};
  for (const title of ["Quality Assurance Engineer", "Automation QA", "Software Development Engineer in Test", "QA Automation Specialist"]) {
    const role = {...job,title};
    expect(screenListing(role,search)).toHaveProperty("profile");
    expect(finalDecision(screenListing({...role,minimumYears:5},search),1).status).toBe("skip");
  }
  expect(finalDecision(screenListing({...job,title:"Quality Control Manager"},search),1).status).toBe("skip");
});

it("holds missing proficiency, seniority and mandatory blocks even at maximum relevance", () => {
  const verdict = (text:string) => finalDecision(screenListing({...job,description:job.description+"\n"+text},prefs),1);
  for (const text of ["Strong proficiency in Azure.", "Level: Senior Data Scientist", "Must-Have Requirements",
    "Required Technical Skills", "Required Skills & Experience", "Strong proficiency in Adobe Creative Suite."]) {
    expect(verdict(text).status,text).toBe("review");
  }
  expect(verdict("Strong proficiency in Python or Scala.").status).toBe("candidate");
  expect(verdict("Strong proficiency in Azure is preferred.").status).toBe("candidate");
});

it("does not infer specialist or compound requirements from related tools", () => {
  for (const line of ["Experience with microservices-based architecture and modern cloud-based architecture is essential.",
    "Strong proficiency in SQL and Java or Scala."]) {
    const result = screenListing({...job,description:job.description+"\n"+line},prefs);
    expect(finalDecision(result,.99).status).toBe("review");
  }
});

it("reuses identical scoring inputs but never shares eligibility between reposts", async () => {
  vi.stubEnv("MOCKLITH_FIT_TOKEN","test"); vi.stubEnv("MOCKLITH_FIT_URL","http://localhost:8090");
  const mock = vi.fn().mockResolvedValue(Response.json({scores:[.95]}));
  vi.stubGlobal("fetch",mock);
  const roles = [job, {...job, id:"two",requiredSkills:["Scala"]}, {...job, id:"three",minimumYears:7}];
  expect((await screenBatch(roles,prefs)).map(r=>r.status)).toEqual(["candidate","review","skip"]);
  expect(JSON.parse(mock.mock.calls[0][1].body).pairs).toHaveLength(1);
});

it("scores distinct job pairs in order within the per-request budget", async () => {
  vi.stubEnv("MOCKLITH_FIT_TOKEN", "test");
  vi.stubEnv("MOCKLITH_FIT_URL", "http://localhost:8090");
  const mock = vi.fn()
    .mockResolvedValueOnce(Response.json({scores:[.95, .1]}))
    .mockResolvedValueOnce(Response.json({scores:[.2, .95]}))
    .mockResolvedValueOnce(Response.json({scores:[.96]}));
  vi.stubGlobal("fetch", mock);
  const jobs = Array.from({length:5}, (_,i) => ({...job, title:"Data Scientist "+i}));
  const results = await screenBatch(jobs, prefs);
  expect(mock.mock.calls.map(call => JSON.parse(call[1].body).pairs.length)).toEqual([2,2,1]);
  expect(results.map(row => row.status)).toEqual(["candidate","review","review","candidate","candidate"]);
});

it("polls a private handle without sending candidate data again", async () => {
  vi.stubEnv("MOCKLITH_FIT_TOKEN","test");
  vi.stubEnv("MOCKLITH_FIT_URL","http://localhost:8090");
  const ticket = "a".repeat(32);
  const mock = vi.fn()
    .mockResolvedValueOnce(Response.json({ticket}, {status:202}))
    .mockResolvedValueOnce(Response.json({ticket}, {status:202}))
    .mockResolvedValueOnce(Response.json({scores:[.96]}));
  vi.stubGlobal("fetch", mock);
  expect((await screenBatch([job],prefs))[0].status).toBe("candidate");
  expect(mock).toHaveBeenCalledTimes(3);
  for (const [url,options] of mock.mock.calls.slice(1)) {
    expect(url.href).toBe("http://localhost:8090/application-fit/status");
    expect(JSON.parse(options.body)).toEqual({ticket});
  }
});

it("prioritizes clear roles and keeps only verified batches during an outage", async () => {
  vi.stubEnv("MOCKLITH_FIT_TOKEN","test");
  vi.stubEnv("MOCKLITH_FIT_URL","http://localhost:8090");
  const mock = vi.fn()
    .mockResolvedValueOnce(Response.json({scores:[.98,.92]}))
    .mockResolvedValueOnce(Response.json({}, {status:503}));
  vi.stubGlobal("fetch", mock);
  const jobs = [{...job,title:"Data Scientist 1",requiredSkills:["R"]},job,
    {...job,title:"Data Scientist 2"},{...job,minimumYears:10}];
  const rows = await screenBatch(jobs,prefs);
  expect(rows.map(r=>r.status)).toEqual(["review","candidate","candidate","skip"]);
  expect(rows[0].reason).toContain("unavailable");
  expect(JSON.parse(mock.mock.calls[0][1].body).pairs[0].document).not.toContain("Scientist 1");
});

it("rejects a changed ticket and cancels only the original", async () => {
  vi.stubEnv("MOCKLITH_FIT_TOKEN","test");
  vi.stubEnv("MOCKLITH_FIT_URL","http://localhost:8090");
  const ticket = "b".repeat(32);
  const mock = vi.fn().mockResolvedValueOnce(Response.json({ticket}, {status:202}))
    .mockResolvedValueOnce(Response.json({ticket:"c".repeat(32)}, {status:202}))
    .mockResolvedValueOnce(Response.json({closed:true}));
  vi.stubGlobal("fetch", mock);
  expect((await screenBatch([job],prefs))[0].status).toBe("review");
  expect(JSON.parse(mock.mock.calls[2][1].body)).toEqual({ticket,cancel:true});
});
