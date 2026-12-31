# Job matching for free early access

The application ranking service defaults to the original quantized Qwen3 0.6B reranker. The daily shortlist keeps V4. Screening is advisory. The existing eligibility checks and user confirmation still apply. This model is separate from Quill’s generative interview model.

## Application ranking

The comparison uses the same proxy labels and employer partitions as [V7](APPLICATION-BENCHMARK.md). We completed the validation activation cache, previously limited to four items. The last-token export reproduced all 96 stored validation logits. V8 bootstraps 12 fine-tuned decision heads on 120 training employers and averages their weights. Each bootstrap samples whole employer pairs. Validation on 48 other employers chose a 75% update, minimizing false flags at the existing 0.90 threshold, then maximizing paired wins, then minimizing Brier score.

| Model | Pairs ranked correctly out of 70 | Above threshold out of 140 | Wrong flags |
| --- | ---: | ---: | ---: |
| Original | 67 | 16 | 0 |
| V7 | 65 | 30 | 1 |
| V8 | 66 | 28 | 1 |

[Full results](v8-results.json). These are repeated development checks against inferred role labels. Sixteen flags with no errors are insufficient evidence for 99% precision on live applications. The original model flags fewer roles. Set FIT_APPLICATION_HEAD to v7 or v8 for an offline comparison.

## Shortlist skills

V8 downweights repeated employers and limits the weight of each supplemental class relative to replay data. [Training details](v8-skills-training.json) and [evaluation](v8-skills-results.json) use the same data and attribution as [V6](V6-BENCHMARK.md). The archived alternate-profile task rose from 3,043 to 3,047 correct out of 5,000. The app profile panel rose from 3,032 to 3,042. Original profiles lost two hits. On 203 jobs from separate employers, app profiles tied at 167. We left V8 opt-in via FIT_ADAPTER=roles-v8. On a separate 154-description panel, the regenerated V4 baseline differed by one backend case on generic profiles, 129 versus 130. That panel is excluded until reproduced. The original baseline assertion remains in place.

## Reproduce

Use the local training files from V6 and V7. Keep all source data private.

```sh
python application_vectors.py
python train_v8.py
python tune_skills.py "$work" "$CACHE"
FIT_ADAPTER=roles-v8 CHECK_APPLICATION=1 python check_http.py
```
