# Mocklith job fit on an Oracle ARM VM

This optional private service compares one profile with up to 16 listings at a time. The main application runs the schedule, filters, decision rules, tracker and exports. Keeping only the encoder on Oracle does not keep a sleeping laptop's scans running.

The current default is **roles-v4**. See the [skills benchmark and retraining instructions](V4-BENCHMARK.md). Update the web app alongside the scorer for the expanded extractor and shortlist tie-breaker. Set FIT_ADAPTER=roles-v3 to restore the prior scorer. No version requires PyTorch for inference.

The [V5 comparison](V5-BENCHMARK.md) includes two optional CPU rerankers. For a private trial replace the build command below with `docker build --build-arg FIT_RERANKER=tiny -t mocklith-fit .`. Use `mini` for the slower alternative. Only the selected model is downloaded. The normal build leaves this feature off. Set `-e FIT_RERANKER=off` when recreating a trial container to disable it without rebuilding.

The updated web client detects the optional second pass through the authenticated score response when semantic scoring is enabled. It sends at most the 100 highest similarity listings to the same server at /rerank. Failure leaves the first pass intact. The second pass adjusts ordering only. Experience and required-skill checks still apply. When enabled, the server keeps up to 4,096 listing vectors in memory under hashes of the text. It never adds candidate profiles to that cache. Refresh listings and reparse saved profiles to pick up new skill names.

The [V6 skills-only experiment](V6-BENCHMARK.md) is available with `FIT_ADAPTER=roles-v6`. It remains opt-in because gains were small and uneven across roles.

See the [Qwen screening trial](APPLICATION-BENCHMARK.md) for optional Auto Apply screening. It requires a separate local graph and explicit selection in the preview. The standard shortlist still uses V4.

## Run the scorer

Build on an ARM64 machine with Docker. The image fetches two pinned, checksum-verified files from [MiniLM](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41) and runs a smoke test. Start with one worker and monitor actual CPU and memory. No GPU or external model key is required.

```sh
cd services/job-fit
docker build -t mocklith-fit .
export MOCKLITH_FIT_TOKEN="$(openssl rand -hex 32)"
docker run --detach --name mocklith-fit --restart unless-stopped \
  -p 127.0.0.1:8090:8090 -e MOCKLITH_FIT_TOKEN mocklith-fit
```

Persist the same token in the Mocklith server's private environment. Set MOCKLITH_FIT_URL=http://127.0.0.1:8090 on that server. For a remote desktop use a private tunnel to the VM, for example `ssh -N -L 8090:127.0.0.1:8090 user@host` from the desktop. Keep port 8090 private. Never package the token in npm, client code or browser storage. For shared installations provide individual access controls, throttling and body limits through a private gateway first.

Restart Mocklith and visit Jobs → Daily shortlist. Upload a résumé and select semantic scoring. The server sends only role query terms, skill tags and truncated listings. If disabled or unavailable, cards show Rules. Check the web provider box only with configured provider keys and an appropriate usage budget. Existing public startup feeds run independently. The web option uses existing search integrations, with no autonomous web browsing.

New or resaved shortlists run on the first available tick and then at 08:00 in the app server's timezone. Use TZ=Asia/Kolkata on a long-running server for India. An offline app catches up on restart. Existing watches expire after 30 days without access. Up to 200 filtered jobs are assessed. The first 12 appear in verdict order. The tracker and résumé stay in the originating browser. Upload again to enable plain-text export for older files. Review extracted lines, particularly PDF line breaks. Only complete bullet lists are rearranged. No job applications are submitted by the scorer.

## Optional personal Gmail connection

Use a single-user private Mocklith instance only. Create a dedicated OAuth desktop client with Gmail API enabled. Authorize exactly [gmail.readonly](https://developers.google.com/workspace/gmail/api/auth/scopes) with offline access. This grants read access across the mailbox. The query limits processing to the newest 40 messages under the Mocklith label within seven days. Create that label and a filter for alerts and trusted application outcomes. No messages are sent or marked read.

After opening Daily shortlist, get the private value of mocklith-job-watch-id-shortlist from browser local storage. Treat it as a secret. Set the following on the Mocklith server only and restart. Never place Gmail credentials on the scoring service.

```sh
MOCKLITH_GMAIL_WATCH_ID=<private shortlist ID>
MOCKLITH_GMAIL_CLIENT_ID=<OAuth client ID>
MOCKLITH_GMAIL_CLIENT_SECRET=<OAuth secret>
MOCKLITH_GMAIL_REFRESH_TOKEN=<read-only refresh token>
MOCKLITH_MAIL_EMPLOYERS='{"careers.example.com":"Example"}'
```

Use exact authenticated sender domains and exact saved employer names. Only supported HTML job links from LinkedIn, Wellfound and Instahyre are extracted. Title-only matches can be excluded by location, salary or skill filters. Redirects and unknown templates may be missed. Rejections require authenticated mail, an exact supported subject naming the company, explicit rejection language, a newer message and a single non-saved application at that company in Applied or They replied state. The Jobs page reconciles on open and every five minutes. Correct errors using the status selector. Disconnect by revoking the Google grant, removing these variables and stopping the shortlist to clear cached results.

## Reproduce and evaluate

In a Python environment install requirements.txt, run `python fetch.py`, then `python check_http.py` and `python benchmark.py`. For the original synthetic pilot only, install torch 2.16.0 and transformers 4.57.6 separately and run `python train.py` to regenerate pilot.safetensors. Set FIT_MODEL=micro for the untuned [BGE Micro](https://huggingface.co/TaylorAI/bge-micro-v2) comparison.

The original pilot’s 12,288-weight projection is trained over frozen MiniLM embeddings using 20 synthetic pairs for ten profiles. Ten additional phrases for those same profiles are held out. The ARM int8 model selected 8/10 correct profiles without adaptation and 10/10 with adaptation. Two of 90 unrelated pairs exceeded 0.45 after adaptation. This small test measures choosing a profile for a job, not production shortlist accuracy or hiring outcomes. Scores are similarities, never probabilities. Validate thresholds on consented, independently labeled jobs split by employer and candidate before broad use. No mailbox or user training data is included.

See [description collection](DESCRIPTION-COLLECTION.md) for the separate offline datasets, quality filters and source attribution.
