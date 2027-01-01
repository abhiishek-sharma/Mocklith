import { describe, expect, it } from "vitest";
import { readResume } from "./resume-reader";

describe("readResume", () => {
  it("reads skills, jobs, projects and education by their headings", () => {
    const parts = readResume(`Asha Rao
Backend engineer

SKILLS
Languages: Java, SQL
Cloud: AWS (S3, Glue)
Strong communication, English

WORK EXPERIENCE
Backend Engineer, Pinewell Labs
Jan 2022 - Present
• Cut checkout time from 900 ms to 300 ms

Junior Developer at Corvo Systems (06/2019 – 12/2021)
• Built the refunds page

PROJECTS
ledger-lint: checks journals for mistakes

EDUCATION
B.Tech Computer Science, Hill College, 2019`);
    expect(parts.skills).toEqual(["Java", "SQL", "AWS", "S3", "Glue"]);
    expect(parts.roles.map(({ role, company, duration }) => [role, company, duration])).toEqual([
      ["Backend Engineer", "Pinewell Labs", "Jan 2022 - Present"],
      ["Junior Developer", "Corvo Systems", "06/2019 – 12/2021"],
    ]);
    expect(parts.roles[0].highlights).toEqual(["Cut checkout time from 900 ms to 300 ms"]);
    expect(parts.projects[0].name).toBe("ledger-lint");
    expect(parts.education).toEqual(["B.Tech Computer Science, Hill College, 2019"]);
  });

  it("keeps the employer that stands above several jobs", () => {
    const { roles } = readResume(`EXPERIENCE

Tarang Labs, Pune

Lead Engineer
Jan 2025 – Present
• Leads four people

Data Engineer
Jul 2022 – Dec 2024
• Built the nightly load`);
    expect(roles.map(({ role, company }) => [role, company])).toEqual([["Lead Engineer", "Tarang Labs"], ["Data Engineer", "Tarang Labs"]]);
  });

  it("reads labelled jobs and an employer line with the title under it", () => {
    expect(readResume(`Employment details
1) Company: Orbit Surgicals, Surat
   Designation: Senior Accountant
   Period: April 2021 to till date
   - Closes the books by the 5th`).roles[0]).toMatchObject({ role: "Senior Accountant", company: "Orbit Surgicals", duration: "April 2021 to till date" });
    expect(readResume(`Experience
Bluepeak Software Pvt. Ltd., Pune       Jun 2018 – Jul 2021
QA Engineer
- Wrote 200 checks`).roles[0]).toMatchObject({ role: "QA Engineer", company: "Bluepeak Software Pvt. Ltd." });
  });

  it("does not take an employer's name for a heading, or a sentence for a job", () => {
    const parts = readResume(`EXPERIENCE

Cobaltleaf Software

Account Executive
Jan 2022 to Present
Sold planning software in Texas since the team began. New customers in 2023 came from calls.`);
    expect(parts.skills).toEqual([]);
    expect(parts.roles).toHaveLength(1);
    expect(parts.roles[0].company).toBe("Cobaltleaf Software");
  });

  it("does not list a sentence under the skills line as a skill", () => {
    expect(readResume("Skills: Python, SQL\nI wrote data quality checks.").skills).toEqual(["Python", "SQL"]);
  });

  it("returns nothing it cannot find", () => {
    expect(readResume("I like building things and have worked in many places.")).toEqual({ skills: [], roles: [], projects: [], education: [] });
  });
});
