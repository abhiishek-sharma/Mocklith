// No portal, browser or submission code. Only a local, URL-free description snapshot.
import { readFileSync } from "node:fs";
import { screenListing, finalDecision, type Pair } from "../../apps/web/src/lib/auto-apply/screening";
import type { Preferences } from "../../apps/web/src/lib/auto-apply/matching";
import type { JobPosting } from "../../apps/web/src/lib/job-search";

const jobs: JobPosting[] = JSON.parse(readFileSync("private-descriptions/simulation.json", "utf8"));
if (jobs.length !== 1000 || new Set(jobs.map(j => j.id)).size !== 1000 ||
    jobs.some(j => j.jobUrl || j.applyUrl)) throw Error("Expected 1000 separate redacted listings");
const people: [string, string[], number, string[]][] = [
  ["ML",["ai", "science"],3,["Python","Machine learning","PyTorch","NLP","SQL"]],
  ["Backend",["software"],5,["Python","Django","PostgreSQL","SQL","Docker","REST APIs"]],
  ["QA",["qa"],2,["Playwright","Selenium","Test automation","Java","API testing"]],
  ["Analytics",["data"],3,["Excel","Power BI","SQL","Tableau","Python"]],
  ["Design",["design"],4,["Figma","Design systems","User research","Prototyping"]],
];
const prepare = process.argv[2] === "prepare";
const scores: number[] = prepare ? [] : JSON.parse(readFileSync(0,"utf8"));
const inputs: Pair[] = [];
const results = people.map(([name,roles,years,skills]) => {
  const prefs: Preferences = { country:"India", locations:["India"], roles, years, remote:true,
    sources:["Career pages"], keywords:[], screen:{skills,workRights:"authorized",currency:"INR",minimum:0,fullTime:false} };
  const counts = { name, skip:0, review:0, candidate:0, priorityReview:0, model:0 };
  for (const job of jobs) {
    const input=screenListing(job,prefs);
    let score;
    if ("profile" in input) {
      score=scores[inputs.length];
      inputs.push(input);
      counts.model++;
    }
    const decision=finalDecision(input,score);
    if (decision.status==="candidate" && (!("checks" in input) || input.checks.length ||
        (job.minimumYears ?? 0)>years || score===undefined || score<.9)) throw Error("Eligibility bypass");
    if (decision.status==="review" && score!==undefined && score>=.90) counts.priorityReview++;
    counts[decision.status]++;
  }
  return counts;
});
if (!prepare && (inputs.length!==scores.length || scores.some(s=>!Number.isFinite(s)||s<0||s>1)))
  throw Error("Incomplete or invalid model scores");
console.log(JSON.stringify(prepare ? inputs : results));
