"""Fair local scoring. Never retain a candidate profile after the last consumer."""

import asyncio
import secrets
from concurrent.futures import ThreadPoolExecutor


class Busy(Exception):
    pass


class ScreeningQueue:
    """Run one pair per turn so a large preview cannot own the entire queue."""

    def __init__(self, score, capacity=24, workers=1):
        self.score = score
        self.capacity = capacity
        self.active = 0
        self.executor = ThreadPoolExecutor(
            max_workers=workers, thread_name_prefix="application-fit"
        )
        self.pending = {}
        self.waiters = {}

    def _finished(self, key, future):
        if self.pending.get(key) is future:
            del self.pending[key]
        if not future.cancelled():
            future.exception()  # The last waiter may already have disconnected.

    async def pair(self, key):
        # Only the ASGI event loop touches the map. Simultaneous identical
        # computations may share a score, never an application decision.
        future = self.pending.get(key)
        if future is None:
            if len(self.pending) >= self.capacity:
                raise Busy
            future = asyncio.get_running_loop().run_in_executor(
                self.executor, self.score, *key
            )
            self.pending[key] = future
            future.add_done_callback(lambda done: self._finished(key, done))
        self.waiters[future] = self.waiters.get(future, 0) + 1
        try:
            return await asyncio.shield(future)
        finally:
            self.waiters[future] -= 1
            if not self.waiters[future]:
                del self.waiters[future]
                # A queued computation can be dropped if nobody needs it. An
                # already running native call must finish on the worker.
                if not future.done():
                    future.cancel()
            # Already-completed futures can return before callbacks run.
            # Never delete a newer computation for the same pair.
            if future.done():
                self._finished(key, future)

    async def run(self, keys, timeout=42):
        if self.active >= self.capacity:
            raise Busy
        self.active += 1
        try:
            async with asyncio.timeout(timeout):
                scores = {}
                for key in keys:
                    if key not in scores:
                        scores[key] = await self.pair(key)
                return [scores[key] for key in keys]
        finally:
            self.active -= 1


class PreviewTickets:
    """Short-lived private batch handles. Only the running task holds the inputs."""

    def __init__(self, queue, lifetime=135, retention=15, capacity=48):
        self.queue = queue
        self.lifetime = lifetime
        self.retention = retention
        self.capacity = capacity
        self.tasks = {}

    def submit(self, keys):
        if len(self.tasks) >= self.capacity or self.queue.active >= self.queue.capacity:
            raise Busy
        ticket = secrets.token_urlsafe(24)
        task = asyncio.create_task(self._score(keys))
        self.tasks[ticket] = task
        # Enforce expiry even when a browser leaves without making another request.
        handle = asyncio.get_running_loop().call_later(
            self.lifetime + self.retention, self.discard, ticket
        )
        task.add_done_callback(lambda done: self._completed(ticket, handle))
        return ticket

    def _completed(self, ticket, handle):
        handle.cancel()
        if ticket in self.tasks:
            asyncio.get_running_loop().call_later(self.retention, self.discard, ticket)

    async def _score(self, keys):
        try:
            return await self.queue.run(keys, timeout=self.lifetime)
        except (Busy, TimeoutError, OSError, ValueError, RuntimeError):
            # Never retain model exceptions and their tracebacks in the result store.
            return None

    async def poll(self, ticket, wait=3):
        task = self.tasks.get(ticket)
        if task is None:
            raise KeyError(ticket)
        done, _ = await asyncio.wait([task], timeout=wait)
        if not done:
            return None
        if self.tasks.pop(ticket, None) is not task or task.cancelled():
            raise KeyError(ticket)
        values = task.result()
        if values is None:
            raise Busy
        return values

    def discard(self, ticket):
        task = self.tasks.pop(ticket, None)
        if task is not None:
            task.cancel()

    async def close(self):
        tasks = list(self.tasks.values())
        for ticket in list(self.tasks):
            self.discard(ticket)
        await asyncio.gather(*tasks, return_exceptions=True)
