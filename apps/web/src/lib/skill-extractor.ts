// Adapted O*NET® 31.1 Software Skills data. Source, license and changes in public/onet-notice.txt.
import workplaceExamples from "./onet-skills.json";

// First label in each group is what both résumé and job ingestion store.
const terms = [
  "Relational databases|relational database|RDBMS", "Celery", "Asynchronous processing|async processing",
  "Containerization|containerisation", "Container orchestration", "Infrastructure as code|IaC",
  "Cloud computing", "LLM application development", "Browser automation",
  "HTML|HTML5", "CSS|CSS3", "Vue.js|VueJS|Vue", "Angular|AngularJS", "Redux", "Svelte", "Webpack", "Tailwind CSS|Tailwind",
  "Accessibility|WCAG|web accessibility", "Web Components", "GraphQL", "REST APIs|RESTful APIs|REST API|RESTful API",
  "Spring Boot|SpringBoot", "Kotlin", "Scala", "Laravel", "Ruby on Rails", "ASP.NET", "Flask", "Express.js", "gRPC",
  "Microservices", "Redis", "Kafka|Apache Kafka", "MySQL", "Oracle Database", "Elasticsearch", "PostgreSQL|Postgres",
  "Machine learning|ML models", "Deep learning", "NLP|Natural language processing", "Computer vision", "Hugging Face",
  "LangChain", "LangGraph", "Scikit-learn|sklearn", "MLOps", "MLflow", "Fine-tuning|fine tuning", "Vector databases",
  "NumPy", "Pandas", "Spark|Apache Spark", "Snowflake", "Looker", "Databricks", "dbt", "BigQuery", "Airflow|Apache Airflow",
  "Business intelligence", "Data visualization|Data visualisation", "Data modeling|Data modelling", "A/B testing", "ETL",
  "CI/CD|continuous integration|continuous delivery", "Linux", "Bash", "GitHub Actions", "GitLab CI", "Jenkins",
  "Ansible", "Helm charts", "Argo CD|ArgoCD", "Prometheus", "Grafana", "Observability", "Incident response",
  "Threat detection", "Threat modeling|Threat modelling", "Penetration testing", "Vulnerability management",
  "Splunk", "CrowdStrike", "Cybersecurity|Cyber security", "Network security", "Information security", "IAM",
  "Test automation|Automated testing|Automation testing", "Regression testing|Regression tests", "Manual testing",
  "API testing", "Performance testing", "Test plans|Test cases", "JUnit", "TestNG", "JMeter", "Postman", "Appium",
  "Pytest", "Cucumber BDD", "Selenium|Selenium WebDriver", "End-to-end testing|E2E testing", "Software testing",
  "Prototyping", "Wireframing|Wireframes", "User research", "Usability testing", "Design systems", "Interaction design",
  "Adobe XD", "Adobe Photoshop", "Adobe Illustrator", "Salesforce|Salesforce CRM", "Lead generation", "Cold calling",
  "Prospecting", "Sales pipeline", "Account management", "Business development", "Sales enablement", "Sales targets",
  "Enterprise sales", "Contract negotiation", "Candidate sourcing|Talent sourcing", "Applicant tracking systems|Applicant tracking system",
  "Talent acquisition", "Recruitment", "Candidate screening", "LinkedIn Recruiter", "Workday", "HRIS",
  "Google Analytics", "Google Ads", "Content marketing", "Email marketing", "Product management", "Product roadmap",
  "Agile", "Scrum", "Jira|Atlassian Jira", "Confluence", "QuickBooks", "Financial reporting", "Financial analysis",
  "Budgeting", "Forecasting", "Bookkeeping", "Payroll", "Tax compliance", "SAP ERP", "Customer success",
  "Technical support", "Zendesk", "Supply chain management", "Inventory management", "Project management",
  "AutoCAD", "SolidWorks", "MATLAB", "Microsoft Word", "Microsoft PowerPoint", "Microsoft Office", "Microsoft Teams",
  "Excel|Microsoft Excel", "Power BI|Microsoft Power BI", "AWS|Amazon Web Services", "Azure|Microsoft Azure",
  "GCP|Google Cloud Platform", "Docker", "Kubernetes|K8s", "TensorFlow", "PyTorch",
];

type Node = { next: Map<string, Node>; label?: string };
const dictionary: Node = { next: new Map() };
function tokens(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+(?:[./-][a-z0-9]+)*[+#]*|[\n,;:!?]/g) ?? [];
}
function register(term: string, label: string) {
  let branch = dictionary;
  for (const token of tokens(term)) {
    let child = branch.next.get(token);
    if (!child) {
      child = { next: new Map() };
      branch.next.set(token, child);
    }
    branch = child;
  }
  branch.label = label;
}
for (const example of workplaceExamples) register(example, example);
for (const group of terms) {
  const [name, ...aliases] = group.split("|");
  for (const term of [name, ...aliases]) register(term, name);
}

export function extractSkills(text: string, core: string[] = []): string[] {
  const found = new Set(core);
  // Avoid scanning the whole ontology for each word. Only follow matching prefixes.
  const words = tokens(text);
  for (let i = 0; i < words.length && found.size < 50; i++) {
    let branch = dictionary.next.get(words[i]);
    let label: string | undefined;
    let last = i;
    for (let j = i; branch; j++) {
      if (branch.label) { label = branch.label; last = j; }
      branch = branch.next.get(words[j + 1]);
    }
    if (label) { found.add(label); i = last; }
  }
  return [...found].slice(0, 50);
}

/** Preserve the source wording. Give work and qualification sections first use of the encoder budget. */
export function responsibilities(description: string): string[] {
  const result = [];
  let inside = false;
  for (const raw of description.split(/\n|(?<=[.!?])\s+/)) {
    const line = raw.trim().replace(/^[•*–-]\s*/, "");
    if (/^(?:(?:key|your|main|job) )?(?:responsibilities|duties|what you(?:'|’)ll do|what you will do|the role|what you(?:'|’)ll be doing)\s*:?$/i.test(line)) {
      inside = true;
      continue;
    }
    if (/^(?:about (?:us|the company)|benefits|requirements|qualifications|perks|what we offer|what you bring|equal opportunity)\b/i.test(line)) {
      inside = false;
      continue;
    }
    if (line.length < 15 || /^(?:we offer|you (?:must|have)|our company|we are)\b/i.test(line)) continue;
    if (inside || /^(?:you (?:will|would) )?(?:design|develop|implement|build|maintain|manage|lead|drive|own|create|analyse|analyze|support|test|automate|monitor|collaborate|deliver|optimize|train)\b/i.test(line)) {
      result.push(line.slice(0, 320));
      if (result.length === 4) break;
    }
  }
  return result;
}
