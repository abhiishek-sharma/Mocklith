"""Frozen, assistant-graded specialty relevance for 50 descriptions from the V4 snapshot.
Grades refer to duties, never hiring likelihood. Query order and row IDs are fixed.
"""
import json
import numpy as np

ids = [1,7,8,9,10,15,18,19,21,23,24,25,26,30,33,37,39,40,41,43,45,46,47,48,51,
       52,57,61,64,65,69,71,73,79,81,84,87,88,96,100,102,113,115,116,126,128,140,142,144,151]

# Candidate summary, direct duties (grade 2), adjacent experience (grade 1).
queries = [
    ("React engineer building accessible TypeScript user interfaces for web products", [41,96,21], [51,71,140]),
    ("Full stack JavaScript developer writing Node APIs and automated web tests", [21,51], [96,41,19,52]),
    ("Python developer building database backed REST services using FastAPI", [15,88], [40,51,87,30]),
    ("Java server developer delivering distributed services with Spring Boot", [40], [15,51,88]),
    ("Applied scientist training neural networks and evaluating deep learning systems", [30,48,18], [151,73,87,144]),
    ("AI engineer building retrieval augmented assistants and tool using language agents", [87,73,88], [18,48,144,30]),
    ("Product analyst investigating trends in customer behaviour with SQL and BI reports", [26,142,144], [84]),
    ("Data platform developer implementing data pipelines, ETL and analytics infrastructure", [84,61], [142,26,151]),
    ("Cloud operations specialist building deployment pipelines with Kubernetes and Jenkins", [23,65,8], [61,37,151,46]),
    ("Production systems engineer managing cloud infrastructure and Linux hosts with Terraform", [37,61,65], [8,23,46,151]),
    ("Product designer prototyping workflows and conducting usability research", [1,45,79,116], [140]),
    ("Digital designer creating ecommerce web layouts in Figma and Adobe XD", [140,79], [45,116,1,41]),
    ("Enterprise account executive owning complex software deals from discovery to close", [9,10], [25,69,100]),
    ("Outbound sales representative generating leads, prospecting and booking calls", [25,100], [9,10]),
    ("Application security engineer performing risk assessments and offensive security reviews", [81,115,128], [113,46]),
    ("Cloud security specialist implementing access controls and automating incident response", [46,113], [128,81,37]),
    ("Browser test automation developer writing Playwright and Selenium regression suites", [19,52], [47,21,64,57,126]),
    ("Software tester validating API integrations, test plans and manual acceptance criteria", [47,57,64,126], [52,19]),
    ("Technical sourcer researching talent pools and screening applicants for niche openings", [24,39,43,102], [7,33]),
    ("Talent acquisition partner managing hiring managers, recruiting pipelines and offers", [7,33], [24,39,102,43]),
]


def load(work):
    from pathlib import Path
    with np.load(work / "masked.npz") as cache:
        if str(cache["desc_id"]) != json.loads(Path("roles-results.json").read_text())["description_sha256"]:
            raise ValueError("Description snapshot mismatch")
    items = json.loads((work / "features.json").read_text())["postings"]
    grades = np.array([[2 if i in strong else 1 if i in adjacent else 0 for i in ids]
                       for _, strong, adjacent in queries])
    return [q[0] for q in queries], [items[i] for i in ids], grades


def metrics(scores, grades):
    order = np.argsort(-scores, kind="stable")
    actual = np.take_along_axis(grades, order, axis=1)
    ideal = np.sort(grades, axis=1)[:, ::-1]

    def dcg(g):
        return ((2**g[:, :5]-1) / np.log2(np.arange(2,7))).sum(1)
    return dict(ndcg5=round(float(np.mean(dcg(actual)/dcg(ideal))),4),
                direct_first=int((actual[:, 0] == 2).sum()),
                relevant_top5=int((actual[:, :5] > 0).sum()),
                recall10=round(float(np.mean((actual[:, :10] == 2).sum(1)/(grades == 2).sum(1))),4))
