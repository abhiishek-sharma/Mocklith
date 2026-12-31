import time
import numpy as np
from examples import rows
from runtime import encode, adapt, load_projection

weights = load_projection("roles-v3")
previous = load_projection("roles-v2")

profiles = encode([r[0] for r in rows])
jobs = encode([r[3] for r in rows])
for label, transform in [("base", lambda x: x), ("pilot", adapt), ("roles-v2", lambda x: adapt(x, previous)), ("roles-v3", lambda x: adapt(x, weights))]:
    scores = transform(jobs) @ transform(profiles).T
    print(label, "top1", (scores.argmax(1) == np.arange(len(rows))).sum(),
          "of", len(rows), "off-diagonal >= .45", ((scores >= .45) & ~np.eye(len(rows), dtype=bool)).sum())
start = time.perf_counter()
adapt(encode(["Backend engineer Python SQL"] + [r[3] * 35 for r in rows]), weights)
print("10 long listings in seconds", round(time.perf_counter() - start, 3))
