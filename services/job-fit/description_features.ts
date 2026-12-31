// Read one JSON string per line. Raw job text stays local.
import { createInterface } from "node:readline";
import { once } from "node:events";
import { buildJobFitProfile } from "../../apps/web/src/lib/job-fit";
import { responsibilities } from "../../apps/web/src/lib/skill-extractor";
import { requiredSkills } from "../../apps/web/src/lib/job-competencies";
import { getMinimumYears } from "../../apps/web/src/lib/job-search";

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of lines) {
  const text: string = JSON.parse(line);
  const features = {
    skills: buildJobFitProfile(text).skills,
    duties: responsibilities(text),
    years: getMinimumYears(text),
    required: requiredSkills(text, clause => buildJobFitProfile(clause).skills) ?? [],
  };
  if (!process.stdout.write(JSON.stringify(features) + "\n")) await once(process.stdout, "drain");
}
