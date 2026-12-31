"""Bounded, process-local LRU for public listings only. Never cache the candidate."""
from collections import OrderedDict
from hashlib import sha256
import numpy as np
from runtime import encode


class JobVectors:
    def __init__(self, capacity=4096):
        self.capacity = capacity
        self.cache = OrderedDict()

    def get(self, jobs):
        keys = [sha256(job.encode()).digest() for job in jobs]
        vectors = {key:self.cache[key] for key in keys if key in self.cache}
        missing = {key:job for key,job in zip(keys,jobs) if key not in vectors}
        if missing:
            vectors.update(zip(missing, encode(list(missing.values()))))
        for key in keys:
            # Copy the row so one hit doesn't keep a whole batch alive.
            if key not in self.cache:
                self.cache[key] = vectors[key].copy()
            self.cache.move_to_end(key)
            if len(self.cache) > self.capacity:
                self.cache.popitem(last=False)
        return np.stack([vectors[key] for key in keys])
