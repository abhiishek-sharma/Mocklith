import { expect, it } from "vitest";
import { extractSkills, responsibilities } from "./skill-extractor";
import { getMinimumYears } from "./job-search";
import { buildJobFitProfile } from "./job-fit";

it("recognizes exact terms, normalizes aliases and respects the saved profile limits", () => {
  expect(extractSkills("VueJS, Vue.js and regression tests in Jenkins with Adobe Acrobat.")).toEqual(
    ["Vue.js", "Regression testing", "Jenkins", "Adobe Acrobat"]);
  expect(extractSkills("We go to spring training and react to work requests.")).toEqual([]);
  expect(buildJobFitProfile("K8s and Kubernetes on AWS with Terraform").skills.sort()).toEqual(["AWS", "Kubernetes", "Terraform"]);
  expect(extractSkills("VueJS", Array.from({length: 50}, (_, i) => String(i)))).toHaveLength(50);
});

it("selects verbatim responsibilities ahead of benefits and company boilerplate", () => {
  const input = "About us\nWe are growing.\nWhat you’ll do\n• Automate browser checks.\nBenefits\nWe offer free meals.";
  expect(responsibilities(input)).toEqual(["Automate browser checks."]);
});

it("distinguishes explicit years from a ceiling, range, or preference", () => {
  expect(getMinimumYears("4 years of relevant experience")).toBe(4);
  expect(getMinimumYears("2 yrs professional experience")).toBe(2);
  expect(getMinimumYears("Up to 4 years of experience")).toBeNull();
  expect(getMinimumYears("3 years' experience preferred")).toBeNull();
  expect(getMinimumYears("1 to 3 years of experience")).toBe(1);
});

it("only infers competencies in the supported direction and respects alternative tools", async () => {
  const { relatedCompetencies, requiredSkills } = await import("./job-competencies");
  expect(relatedCompetencies(["FastAPI", "PostgreSQL", "Selenium"], ["REST APIs", "Relational databases", "Browser automation"]))
    .toEqual(["REST APIs", "Relational databases", "Browser automation"]);
  expect(relatedCompetencies(["REST APIs"], ["FastAPI"])).toEqual([]);
  expect(requiredSkills("Required skills: Docker and Kubernetes.")).toEqual(["Docker", "Kubernetes"]);
  expect(requiredSkills("Docker or Kubernetes is required.")).toBeUndefined();
  expect(requiredSkills("Terraform is preferred but not required.")).toBeUndefined();
});
