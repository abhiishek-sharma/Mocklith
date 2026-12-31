"""Local transport smoke test using an ephemeral port. No data leaves the host."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
import secrets
import socket
import threading
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import uvicorn

token = secrets.token_hex(32)
os.environ["MOCKLITH_FIT_TOKEN"] = token
server = uvicorn.Server(uvicorn.Config("api:app", log_level="warning"))
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    address = "http://127.0.0.1:%d/score" % sock.getsockname()[1]
    worker = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
    worker.start()
    try:
        for _ in range(600):
            if server.started:
                break
            time.sleep(.1)
        for count, key, expected in [(2, "wrong", 401), (17, token, 422), (2, token, 200)]:
            body = json.dumps({"profile": "Python APIs", "jobs": ["Python API engineer"] + ["Sous chef"] * (count-1)})
            req = Request(address, data=body.encode(), headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
            try:
                with urlopen(req, timeout=10) as response:
                    assert response.status == expected
                    payload = json.load(response)
                    assert payload["adapter"] == os.getenv("FIT_ADAPTER", "roles-v4")
                    scores = payload["scores"]
                    assert scores[0] > scores[1]
            except HTTPError as error:
                assert error.code == expected != 200
            print("passed", expected)
        if os.getenv("FIT_ADAPTER", "roles-v4") in ("roles-v4","roles-v6","roles-v8"):
            def request(tags, hidden, jobs):
                data = json.dumps(dict(profile="QA engineer Selenium", jobs=jobs, skill_tags=tags, skills_only=hidden))
                req = Request(address, data=data.encode(), headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
                with urlopen(req, timeout=10) as response:
                    return json.load(response)
            tags = [["Test automation", "Selenium", "JUnit"], ["CRM", "Prospecting"]]
            jobs = ["Sales account executive", "QA engineer"]
            first = request(tags, True, jobs)["scores"]
            assert first == request(tags, True, jobs[::-1])["scores"] and first[0] > first[1]
            standard = request(tags, False, jobs)
            assert standard["scores"][0] < standard["scores"][1]
            assert standard["skill_affinity"][0] > standard["skill_affinity"][1]
            for invalid in [tags[:1], [[], []]]:
                try:
                    request(invalid, True, jobs)
                    raise AssertionError("invalid skill tags accepted")
                except HTTPError as error:
                    assert error.code == 422
            print("passed", payload["adapter"], "skills-only isolation, tag validation and full scoring")
        if os.getenv("CHECK_APPLICATION") == "1":
            sample = {"profile": "Python developer with SQL", "document": "Python, SQL\nDevelop Python database applications.", "shared": .4}
            for key,count,expected in [("bad",1,401),(token,17,422),(token,1,200)]:
                req = Request(address.replace("/score","/application-fit"),
                              data=json.dumps({"pairs":[sample]*count}).encode(),
                              headers={"Authorization":"Bearer "+key, "Content-Type":"application/json"})
                try:
                    with urlopen(req,timeout=60) as res:
                        out=json.load(res)["scores"]
                        assert expected==res.status and len(out)==count and all(0<=s<=1 for s in out)
                except HTTPError as err:
                    assert err.code==expected!=200
            def preview_call(path, key, body, expected):
                req = Request(
                    address.replace("/score", path),
                    data=json.dumps(body).encode(),
                    headers={"Authorization": "Bearer " + key,
                             "Content-Type": "application/json", "Prefer": "respond-async"},
                )
                try:
                    with urlopen(req, timeout=20) as res:
                        assert res.status in expected
                        assert res.headers["Cache-Control"] == "no-store"
                        return json.load(res)
                except HTTPError as err:
                    assert err.code in expected

            result = preview_call("/application-fit", token, {"pairs": [sample]}, {202})
            assert set(result) == {"ticket"}
            preview_call("/application-fit/status", "bad", result, {401})
            preview_call("/application-fit/status", token, {"ticket": "x" * 32}, {410})
            deadline = time.monotonic() + 145
            while True:
                assert time.monotonic() < deadline
                response = preview_call("/application-fit/status", token, result, {200, 202})
                if "scores" in response:
                    assert len(response["scores"]) == 1 and 0 <= response["scores"][0] <= 1
                    break
                assert response == result
            preview_call("/application-fit/status", token, result, {410})
            print("passed private preview admission, polling and single retrieval")

            def simulate_user(number):
                entry = dict(sample, profile=f"Python developer with {number} years of SQL")
                req = Request(address.replace("/score", "/application-fit"),
                    data=json.dumps({"pairs":[entry]}).encode(),
                    headers={"Authorization":"Bearer "+token, "Content-Type":"application/json"})
                with urlopen(req, timeout=45) as res:
                    return json.load(res)["scores"][0]
            with ThreadPoolExecutor(max_workers=5) as pool:
                scores=list(pool.map(simulate_user,range(1,6)))
            assert len(scores)==5 and all(0<=score<=1 for score in scores)
            print("passed five concurrent application scores, authorization and request limits")
        mode = os.getenv("FIT_RERANKER", "off")
        for count, key, expected in [(2, "bad", 401), (101, token, 422), (100, token, 404 if mode=="off" else 200)]:
            body = json.dumps({"profile": "Python API development",
                               "jobs": ["Backend Python API developer","Pastry chef"] * (count // 2) + ["QA"] * (count % 2)})
            req = Request(address.replace("/score", "/rerank"), data=body.encode(),
                          headers={"Authorization":"Bearer " + key, "Content-Type":"application/json"})
            try:
                with urlopen(req, timeout=30) as response:
                    assert expected == 200
                    results = json.load(response)
                    assert results["reranker"] == mode and len(results["adjustments"]) == count
                    assert results["adjustments"][0] > results["adjustments"][1]
            except HTTPError as error:
                assert error.code == expected != 200
        print("passed reranker", mode)
    finally:
        server.should_exit = True
        worker.join(5)
