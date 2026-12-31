// Run with apps/web/node_modules/.bin/vite-node from this directory.
import fs from "node:fs";
import path from "node:path";
import { buildJobFitProfile, coreSkills } from "../../apps/web/src/lib/job-fit";
import { getMinimumYears, jobRoleQueries } from "../../apps/web/src/lib/job-search";
import { responsibilities } from "../../apps/web/src/lib/skill-extractor";
import examples from "../../apps/web/src/lib/fit-profiles.json";

const folder = process.argv[2];
const texts: string[] = JSON.parse(fs.readFileSync(path.join(folder, "descriptions.json"), "utf8"));
const postings = texts.map(text => ({
  original: coreSkills(text), skills: buildJobFitProfile(text).skills, duties: responsibilities(text), years: getMinimumYears(text),
}));
const queries = examples.map(({text}) => {
  const resumeFit = buildJobFitProfile(text);
  return [...jobRoleQueries({resumeFit}), ...resumeFit.skills].join(", ");
});
console.log(queries);
console.log(postings.length, postings.filter(x => x.duties.length).length, postings.filter(x => x.years !== null).length);
fs.writeFileSync(path.join(folder, "features.json"), JSON.stringify({queries, postings}), {mode: 0o600});
