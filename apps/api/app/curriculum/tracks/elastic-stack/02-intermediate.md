---
title: Going further
level: intermediate
---

## Text fields and keyword fields
A mapping says what type each field has. For words there are two main types. A `text` field is split into terms and made lower case, so you can search for a word inside a long message. A `keyword` field is stored as one exact value, so it is right for filters, sorting and counting by status, service or host. With the plain default mapping, a new string gets both: `status` as text and `status.keyword` as keyword. If you filter a text field with an exact `term` query, you often find nothing, because `ERROR` was stored as `error`. The type of an existing field cannot simply be changed. You create a new index with the right mapping and copy or re-send the data.

```json
{
  "mappings": {
    "properties": {
      "message": { "type": "text" },
      "service": { "type": "keyword" },
      "duration_ms": { "type": "long" }
    }
  }
}
```

### Key points

- A text field is analyzed when it is stored, so the saved term is error in lower case.

### Questions

Question: A term query for the exact value ERROR on a text field returns nothing, although such logs exist. Why?
Answer: A text field is analyzed when it is stored, so the saved term is error in lower case. A term query is not analyzed, so ERROR does not match. Use a keyword field for exact filters or a match query for text.

## Parsing logs on the way in
If you cannot change the application, you can turn its text lines into fields before they are stored. An ingest pipeline runs inside Elasticsearch and has processors: `dissect` splits lines with a fixed shape, `grok` uses patterns for lines that vary, and `date` reads the time. Always take the time from the log line. Otherwise the event gets the time of its arrival, and after a delay the order in Kibana is wrong. Plan for lines that do not match. Send them to a separate place with the error message, because a pipeline that fails without notice makes logs disappear just when something unusual happens. Test with real examples first.

```json
{
  "processors": [
    { "dissect": {
        "field": "message",
        "pattern": "%{time} %{log.level} %{service.name} %{text}" } },
    { "date": { "field": "time", "formats": ["ISO8601"] } }
  ],
  "on_failure": [
    { "set": { "field": "parse_error",
               "value": "{{ _ingest.on_failure_message }}" } }
  ]
}
```

### Key points

- After a delay or an outage, old events appear as new ones.

### Questions

Question: What goes wrong if the time stored for a log is the arrival time and not the time in the line?
Answer: After a delay or an outage, old events appear as new ones. The order of events is wrong, charts show false peaks, and you cannot match the logs with other systems.
