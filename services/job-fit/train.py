"""Synthetic role alignment pilot. Fourth column reserved for evaluation."""
from pathlib import Path
import torch
from safetensors.torch import save_file
from encoder import Adapter, encode, base, micro

from examples import rows

torch.manual_seed(42)
profiles, a, b, test = [encode(list(column)) for column in zip(*rows)]
adapter = Adapter()
optimizer = torch.optim.AdamW(adapter.parameters(), lr=0.004)
target = torch.arange(len(rows))


def evaluate(p, jobs):
    scores = jobs @ p.T
    print("held-out top1", int((scores.argmax(1) == target).sum()), "/", len(rows),
          "positive mean", round(scores.diag().mean().item(), 3),
          "false strong at .45", int(((scores >= .45) & ~torch.eye(len(rows), dtype=torch.bool)).sum()))


print(sum(p.numel() for p in base.parameters()), "frozen parameters")
evaluate(profiles, test)
if micro:
    raise SystemExit(0)
for _ in range(24):
    logits = adapter(torch.cat([a,b])) @ adapter(profiles).T
    loss = torch.nn.functional.cross_entropy(logits * 10, target.repeat(2))
    optimizer.zero_grad()
    loss.backward()
    optimizer.step()
evaluate(adapter(profiles).detach(), adapter(test).detach())
output = Path(__file__).with_name("pilot.safetensors")
save_file(adapter.state_dict(), output)
output.chmod(0o644)
