"""Offline estimator. No account, API key, model request or candidate input.

Source for the per-million token rates and free quota, checked 2026-12-29:
https://developers.cloudflare.com/workers-ai/platform/pricing/
Verify current availability and billable output (including reasoning) before use.
"""

import argparse
import math

FREE = 10_000
RATES = {
    "granite-4.0-h-micro": (1542, 10158),
    "glm-4.7-flash": (5500, 36400),
    "llama-3.3-70b-instruct-fp8-fast": (26668, 204805),
}


def positive(text):
    n = int(text)
    if n <= 0:
        raise argparse.ArgumentTypeError("Enter a positive integer")
    return n


def estimate(tokens_in, tokens_out, calls, sessions, rates):
    debit = (tokens_in * rates[0] + tokens_out * rates[1]) * calls / 1_000_000
    return debit * sessions, math.floor(0.8 * FREE / debit)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sessions", type=positive, default=100)
    parser.add_argument("--calls", type=positive, default=6)
    parser.add_argument("--input", type=positive, default=1500)
    parser.add_argument("--output", type=positive, default=42)
    args = parser.parse_args()
    print("Model, estimated neurons per day, sessions with 20% quota reserved")
    for model, rates in RATES.items():
        daily, sessions = estimate(args.input, args.output, args.calls, args.sessions, rates)
        print(f"{model}, {daily:.1f}, {sessions}")
