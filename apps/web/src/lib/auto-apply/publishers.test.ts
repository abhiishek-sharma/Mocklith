// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { extraPublishers } from "../job-source-catalog";
import { POST } from "../../app/api/jobs/auto-apply/route";

vi.mock("playwright-core", () => ({ chromium: {} }));
vi.mock("@/lib/employer-jobs", () => ({ getEmployerJobs: vi.fn() }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("checks publisher domains, reuses lookups, and limits automation to supported direct forms", async () => {
  const owner = randomUUID();
  vi.stubEnv("MOCKLITH_LOCAL_BROWSER", "1");
  vi.stubEnv("JSEARCH_API_KEY", "fixture");
  const domains = ["linkedin.com","in.indeed.com","foundit.in","timesjobs.com","wellfound.com","cutshort.io","shine.com","internshala.com","ycombinator.com"];
  const lookup = vi.fn(async (url: string) => {
    const site = new URL(url).searchParams.get("query")!.split(" via ")[1];
    const index = extraPublishers.findIndex(name => name === site);
    const listing = { job_title: "Data Scientist", employer_name: "Example", job_location: "Noida, India",
      job_apply_link: "https://" + domains[index] + "/jobs/1234",
      apply_options: [{apply_link: "https://apply.workable.com/company/j/123ABC/", is_direct: index < 2}] };
    return Response.json({status:"OK",data:{jobs:[listing, {...listing,job_apply_link: "https://" + domains[index] + ".example/jobs/1234"}]}});
  });
  vi.stubGlobal("fetch", lookup);
  async function call(command: object) {
    const data = new FormData();
    data.set("request", JSON.stringify(command));
    const request = new Request("http://localhost/api/jobs/auto-apply", {method:"POST",body:data,
      headers:{host:"localhost",origin:"http://localhost","sec-fetch-site":"same-origin","x-mocklith-apply":owner}});
    request.headers.set("content-length", String((await request.clone().arrayBuffer()).byteLength));
    return (await POST(request)).json();
  }
  const command = { action: "preview", authorized:true, prefs:{sources:[], publishers:extraPublishers, roles:["science"],
    keywords:["Data Scientist"], locations:["Noida"], country:"India", years:3, remote:true} };
  expect(await call({action:"capabilities"})).toEqual({jsearch:true});
  const first = await call(command);
  expect(first.matches).toHaveLength(1);
  expect(first.matches[0].job.applyUrl).toBe("https://apply.workable.com/company/j/123ABC/apply/");
  expect(first.manual).toHaveLength(7);
  expect(first.manual.map((job: {platform:string}) => job.platform)).toEqual(extraPublishers.slice(2));
  await call(command);
  expect(lookup).toHaveBeenCalledTimes(9);
  await call({action:"disconnect"});
});

it("issues batch tokens only to passing screened roles, and expires prior selections", async () => {
  const {getEmployerJobs} = await import("@/lib/employer-jobs");
  const owner=randomUUID();
  vi.stubEnv("MOCKLITH_LOCAL_BROWSER","1");
  vi.stubEnv("MOCKLITH_FIT_URL","http://localhost:8090");
  vi.stubEnv("MOCKLITH_FIT_TOKEN","local-test");
  const url="https://apply.workable.com/company/j/123ABC/apply/";
  const description="Full-time position. Develop customer analytics using Python and SQL. Build tools to forecast account growth in the next quarter. Design reproducible tests and explain findings clearly to other members of the product team.";
  const job={id:url,jobUrl:url,applyUrl:url,board:"Example",title:"Data Scientist",description,minimumYears:2,workplaceType:"Hybrid",locations:["Noida, India"],annualSalaries:[]};
  vi.mocked(getEmployerJobs).mockResolvedValue({jobs:[job,{...job,id:url+"2",applyUrl:url.replace("123ABC","123ABD"),description:""}],total:2,read:2,loading:false});
  const score=vi.fn().mockResolvedValueOnce(Response.json({scores:[.97]})).mockResolvedValueOnce(Response.json({}, {status:503}));
  vi.stubGlobal("fetch",score);
  const call=async (command:object) => {
    const data=new FormData();
    data.set("request",JSON.stringify(command));
    const req=new Request("http://localhost/api/jobs/auto-apply",{method:"POST",body:data,
      headers:{host:"localhost",origin:"http://localhost","sec-fetch-site":"same-origin","x-mocklith-apply":owner}});
    req.headers.set("content-length",String((await req.clone().arrayBuffer()).byteLength));
    return POST(req);
  };
  const command={action:"preview",authorized:true,prefs:{sources:["Career pages"],roles:["science"],keywords:[],locations:["Noida"],country:"India",years:3,remote:true,
    screen:{skills:["Python","SQL"],workRights:"authorized",minimum:0,currency:"INR",fullTime:true}}};
  const first=await (await call(command)).json();
  expect(first.matches).toHaveLength(1);
  expect(first.screened).toHaveLength(1);
  expect(first.screened[0].token).toBeUndefined();
  const fallback=await (await call(command)).json();
  expect(fallback.matches).toEqual([]);
  expect(fallback.screened).toHaveLength(2);
  expect((await call({action:"apply",token:first.matches[0].token,confirmed:true})).status).toBe(409);
  await call({action:"disconnect"});
});
