# Five-person beta

Use this build for a supervised rehearsal first. Keep invitation and submission controls with the operator. The default configuration stays unchanged for ordinary installs.

## Start the candidate build

For a shared host, follow the [pilot setup](free-pilot.md#five-person-rehearsal) for credentials, private model storage and the authenticated gateway. Validate the rendered configuration with `python3 scripts/verify-pilot-compose.py`. On the intended host, add the beta overlay last.

```sh
docker compose -f docker-compose.yml -f docker-compose.quill.yml -f docker-compose.pilot.yml -f docker-compose.beta.yml up -d --build
```

Check that signed-out visits to both web and API are denied. Verify the API health response, the configured model in Learn, and the code runner separately. Use one API worker or sticky sessions for score reuse. To roll back, remove the last overlay and recreate the API with the earlier settings.

For a local installation of the updated npm package, run `mocklith start --beta --browser`. A prerelease tagged `-beta.` automatically uses this mode. The earlier 0.1.16 distribution predates these changes. Local installations need their own Ollama and installed models as described in [Free early access](free-pilot.md). The application passes no operator API key to testers. Use an isolated installation directory for a local rehearsal.

## What to expect

- Text interviews use local follow-ups. An eligible answer starts grading after submission. During the interview, **Open feedback** and **Review this answer** use the same work as the final report. A slow optional review returns after at most 20 seconds of server waiting. It can finish in the background. Retry without editing to reuse it. The app does not fabricate a grade on failure.
- Use **Review your answers now** to revisit the actual transcript even if the model is busy. This is a self-check. It shows no estimated score. Longer answers, code and custom providers can use a different assessment path.
- In Learn, compare your response with the example and inspect understanding, reasoning and clarity. Change a response to clear its displayed grade. Failed requests retain the draft for another attempt. Saved lesson progress reflects the most recent successful submission.
- Scores are practice feedback. Have a domain reviewer check disputed results before using them to change the evaluation rubric.

## Rehearse before inviting anyone

From `apps/api` with the API environment active and Qwen installed, run the following on an otherwise idle test machine with space for model memory, swap and browser caches.

```sh
PYTHONPATH=. python scripts/pilot_beta.py > beta-first.json
PYTHONPATH=. python scripts/pilot_beta.py --profiles 1 4 7 8 10 > beta-other-roles.json
```

The runner uses the real API in process with a disposable database. Five fictional participants each answer six questions. They request feedback on the second answer while continuing to practice. After the interview, all final reports compete with lesson checks. The requested interval is 32 seconds by default. Each failed stage is recorded, including optional reviews. A nonzero exit means a failure or a missed latency target. Do not count these as human feedback or deployed load tests.

The rehearsal targets p95 of 3 seconds per turn, 20 seconds per optional review and 60 seconds each for reports and lesson checks. Inspect every outcome in a cohort this small. Repeat with the actual deployment, browser, model and network before sending invitations. Include cold and warm sessions, slow responses and the retry path. Keep the pilot closed if a session is lost or mixed with another, if feedback is misleading, or if a stage repeatedly fails. Use the launch scorecard for the additional requirements on personal documents, real grading and satisfaction.
