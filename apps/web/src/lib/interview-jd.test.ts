import { expect, it } from "vitest";
import { analyzeLocalJD } from "./interview-jd";

it("extracts a role from prose while keeping grounded terms", () => {
  const jd = analyzeLocalJD("We are hiring a Senior Python Engineer with FastAPI and REST API design experience.");
  expect(jd.jobTitle).toBe("Senior Python Engineer");
  expect(jd.seniority).toBe("Senior");
  expect(jd.technicalCompetencies).toEqual(expect.arrayContaining(["Python", "FastAPI", "REST APIs"]));
  expect(jd.requiredSkills).toEqual([]);
  expect(jd.likelyInterviewCategories[0]).toBe("technical");
});

it("distinguishes duties, mandatory skills, preferences and alternatives", () => {
  const jd = analyzeLocalJD(`About the company
We work in logistics.
Job Title: Machine Learning Engineer
Responsibilities
- Train and evaluate language models.
Required skills:
- Python and SQL
- AWS or GCP
- No experience with Java required
Preferred qualifications:
- Docker
Benefits
We offer training in Excel.`);
  expect(jd.jobTitle).toBe("Machine Learning Engineer");
  expect(jd.requiredSkills.map(s => s.text)).toEqual(["Python", "SQL"]);
  expect(jd.preferredSkills.map(s => s.text)).toEqual(["Docker"]);
  expect(jd.responsibilities).toEqual(["Train and evaluate language models."]);
  expect(jd.toolsAndTechnologies).not.toContain("Excel");
});

it("preserves the role and actual scope for nontechnical roles", () => {
  const jd = analyzeLocalJD("Customer Success Manager at Example. Manage onboarding for 50 customers. Salesforce is required.");
  expect(jd.jobTitle).toBe("Customer Success Manager");
  expect(jd.requiredSkills).toEqual([{ text: "Salesforce", source: "explicit", importance: "must_have" }]);
  expect(jd.responsibilities).toContain("Manage onboarding for 50 customers.");
  expect(jd.likelyInterviewCategories[0]).toBe("domain");
});

it("keeps the title editable when no job is named and bounds large input", () => {
  const jd = analyzeLocalJD("Manage onboarding and coach customers. ".repeat(1250));
  expect(jd.jobTitle).toBe("Target role");
  expect(jd.rawSummary.length).toBeLessThanOrEqual(500);
  expect(jd.technicalCompetencies.length).toBeLessThanOrEqual(10);
});

it("preserves evidence without assuming a skill from an incidental mention", async () => {
  const { localProfile, resumeFocus, discoveryQuestion } = await import("./interview-background");
  const resume = "Skills: Python, SQL\nProject: Event Relay — Published order events.\nOur team evaluated Kafka.";
  const profile = localProfile({ resume, manualSkills: ["Figma"], answers: [{ question: "How?", answer: "I built the API." }] });
  expect(profile.skills).toEqual(expect.arrayContaining(["Python", "SQL", "Figma"]));
  expect(profile.skills).not.toContain("Kafka");
  expect(profile.discoveryNotes).toEqual(["I built the API."]);
  expect(resumeFocus(profile, resume).technicalCompetencies[0]).toBe("Event Relay");
  expect(localProfile({ resume: "" }).skipped).toBe(true);
  expect(discoveryQuestion(analyzeLocalJD("Python Developer with testing experience"), [])).toContain("Python");
});

it("keeps uncommon duties, strips section headings and preserves abbreviated titles", () => {
  const jd = analyzeLocalJD(`Job title: Sr. Collections Curator, Prints
About the company
We make digital catalogs.
Key Responsibilities
⚙️ Process Design & Operational Excellence
● Inspect rare manuscripts for damage.
● Coordinate exhibitions with lenders.
Qualifications
Attention to detail.
Bonus if you have
React or Python.`);
  expect(jd.jobTitle).toBe("Sr. Collections Curator, Prints");
  expect(jd.responsibilities).toEqual(["Inspect rare manuscripts for damage.", "Coordinate exhibitions with lenders."]);
  expect(jd.preferredSkills.map(s => s.text)).toEqual(expect.arrayContaining(["React", "Python"]));
  expect(jd.rawSummary).not.toContain("React");
});

it("extracts applied work before programming languages when supported by the JD", () => {
  const jd = analyzeLocalJD(`We are hiring a Software Engineer to work on insurance.
**What You’ll Do**
Build RAG with semantic search and LLMs.
Implement tool-using agents and structured outputs.
What We’re Looking For
Python and/or TypeScript, SQL.`);
  expect(jd.technicalCompetencies.slice(0, 3)).toEqual([
    "Retrieval-augmented generation", "Embeddings and semantic search", "LLMs and prompting",
  ]);
  // Either language would do, so neither is demanded. SQL is.
  expect(jd.requiredSkills.map(s => s.text)).toEqual(["SQL"]);
  expect(jd.responsibilities).toHaveLength(2);
});

it("finds labeled work after company copy without testing logistics", () => {
  const jd = analyzeLocalJD(`Job title: Integration Engineer
Location: Remote
Contract type: Independent contractor
About Us
We employ thousands of people worldwide.
Job Summary
Integration: Implement connectors for billing applications.
Data checks: Validate customer records before migration.`);
  expect(jd.responsibilities).toContain("Implement connectors for billing applications.");
  expect(jd.rawSummary).not.toMatch(/location|contractor|employ thousands/i);
});

it("keeps peer names out of skill selection and preserves the deliverable", () => {
  const jd = analyzeLocalJD(`Java Developer
About Example
We use React and TypeScript to deliver LLM features.
Responsibilities
Collaborate with frontend engineers to maintain backend services.
Work with data science teams to build Java APIs.
What you’ll need
SQL
Nice to have
React`);
  expect(jd.jobTitle).toBe("Java Developer");
  expect(jd.responsibilities).toHaveLength(2);
  expect(jd.responsibilities[0]).toMatch(/frontend engineers.*backend services/);
  expect(jd.requiredSkills.map(s => s.text)).toEqual(["SQL"]);
  expect(jd.preferredSkills.map(s => s.text)).toContain("React");
  expect(jd.toolsAndTechnologies).not.toContain("TypeScript");
  expect(jd.technicalCompetencies).not.toContain("LLMs and prompting");
});

it("does not treat the company product or benefits as the account executive's work", () => {
  const jd = analyzeLocalJD(`Account Executive
About us
Build RAG systems and LLMs with our product.
Your responsibilities:
Sales: Qualify enterprise buyers.
Track revenue and negotiate renewals.
What you'll get
Learn React and Python.`);
  expect(jd.responsibilities).toEqual(["Qualify enterprise buyers.", "Track revenue and negotiate renewals."]);
  expect(jd.rawSummary).not.toMatch(/RAG|React|Python|LLMs/);
  expect(jd.technicalCompetencies).not.toContain("Retrieval-augmented generation");
});

it("retains terse technical assignments and titles starting with a verb", () => {
  const jd = analyzeLocalJD("Test Engineer\nKey responsibilities:\nBuild REST APIs\nTest API Contracts\nRequired qualifications\nPython");
  expect(jd.jobTitle).toBe("Test Engineer");
  expect(jd.responsibilities).toEqual(["Build REST APIs", "Test API Contracts"]);
});

it("recovers responsibilities in flattened HTML while preserving tools and versions", () => {
  const jd = analyzeLocalJD(`Job Title: Integration Engineer
Job Description Responsible for service design.Key ResponsibilitiesDevelop connectors in Node.js 20.1.Test financial APIs with .NET and C#.Required SkillsPython and SQL`);
  expect(jd.responsibilities).toEqual([
    "Develop connectors in Node.js 20.1.", "Test financial APIs with .NET and C#.",
  ]);
  expect(jd.requiredSkills.map(s => s.text)).toEqual(["Python", "SQL"]);
});

it("separates benefits from responsibilities and keeps narrative descriptions", () => {
  const jd = analyzeLocalJD(`Interior Designer
Your work will involve drafting floor plans.
What You’ll Gain:
Opportunities to learn Python.
A workplace culture that values collaboration.`);
  expect(jd.responsibilities).toEqual(["Your work will involve drafting floor plans."]);
  expect(jd.toolsAndTechnologies).not.toContain("Python");
});

it("rejoins PDF line wraps without merging the next duty or interview schedule", () => {
  const job = analyzeLocalJD(`Job title: Project Coordinator
Your responsibilities
Coordinate the delivery of the
new reporting system across
three teams.
Schedule reviews with the client.
Our interview process
First interviews last thirty minutes.
Prepare a presentation on Python.`);
  expect(job.responsibilities).toEqual([
    "Coordinate the delivery of the new reporting system across three teams.",
    "Schedule reviews with the client.",
  ]);
  expect(job.toolsAndTechnologies).not.toContain("Python");
});

it("preserves actual interviews for recruiters while excluding candidate instructions", () => {
  const jd = analyzeLocalJD(`Recruiter
Responsibilities:
• Conduct interviews with shortlisted candidates
• assess candidate qualifications against role requirements
• First interviews last 45 minutes
How to apply:
Send a cover letter.`);
  expect(jd.responsibilities).toEqual([
    "Conduct interviews with shortlisted candidates",
    "assess candidate qualifications against role requirements",
  ]);
});

it("reads needs, wishes and exclusions from headings people really use", () => {
  const jd = analyzeLocalJD(`Senior Data Engineer (m/f/d)
About Ferngate
Our product is a Ruby on Rails application.
What you bring
- 4+ years with Python and dbt
- Hands-on knowledge of Apache Iceberg
- Snowflake or BigQuery
Brownie points
- Terraform
- Some exposure to Dagster
What we don't need
- Tableau. The reporting team looks after it.`);
  expect(jd.jobTitle).toBe("Senior Data Engineer");
  const required = jd.requiredSkills.map(s => s.text);
  expect(required).toEqual(expect.arrayContaining(["Python", "dbt", "Apache Iceberg"]));
  // Either warehouse would do.
  expect(required).not.toContain("Snowflake");
  expect(jd.preferredSkills.map(s => s.text)).toEqual(expect.arrayContaining(["Terraform", "Dagster"]));
  expect([...jd.toolsAndTechnologies, ...jd.technicalCompetencies]).not.toEqual(expect.arrayContaining(["Tableau"]));
  expect(jd.toolsAndTechnologies).not.toContain("Ruby on Rails");
});

it("reads requirements from sentences in a message without headings", () => {
  const jd = analyzeLocalJD(`Hi there,

My client is looking for a Data Analyst to join the supply team in Pune. You'd be building weekly stock reports and presenting them to buyers.

You must have worked on Power BI, and advanced Excel is a given. If you know some Python that's a plus. The forecasting team uses PyTorch and you won't be part of that.`);
  expect(jd.jobTitle).toBe("Data Analyst");
  expect(jd.requiredSkills.map(s => s.text).sort()).toEqual(["Excel", "Power BI"]);
  expect(jd.preferredSkills.map(s => s.text)).toEqual(["Python"]);
  expect(jd.technicalCompetencies).not.toContain("PyTorch");
  expect(jd.responsibilities.join(" ")).toContain("building weekly stock reports");
});

it("keeps skills outside software as the post names them", () => {
  const jd = analyzeLocalJD(`REGISTERED NURSE
QUALIFICATIONS
- Valid BLS and ACLS certification
- Confident in mechanical ventilation and ECG interpretation
ASSETS
- CRRT experience
COMPENSATION
$41 per hour plus pension`);
  expect(jd.requiredSkills.map(s => s.text)).toEqual(["BLS", "ACLS", "mechanical ventilation", "ECG interpretation"]);
  expect(jd.preferredSkills.map(s => s.text)).toEqual(["CRRT"]);
});

it("does not read staff nurse as a level above senior", () => {
  expect(analyzeLocalJD("Staff Nurse\nResponsibilities\nCare for patients on the ward.").seniority).toBe("unspecified");
  expect(analyzeLocalJD("Staff Engineer\nResponsibilities\nBuild the platform tools.").seniority).toBe("Staff");
});
