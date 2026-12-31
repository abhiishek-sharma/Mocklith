// Offline only. Never import the portal/browser or submission clients here.
import { readFileSync, writeFileSync } from "node:fs";
import { screenListing, finalDecision, type Pair } from "../../apps/web/src/lib/auto-apply/screening";
import { matchesPreferences, type Preferences } from "../../apps/web/src/lib/auto-apply/matching";
import type { JobPosting } from "../../apps/web/src/lib/job-search";

const root = "private-descriptions/";
const jobs: JobPosting[] = JSON.parse(readFileSync(root+"simulation.json","utf8"));
if (jobs.length !== 1000 || new Set(jobs.map(j => j.id)).size !== 1000) throw Error("Expected 1,000 distinct IDs");
const prefs: Preferences = {
  sources:["Career pages"], roles:["ai","science","data","software"], country:"India", locations:["India"],
  remote:true, keywords:[], years:3, screen:{workRights:"authorized",minimum:0, currency:"INR", fullTime:false,
    skills:["Python","Machine learning","PyTorch","TensorFlow","NLP","SQL","Pandas","FastAPI","Docker","REST APIs"]},
};
const rows = jobs.map(job => screenListing(job,prefs));
const pairs = rows.filter((r): r is Pair => "profile" in r);
if (process.argv[2]==="prepare") {
  writeFileSync(root+"simulation-pairs.json",JSON.stringify(pairs),{mode:0o600});
} else {
  const scores: number[] = JSON.parse(readFileSync(root+"simulation-scores.json","utf8"));
  if (scores.length !== pairs.length) throw Error("Invalid score count");
  let pos=0;
  // Isolate role selection before applying location and experience preferences.
  const stage1=jobs.filter(j => matchesPreferences({...j,workplaceType:"On-site"},{...prefs,locations:[],remote:false,years:60}));
  const stage2=stage1.filter(j => matchesPreferences(j,{...prefs,years:60}));
  const stage3=stage2.filter(j => matchesPreferences(j,prefs));
  const funnel={roles:stage1.length, location:stage2.length, experienceFilter:stage3.length, readyForScoring:pairs.length};
  const stats = {candidate:0,skip:0,review:0};
  const checks: Record<string,number> = {};
  for (const pair of pairs) for (const check of pair.checks) {
    const key=check.split(" (")[0];
    checks[key]=(checks[key]??0)+1;
  }
  const reasons: Record<string,number> = {};
  const queue = rows.map((row,index) => {
    const score="profile" in row ? scores[pos++] : undefined;
    const decision = finalDecision(row,score);
    stats[decision.status]++;
    const reason=decision.reason.split(" — ")[0];
    reasons[reason]=(reasons[reason]??0)+1;
    return { id:jobs[index].id, ...decision, score, suitable:null };
  });
  writeFileSync(root+"decisions.json",JSON.stringify(queue),{mode:0o600});
  writeFileSync("simulation-results.json", JSON.stringify({prefs,jobs:rows.length,modelCalls:pairs.length,funnel,
    ...stats,reasons,checks,submitted:0,verifiedPrecision:null},null,2)+"\n");
  console.log(stats,pairs.length);
}
