"""Collect from a read-only employer snapshot into a private, resumable data store."""
import argparse
import concurrent.futures as futures
import html
import json
import os
from pathlib import Path
import re
import sqlite3
import threading
import time
from urllib.error import HTTPError
from urllib.request import build_opener, HTTPRedirectHandler, Request
import zlib

TECH = re.compile(r"\b(software|data|analytics|AI|ML|genai|artificial intelligence|machine learning|devops|cloud|python|java|automation|full ?stack|platform|developer|programmer|SDET|tester|cybersecurity|IT|database|technical|product manager|scrum|SAP|salesforce|embedded|network|firmware|digital|security|UX|UI|application|web|mobile|android|iOS)\b",re.I)
ROOT = Path(__file__).parent / "private-descriptions"
URL = re.compile(r"https://jobs\.smartrecruiters\.com/([A-Za-z0-9_-]+)/(\d+)")
MAX_BODY = 1024 * 1024


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def plain(text):
    text = re.sub(r"<(style|script)\b[^>]*>.*?</\1>", " ", text, flags=re.I|re.S)
    text = re.sub(r"</(?:p|li|div|ul|h[1-6])>|<br\s*/?>", "\n", text, flags=re.I)
    text = html.unescape(re.sub(r"<[^>]*>", " ", text))
    text = re.sub(r"[\w.+-]+@[\w.-]+\.\w+", "[email]", text)
    return "\n".join(" ".join(s.split()) for s in text.splitlines() if s.strip())


def detail(data, slug, code, title):
    if (data.get("id") != code or data.get("visibility") != "PUBLIC" or
        data.get("active") is not True or data["company"]["identifier"].lower() != slug.lower() or
        plain(data["name"]).casefold() != plain(title).casefold()):
        return None
    sections = data["jobAd"]["sections"]
    parts = [plain(sections.get(key, {}).get("text") or "") for key in ("jobDescription","qualifications")]
    return "\n".join(v for v in parts if v) if parts[0] else None


def fetch(item, stop):
    url, title = item
    if stop.is_set():
        return "paused", None
    slug, code = URL.fullmatch(url).groups()
    req = Request(f"https://api.smartrecruiters.com/v1/companies/{slug}/postings/{code}",
                  headers={"Accept":"application/json", "User-Agent":"Mocklith/1.0"})
    try:
        with build_opener(NoRedirect).open(req, timeout=12) as response:
            body = response.read(MAX_BODY+1)
        if len(body) > MAX_BODY:
            return "oversize", None
        text = detail(json.loads(body),slug,code,title)
        return ("detail",text) if text else ("unverified",None)
    except HTTPError as e:
        if e.code in (401,403,429):
            stop.set()
        return str(e.code),None
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return "unavailable",None


def collect(db, limit):
    from role_data import patterns, expanded, clean
    from collections import Counter
    os.umask(0o077)
    ROOT.mkdir(mode=0o700,exist_ok=True)
    src = sqlite3.connect(db.resolve().as_uri()+"?mode=ro",uri=True)
    dst = sqlite3.connect(ROOT / "details.sqlite")
    dst.execute("""CREATE TABLE IF NOT EXISTS details (
        url TEXT PRIMARY KEY, board TEXT, employer TEXT, title TEXT, source TEXT, text TEXT, collected INTEGER)""")
    dst.execute("CREATE TEMP TABLE allowed (url TEXT PRIMARY KEY, title TEXT)")
    queue = []
    counts = Counter()
    sql = """SELECT b.id,b.system,b.settings,l.posting,l.description FROM boards b
             JOIN listings l ON b.id=l.board WHERE b.system IN ('smartrecruiters','workable','recruitee')
             AND json_extract(b.settings,'$[4]')=0 ORDER BY l.published DESC,l.id"""
    for board,system,settings,raw,blob in src.execute(sql):
        job = json.loads(raw)
        url,title = job["jobUrl"],job["title"]
        slug,owner,_,_,metadata_only = json.loads(settings)
        if metadata_only is not False or not url.startswith("https://"):
            continue
        row = (url,board,owner,title,system)
        if system=="smartrecruiters":
            match = URL.fullmatch(url)
            if not match or match[1].lower()!=slug.lower():
                continue
        dst.execute("INSERT OR IGNORE INTO allowed VALUES (?,?)",(url,title))
        if blob:
            text = plain(zlib.decompress(blob,-15).decode())
            dst.execute("INSERT OR REPLACE INTO details VALUES (?,?,?,?,?,?,?)", (*row,text,int(time.time())))
            counts["snapshot"]+=1
        elif system=="smartrecruiters":
            if dst.execute("SELECT 1 FROM details WHERE url=? AND title=?",(url,title)).fetchone():
                continue
            priority = 0 if any(r.search(clean(title)) for r in patterns+expanded) else 1 if TECH.search(title) else 2
            if priority<2:
                queue.append((priority,row))
    src.close()
    dst.execute("DELETE FROM details WHERE NOT EXISTS (SELECT 1 FROM allowed WHERE allowed.url=details.url AND allowed.title=details.title)")
    dst.commit()
    queue.sort(key=lambda x:x[0])
    print("Available", Counter(i for i,_ in queue),dict(counts),flush=True)
    stop = threading.Event()
    with futures.ThreadPoolExecutor(max_workers=4) as pool:
        for i in range(0,min(len(queue),limit),4):
            group = queue[i:min(i+4,limit)]
            start = time.monotonic()
            requests = [(row,pool.submit(fetch,(row[0],row[3]),stop)) for _,row in group]
            for row,task in requests:
                status,text = task.result()
                counts[status]+=1
                if text:
                    dst.execute("INSERT OR REPLACE INTO details VALUES (?,?,?,?,?,?,?)",(*row,text,int(time.time())))
            dst.commit()
            if i%40==0 or stop.is_set():
                print(i+len(group),dict(counts),flush=True)
            if stop.is_set() or (i>=8 and not counts["detail"]):
                break
            time.sleep(max(0,1-time.monotonic()+start))
    (ROOT/"last-run.json").write_text(json.dumps(dict(counts)))
    print("Finished",dict(counts),flush=True)
    dst.close()


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("db",type=Path)
    parser.add_argument("--limit",type=int,default=0,choices=range(0,3501),metavar="0..3500")
    args=parser.parse_args()
    collect(args.db,args.limit)
