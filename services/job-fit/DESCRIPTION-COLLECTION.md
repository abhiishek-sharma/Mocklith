# Job description collection

These local files support research only. [Coverage](description-coverage.json) reports extraction counts. The scorer, original SQLite index, frozen role splits and live job board are unchanged.

## First collection

The collector verified 956 of 974 targeted SmartRecruiters responses. The remaining 18 did not pass validation. The snapshot also contained 1,758 stored descriptions. Counts below reflect normalization, length, language and duplicate filters. The final column requires an extracted duty and at least two skills.

| Pool | Source | Distinct | Rich |
| --- | --- | ---: | ---: |
| Employer | SmartRecruiters | 599 | 375 |
| Employer | Workable | 1,510 | 836 |
| Employer | Recruitee | 28 | 12 |
| Historical | Djinni | 5,140 | 2,789 |
| Historical | Hacker News | 3,215 | 283 |
| Historical | MotherDuck | 14,958 | 8,447 |

All 8,447 rich MotherDuck descriptions have empty employer names. They are excluded from the employer-screened review list.

## Sources

* The employer snapshot contains Workable and Recruitee text already in the local index. The collector joins each listing to its board settings and requires an explicit false metadata-only flag. For missing SmartRecruiters descriptions, it requests only public postings on the [Posting API](https://developers.smartrecruiters.com/docs/posting-api). It verifies the employer slug, job ID, title, active state and public visibility. It retains the job and qualification sections only, skips redirects and stops the batch loop on 401, 403 or 429. Cached details are a point-in-time research sample. They do not establish that an opening remains available.
* The separate historical pool comes from [IT Job Postings Dataset (2023–2025) by djinni89](https://huggingface.co/datasets/djinni89/it-job-dataset-2023-2025/tree/cc13e05c1e92c1dc1b0aab8720b2a4fb730224db), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The file contains dates through September 2026. Its filename mentions AI modification without specifying the extent. Use for exploration only. It includes Hacker News entries that may cover multiple positions and many records without an employer. Keep attribution and this notice with any derived materials.

## Processing

The importer normalizes Unicode, strips HTML and masks common email addresses, links and phone numbers in processed bodies. Raw inputs can still contain contact information. Keep the entire private-descriptions directory local. It is excluded from Git, npm and Docker builds.

Require a title, at least 700 characters, 100 alphabetic words and five different common English terms. Within each pool keep the first copy of a body after normalizing case, punctuation and numbers. This heuristic may merge versions with different numeric requirements or miss paraphrases. A rich record has at least two extracted skills and a verbatim duty detected by Mocklith. The audit checks quoted duties against their source text. These are automated signals. A human has not validated each record.

Each private database has a corpus table with source, record ID or URL, employer, title, description and JSON features. For historical records source_date is the supplied posting date. For snapshot records it is the local collection timestamp in seconds. Each review ID file lists rich hashes with a named employer outside the previous role splits. Historical IDs also exclude snapshot text matches. Names can vary and the 154-description development sample may overlap. Review IDs require further checking before any training or independent evaluation. The title-based single-role counts measure coverage of existing label rules only.

## Rebuild locally

From services/job-fit use the [benchmark environment](V5-BENCHMARK.md) including fetched base weights and installed web dependencies. Set DB to the same frozen employer snapshot. A zero request limit processes stored descriptions only. A nonzero limit queries missing details, prioritizing the ten benchmark roles and then technology titles, with at most four starts per second. Use a fresh working directory for a new snapshot. Rebuilding replaces local research outputs.

```sh
umask 077
python -m unittest test_descriptions
python collect_descriptions.py "$DB" --limit 974
curl -fsSL --proto '=https' --proto-redir '=https' --max-filesize 88254241 \
  'https://huggingface.co/datasets/djinni89/it-job-dataset-2023-2025/resolve/cc13e05c1e92c1dc1b0aab8720b2a4fb730224db/historical_it_job_dataset_v2_privacy_safe_v6_ai_modified_candidate.csv' \
  -o private-descriptions/historical.csv
python prepare_descriptions.py historical
python prepare_descriptions.py snapshot
python audit_descriptions.py "$DB"
```

The historical import checks SHA-256 before parsing. Coverage for public endpoints varies as jobs change or expire. No model training runs in these commands.
