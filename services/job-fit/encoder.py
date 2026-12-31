import os
import torch
from torch import nn
from torch.nn.functional import normalize
from transformers import AutoModel, AutoTokenizer

torch.set_num_threads(2)
name = "sentence-transformers/all-MiniLM-L6-v2"
revision = "1110a243fdf4706b3f48f1d95db1a4f5529b4d41"
micro = os.getenv("FIT_MODEL", "mini") == "micro"
if micro:
    name = os.getenv("FIT_MICRO_PATH", "TaylorAI/bge-micro-v2")
    revision = "3edf6d7de0faa426b09780416fe61009f26ae589"
tokenizer = AutoTokenizer.from_pretrained(name, revision=revision)
base = AutoModel.from_pretrained(name, revision=revision).eval().requires_grad_(False)


@torch.no_grad()
def encode(texts):
    batch = tokenizer(texts, padding=True, truncation=True, max_length=256, return_tensors="pt")
    tokens = base(**batch).last_hidden_state
    return normalize((tokens * batch.attention_mask.unsqueeze(-1)).sum(1))


class Adapter(nn.Module):
    def __init__(self):
        super().__init__()
        self.project = nn.Linear(384, 32, bias=False)

    def forward(self, vectors):
        return normalize(torch.cat((vectors, self.project(vectors)), dim=1))
