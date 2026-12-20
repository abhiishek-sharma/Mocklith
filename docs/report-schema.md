# Mocklith JSON Report Schema (`1.0.0`)

Every exported JSON report conforms to `schemaVersion: "1.0.0"` and contains **zero** API keys, credentials, or server secrets.

## Top-Level Fields

| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | Unique report UUID |
| `sessionId` | `string` | Associated local interview session ID |
| `schemaVersion` | `"1.0.0"` | Deterministic schema version |
| `simulatedAssessmentNotice` | `string` | Clarifies this is a practice simulation |
| `roleTitle` | `string` | Target job title |
| `overallScore` | `number (0-100)` | Weighted score computed from competency & technical scores |
| `technicalScore` | `number (0-100)` | Technical accuracy and depth score |
| `hiringRecommendation` | `"Strong Hire" \| "Hire" \| "Borderline" \| "Not Recommended"` | Deterministic band mapping (`>=85`, `>=70`, `>=52`, `<52`) |
| `problemSolvingEvaluation` | `string` | Narrative assessment of problem decomposition & trade-offs |
| `writtenCommunicationEvaluation` | `string` | Written clarity assessment (never spoken/vocal assessment) |
| `competencyScores` | `CompetencyScore[]` | Per-competency score, evidence level, and summary |
| `strengths` | `string[]` | Observed candidate strengths |
| `weaknesses` | `string[]` | Observed candidate weaknesses |
| `knowledgeGaps` | `string[]` | Missing concepts or domain gaps |
| `recommendations` | `string[]` | Actionable preparation guidance |
| `jobReadinessAssessment` | `string` | Readiness summary for target role |
| `questionEvaluations` | `QuestionEvaluation[]` | Per-question analysis with ideal answer and guidance |
| `generatedBy` | `{ providerId, model }` | Provider/model provenance (no keys) |
| `generatedAt` | `string (ISO-8601)` | Generation timestamp |
