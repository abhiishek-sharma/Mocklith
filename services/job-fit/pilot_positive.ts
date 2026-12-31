// Local-only end-to-end scoring check. No browser, URL, résumé, or submission.
import { screenBatch } from "../../apps/web/src/lib/auto-apply/screening";
import type { Preferences } from "../../apps/web/src/lib/auto-apply/matching";
import type { JobPosting } from "../../apps/web/src/lib/job-search";

const origin = new URL(process.env.MOCKLITH_FIT_URL ?? "");
if (origin.hostname !== "127.0.0.1" || origin.protocol !== "http:") throw Error("Loopback only");

const prefs: Preferences = {
  country:"India",locations:["India"],remote:true,keywords:[],roles:["qa"],years:3,
  sources:["Career pages"],screen:{skills:["Playwright","Selenium","Test automation","API testing","Java"],
    workRights:"authorized",currency:"INR",minimum:0,fullTime:false},
};
const opening: JobPosting = {
  title:"Quality Assurance Engineer", locations:["Bengaluru, India"], workplaceType:"Hybrid",
  id:"one", board:"Synthetic",minimumYears:2,annualSalaries:[],applyUrl:"",jobUrl:"",
  requiredSkills:["Playwright","API testing"],
  description:"Develop automated tests for web applications with Playwright and Selenium. Build API testing suites in Java. Maintain test automation pipelines and investigate intermittent failures.",
};
const decisions = await screenBatch([opening, {...opening,id:"two",requiredSkills:["Cypress"]},
  {...opening,id:"three",minimumYears:6}],prefs);
console.log(decisions);
if (decisions.map(d=>d.status).join()!=="candidate,review,skip") throw Error("Unexpected screening decisions");
