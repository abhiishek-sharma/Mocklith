"""Fictional profiles, hard negatives and weak labels, for relevance experiments only."""
from collections import Counter
from dataclasses import dataclass, asdict
import json
import sqlite3
from pathlib import Path
from collect_descriptions import ROOT
from train_v6 import partition

# Order follows evaluate_index.rules. Negative profiles are related occupations.
PROFILES=[
 ("Frontend developer","React, JavaScript, CSS, HTML, TypeScript, Vue.js",1),
 ("Backend developer","Python, Django, SQL, PostgreSQL, Java, REST APIs",4),
 ("Machine learning engineer","Python, PyTorch, NLP, Machine learning, TensorFlow, SQL",3),
 ("Data analyst","Python, SQL, Excel, Tableau, Power BI, Data visualization",2),
 ("DevOps engineer","Linux, Kubernetes, Terraform, Docker, AWS, CI/CD",1),
 ("Product designer","Figma, Design systems, Prototyping, User research",0),
 ("Sales representative","Salesforce, Lead generation, Cold calling, CRM",9),
 ("Security engineer","SIEM, Incident response, IAM, Linux, Cybersecurity",4),
 ("QA engineer","Selenium, Test automation, Java, API testing, Playwright",0),
 ("Recruiter","Candidate sourcing, Recruitment, Talent acquisition, Workday",6)
]


@dataclass
class Case:
    owner: str
    key: str
    profile: str
    document: str
    skills: list
    shared: float
    target: int


def example(row,profile,target,features):
    name,terms,_=PROFILES[profile]
    tags=features["skills"]
    shared=len(set(terms.casefold().split(", ")) & {s.casefold() for s in tags})
    # The target title and employer are deliberately absent.
    return Case(row[0],row[1],name+" with "+terms,", ".join(tags)+"\n"+" ".join(features["duties"]),
                tags,min(shared,5)/5,target)


def build():
    train,held=partition()
    # One description per employer. Never use selection examples to train the score head.
    def distinct(rows):
        by_owner={}
        for r in rows:
            by_owner.setdefault(r[0],r)
        return list(by_owner.values())
    h=distinct(held)
    groups={"select":h[:48],"test":h[48:],"train":distinct(train)[:120]}
    assert len({r[0] for rows in groups.values() for r in rows})==sum(map(len,groups.values()))
    with sqlite3.connect((ROOT/"historical.sqlite").as_uri()+"?mode=ro",uri=True) as db:
        for name,rows in groups.items():
            cases=[]
            for row in rows:
                f=json.loads(db.execute("select features from corpus where hash=?",(row[1],)).fetchone()[0])
                if f["skills"]!=row[3]:
                    raise ValueError("Skills changed")
                for label,profile in [(1,row[2]),(0,PROFILES[row[2]][2])]:
                    cases.append(asdict(example(row,profile,label,f)))
            path=ROOT/("pairs-"+name+".json")
            path.write_text(json.dumps(cases))
            print(name,len(cases),Counter(r[2] for r in rows))


if __name__=="__main__":
    build()
