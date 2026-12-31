"""Synthetic training supplements by role, aligned to evaluate_index.rules."""
supplements = {
    "Frontend": [
        "Web client developer, browser performance, TypeScript, Vue, CSS",
        "Own the customer portal. Build mobile friendly pages from wireframes, integrate REST endpoints and ship accessible forms.",
        "Implement reusable React components and debug state management in our Next.js web application.",
        "JavaScript, Angular, CSS, React, HTML5",
        "UI software engineer, single page applications",
    ],
    "Backend": [
        "Services programmer working with Redis, Go and PostgreSQL",
        "Write server code for checkout and billing, design data schemas and publish APIs for the mobile team.",
        "Maintain asynchronous workers, optimize database queries and implement authentication in Spring Boot.",
        "Python, FastAPI, Django, SQL, Redis, Celery",
        "Java developer, distributed systems and microservices",
    ],
    "Machine learning": [
        "Generative AI specialist in model training and inference",
        "Build a framework to compare model outputs, curate datasets and deploy recommendation algorithms to production.",
        "Fine tune neural language models, measure hallucinations and optimize vector retrieval in an enterprise search product.",
        "LLMs, RAG, TensorFlow, PyTorch, transformers",
        "Computer vision researcher developing image segmentation models",
    ],
    "Data analysis": [
        "Insights specialist creating BI dashboards for product teams",
        "Turn financial data into actionable recommendations for stakeholders. Design a KPI tracking dashboard and present monthly trends.",
        "Analyze customer retention using SQL and summarize experiments in reports for business leaders.",
        "Tableau, Excel, SQL, Power BI, Looker",
        "Reporting analyst, statistical analysis and business metrics",
    ],
    "DevOps": [
        "Systems engineer, production reliability and cloud infrastructure",
        "Improve uptime across production clusters, coordinate on-call rotations and own service observability.",
        "Provision scalable cloud environments as code. Build continuous delivery pipelines to deploy containers.",
        "Terraform, GCP, Kubernetes, AWS, Docker, Helm",
        "Infrastructure engineer managing Linux and deployment automation",
    ],
    "Product design": [
        "User experience specialist working on mobile apps",
        "Interview users, map customer journeys and validate proposed interactions through rapid prototyping before engineering starts.",
        "Own visual design of the product, from wireframes to pixel perfect mockups and design systems.",
        "Figma, usability research, interaction design, prototyping",
        "UX and UI designer",
    ],
    "Sales": [
        "B2B seller, enterprise SaaS contracts",
        "Win new accounts by generating leads through outbound prospecting, qualifying prospects and giving product demos.",
        "Grow recurring revenue, negotiate pricing with decision makers and close deals to hit your quota.",
        "Salesforce, CRM, HubSpot, lead generation",
        "Commercial account manager focused on new business",
    ],
    "Security": [
        "Cyber defense specialist, risk assessment and detection",
        "Monitor suspicious events, investigate alerts and coordinate containment of incidents with our SOC.",
        "Assess application and cloud vulnerabilities, implement controls and improve the company's security posture.",
        "SIEM, Splunk, EDR, intrusion detection",
        "Information security analyst and incident responder",
    ],
    "QA": [
        "Quality engineer writing automated checks for web applications",
        "Work with developers to reproduce bugs. Write detailed test plans, run regression suites and sign off on releases.",
        "Design end-to-end tests for mobile and web. Diagnose flaky automated browser tests and improve coverage in CI.",
        "Java, TestNG, Selenium WebDriver, Playwright, Cucumber",
        "SDET, software testing, manual and automation QA",
    ],
    "Recruiting": [
        "Technical sourcer and staffing partner",
        "Work with hiring managers to define open positions, screen applicants and guide candidates through the interview process.",
        "Build a talent pipeline using referrals, organize interviews, negotiate offers and track time to hire.",
        "Applicant tracking systems, sourcing, recruitment",
        "People team, talent acquisition consultant",
    ],
}

# Same tools across different job functions. A cloud stack alone should not
# dominate the difference between a testing job and an infrastructure job.
engineering_titles = {
    "QA": ["SDET", "Software Development Engineer in Test", "QA Engineer",
           "QA Automation Engineer", "Software Test Engineer", "Test Automation Engineer"],
    "Backend": ["Backend Developer", "Software Engineer, Backend", "API Engineer"],
    "Frontend": ["Frontend Engineer", "Front End Developer"],
    "DevOps": ["DevOps Engineer", "Site Reliability Engineer"],
    "Machine learning": ["Machine Learning Engineer", "AI Developer"],
    "Security": ["Application Security Engineer", "Cybersecurity Analyst"],
}
stacks = [
    "Java, Python, Kubernetes, SQL, AWS, Docker",
    "React, JavaScript, Go, PostgreSQL",
    "Azure, C#, .NET, Terraform, Python, Redis",
    "Python, LLMs, AI agents, Docker, GCP",
    "TypeScript, Angular, Node.js, React, Java",
    "C++, Java, Python, AWS, Azure, GCP, Kubernetes, CI/CD, Jenkins",
]
