---
title: In depth
level: advanced
---

## Lifespan and shared resources
Some objects should exist once per process: an HTTP client with its connection pool, a database engine or a loaded machine learning file. Creating them per request is slow and can use up connections. Creating them at import time can fail in tests, or tie them to the wrong event loop. The `lifespan` function is the right place. The code before `yield` runs once before the first request, and the code after it runs at shutdown.

Remember that each worker process runs its own lifespan. With four workers you have four pools, so the total number of database connections is the pool size times the number of workers and machines. For the same reason, a counter or cache in memory is not shared between workers.

```python
from contextlib import asynccontextmanager
import httpx
from fastapi import FastAPI, Request


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with httpx.AsyncClient(timeout=5) as client:
        app.state.http = client
        yield


app = FastAPI(lifespan=lifespan)


@app.get("/status")
async def status(request: Request):
    res = await request.app.state.http.get("https://api.example.com/status")
    return {"upstream": res.status_code}
```

### Key points

- Each worker process has its own pool, so the app can open 10 times 4 times 3, or 120 connections.

### Questions

Question: Your pool size is 10, you run 4 workers on 3 machines, and the database refuses connections. Why?
Answer: Each worker process has its own pool, so the app can open 10 times 4 times 3, or 120 connections. Use smaller pools, fewer workers, or a shared connection pooler in front of the database.

## Background tasks or a real queue
`BackgroundTasks` runs a function after the response has been sent. It is handy for small work, such as writing a log entry. But it runs in the same process. If that process restarts, the task is lost, and there are no retries and no record of a failure. A heavy task also takes time and threads away from normal requests.

For work that must happen, such as a payment follow-up or a long video job, save a job in a queue with a separate worker. Return status 202 with an id, so the client can ask about progress. Queue systems may deliver a job more than once, so make the job safe to repeat, for example by checking an operation id before you act.

```python
@app.post("/exports", status_code=202)
def start_export(user: Annotated[User, Depends(current_user)], db: DbSession):
    job = ExportJob(user_id=user.id, status="waiting")
    db.add(job)
    db.commit()
    queue.enqueue("make_export", job_id=job.id)
    return {"job_id": job.id}


@app.post("/feedback", status_code=204)
def feedback(text: str, tasks: BackgroundTasks):
    tasks.add_task(write_audit_line, text)
```

### Key points

- It is not enough when the work must not be lost or takes a long time.

### Questions

Question: When is BackgroundTasks not good enough?
Answer: It is not enough when the work must not be lost or takes a long time. The task lives in the web process, so a restart loses it and there are no retries. Use a queue with a separate worker for that.

## Workers, CPU work and slow endpoints
Before you tune, find out what the endpoint waits for. If it waits on input and output, async code lets one process hold many requests. If it calculates in pure Python, async does not help, and threads help little in the standard build, because the global interpreter lock lets one thread run Python code at a time. Use more worker processes, a process pool or a separate service. Some libraries release the lock during heavy native work, and then threads do help.

More workers use more memory and more database connections, so set the count from measurements. Common hidden costs are N+1 queries, large lists returned without paging, and validating very large responses. Always set timeouts on outside calls. Without them, one slow partner service fills your threads or connections and takes your API down too.

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4
```

### Key points

- No, it will make things worse, because the calculation then blocks the event loop for all requests.

### Questions

Question: An endpoint resizes images in pure Python and is slow under load. Will changing it to async def help?
Answer: No, it will make things worse, because the calculation then blocks the event loop for all requests. CPU work needs more processes, a process pool or a separate worker service.
