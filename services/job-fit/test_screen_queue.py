import asyncio
import threading
import unittest

from screen_queue import Busy, ScreeningQueue


class QueueTests(unittest.IsolatedAsyncioTestCase):
    def queue(self, score, capacity=24):
        queue = ScreeningQueue(score, capacity)
        self.addCleanup(queue.executor.shutdown)
        return queue

    async def test_order_and_deduplication_with_no_retained_results(self):
        calls = []

        def score(x):
            calls.append(x)
            return x * 2

        queue = self.queue(score)
        self.assertEqual(await queue.run([(1,), (3,), (1,)]), [2, 6, 2])
        self.assertEqual(await queue.run([(1,)]), [2])
        self.assertEqual(calls, [1, 3, 1])
        self.assertFalse(queue.pending)

    async def test_disconnect_and_saturation(self):
        gate = threading.Event()
        calls = []

        def score(x):
            calls.append(x)
            gate.wait(3)
            return x

        queue = self.queue(score, capacity=2)
        a, b = (asyncio.create_task(queue.run([(7,)])) for _ in range(2))
        await asyncio.sleep(0)
        try:
            with self.assertRaises(Busy):
                await queue.run([(8,)])
            a.cancel()
            with self.assertRaises(asyncio.CancelledError):
                await a
            with self.assertRaises(TimeoutError):
                await queue.run([(7,)], timeout=0.001)
        finally:
            gate.set()
        self.assertEqual(await b, [7])
        self.assertEqual(calls, [7])
        self.assertEqual(queue.active, 0)
        self.assertFalse(queue.pending)

    async def test_error_releases_capacity(self):
        queue = self.queue(int, capacity=1)
        with self.assertRaises(ValueError):
            await queue.run([("oops",)])
        self.assertEqual(await queue.run([("3",)]), [3])


class TicketTests(unittest.IsolatedAsyncioTestCase):
    def tickets(self, score, **kwargs):
        from screen_queue import PreviewTickets

        queue = ScreeningQueue(score)
        self.addCleanup(queue.executor.shutdown)
        tickets = PreviewTickets(queue, **kwargs)
        self.addAsyncCleanup(tickets.close)
        return tickets

    async def test_wait_then_return_exactly_once_and_preserve_order(self):
        gate = threading.Event()

        def score(x):
            gate.wait(2)
            return x

        store = self.tickets(score, capacity=2)
        first = store.submit([(1,), (2,)])
        second = store.submit([(3,)])
        try:
            with self.assertRaises(Busy):
                store.submit([(4,)])
            self.assertIsNone(await store.poll(first, wait=0.001))
            with self.assertRaises(KeyError):
                await store.poll("invalid")
        finally:
            gate.set()
        self.assertEqual(await store.poll(second), [3])
        self.assertEqual(await store.poll(first), [1, 2])
        with self.assertRaises(KeyError):
            await store.poll(first)
        self.assertFalse(store.tasks)

    async def test_cancel_does_not_cancel_another_batch(self):
        store = self.tickets(int)
        one = store.submit([("1",)])
        two = store.submit([("1",)])
        await asyncio.sleep(0)
        store.discard(one)
        with self.assertRaises(KeyError):
            await store.poll(one)
        self.assertEqual(await store.poll(two), [1])

    async def test_evict_unclaimed_score_and_consume_failure(self):
        store = self.tickets(int, retention=0.03)
        ticket = store.submit([("3",)])
        await store.tasks[ticket]
        await asyncio.sleep(0.06)
        self.assertFalse(store.tasks)
        with self.assertRaises(Busy):
            await store.poll(store.submit([("bad",)]))
        self.assertFalse(store.tasks)

    async def test_abandoned_work_stops_before_entering_the_model(self):
        entered = threading.Event()
        gate = threading.Event()
        calls = []

        def score(x):
            calls.append(x)
            entered.set()
            gate.wait(3)
            return x

        store = self.tickets(score)
        first = store.submit([(1,)])
        try:
            self.assertTrue(await asyncio.to_thread(entered.wait, 1))
            other = store.submit([(2,), (3,)])
            self.assertIsNone(await store.poll(other, wait=0.01))
            store.discard(other)
            await asyncio.sleep(0)
            await asyncio.sleep(0)
        finally:
            gate.set()
        self.assertEqual(await store.poll(first), [1])
        self.assertEqual(await store.poll(store.submit([(4,)])), [4])
        self.assertEqual(calls, [1, 4])
