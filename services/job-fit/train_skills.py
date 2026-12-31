"""Train without listing titles, employers or descriptions. Only training labels use titles."""
import argparse
import json
from pathlib import Path
import numpy as np
from safetensors.numpy import save_file
from runtime import adapt, encode, load_projection
from train_roles import development
from evaluate_index import rules
from skill_model import matrix, affinity, softmax

# Supplement skill names absent from the old extractor. Each line is an independent
# role vocabulary. Overlap is intentional for tools used across specialties.
tags = {
    "Frontend": "React, TypeScript, JavaScript, Next.js, Angular, Vue.js, CSS, HTML, Redux, Tailwind CSS, Webpack, Svelte, Web Components, Accessibility",
    "Backend": "Django, FastAPI, PostgreSQL, Go, REST APIs, Kafka, Microservices, Flask, MySQL, Java, Spring Boot, gRPC, Redis, GraphQL, Node.js, Express.js, C#, ASP.NET, MongoDB",
    "Machine learning": "RAG, LLMs, PyTorch, Model inference, Model evaluation, Post-training, TensorFlow, RLHF, Machine learning, Deep learning, NLP, Scikit-learn, Fine-tuning, Hugging Face, Computer vision, Vector databases, LangChain, LangGraph, MLflow, MLOps",
    "Data analysis": "Power BI, Tableau, SQL, Excel, dbt, Data modeling, Looker, Business intelligence, Data visualization, A/B testing, BigQuery, Snowflake, Pandas, NumPy, Databricks, ETL",
    "DevOps": "Ansible, Terraform, Kubernetes, Docker, CI/CD, GitHub Actions, Jenkins, Helm charts, Argo CD, GitLab CI, Observability, Linux, Bash, Prometheus, Grafana",
    "Product design": "Figma, Wireframing, Prototyping, User research, Usability testing, Design systems, Adobe XD, Interaction design, Adobe Photoshop, Adobe Illustrator",
    "Sales": "Salesforce, CRM, HubSpot, Lead generation, Prospecting, Cold calling, Sales pipeline, Account management, Business development, Sales enablement, Enterprise sales, Contract negotiation, Sales targets",
    "Security": "SIEM, IAM, Incident response, Threat detection, Threat modeling, Splunk, Cybersecurity, Vulnerability management, Penetration testing, Network security, Information security, CrowdStrike",
    "QA": "Test automation, Selenium, Playwright, JUnit, Cypress, JMeter, TestNG, API testing, Regression testing, Manual testing, Performance testing, Software testing, Postman, Appium, Pytest, End-to-end testing, Test plans, Cucumber BDD",
    "Recruiting": "Talent acquisition, Recruitment, Candidate sourcing, Candidate screening, Applicant tracking systems, LinkedIn Recruiter, HRIS, Workday",
}


def fit(x, y, sample_weight, reg):
    # Full-batch multinomial logistic regression with a small L2 penalty.
    weights = np.zeros((x.shape[1], len(rules)))
    bias = np.zeros(len(rules))
    truth = np.eye(len(rules))[y]
    for _ in range(240):
        error = (softmax(x @ weights + bias) - truth) * sample_weight[:, None]
        weights -= 2 * (x.T @ error / len(x) + reg * weights)
        bias -= 2 * error.mean(axis=0)
    return weights.astype(np.float32), bias.astype(np.float32)


def train(cache, output):
    with np.load(cache) as data:
        train = [s.split(", ") for s in data["train"]]
        valid = [s.split(", ") for s in data["valid"]]
        labels = data["train_labels"]
        target = data["valid_labels"]
        vectors = data["valid_encoded"]
        provenance = {part:str(data[part + "_id"]) for part in ("train","valid")}
    n = len(train)
    extras = [(i,[tag]) for i, role in enumerate(rules) for tag in tags[role].split(", ")]
    train += [t for _, t in extras]
    vocab = sorted({s.casefold() for row in train for s in row})
    index = {s:i for i,s in enumerate(vocab)}
    x, vx = matrix(train, index), matrix(valid, index)
    y = np.concatenate((labels, [i for i,_ in extras]))
    proj = load_projection("roles-v3")
    p = encode(development)
    semantic = adapt(vectors, proj) @ adapt(p, proj).T
    best = None
    for exponent in (.5, .75, 1.):
        frequencies = np.bincount(labels)
        sw = (n / (len(tags) * frequencies[labels])) ** exponent
        sw = np.concatenate((sw, np.full(len(extras), 6.)))
        for reg in (.0001, .001):
            weights, bias = fit(x, y, sw, reg)
            evidence = affinity(vx, weights, bias, p @ proj.T)
            for blend in (.0, .25, .5, .75, 1., 1.5, 2., 3.):
                hits = (semantic + blend * evidence).argmax(1) == target
                macro = np.mean([hits[target == i].mean() for i in np.unique(target)])
                score = .7 * macro + .3 * hits.mean()
                if best is None or score > best[0]:
                    best = (score, weights, bias, dict(blend=str(blend), exponent=str(exponent),
                                                      reg=str(reg), validation_macro=str(macro)))
    _, weights, bias, selection = best
    print(n, len(extras), len(vocab), selection)
    save_file(dict(weights=weights, bias=bias), output,
              metadata=dict(index=json.dumps(index), **provenance, **selection))
    output.chmod(0o644)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("cache", type=Path)
    parser.add_argument("output", type=Path)
    train(**vars(parser.parse_args()))
