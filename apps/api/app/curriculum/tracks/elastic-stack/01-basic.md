---
title: The basics
level: basic
---

## The path of a log line
Logs on twenty servers are hard to search one by one, and a deleted container takes its logs with it. The Elastic Stack collects them in one place. A shipper such as Filebeat or Elastic Agent runs next to your application and reads its logs. Logstash or an ingest pipeline can change them on the way. Elasticsearch stores and searches them, and Kibana is the web page where you ask questions and draw charts. For small needs you can skip Logstash and send directly from the shipper to Elasticsearch. The shipper remembers how far it has read, so a short outage does not lose the lines, as long as the files still exist.

```yaml
filebeat.inputs:
  - type: filestream
    id: shop-logs
    paths:
      - /var/log/shop/*.log
output.elasticsearch:
  hosts: ["https://logs.example.com:9200"]
```

### Key points

- You can search all servers at once and follow a problem across them.

### Questions

Question: Why send logs to a central place instead of reading files on each server?
Answer: You can search all servers at once and follow a problem across them. The logs also survive when a server or container is removed, which is often exactly when you need them.

## Structured logs are easier to search
A line of free text is easy for a person and hard for a machine. A structured log is an event with named fields, normally one JSON object per line. Then you can ask for all errors of one service with a slow response, and you do not depend on the exact words. Use the same field names in every service. The Elastic Common Schema gives you a ready list, such as `service.name` and `log.level`. Add a request id or trace id so that you can collect all lines of one request. Do not log passwords, tokens or full card numbers, because many people can read the log system.

```python
import json

event = {
    "log.level": "error",
    "service.name": "checkout",
    "message": "payment refused",
    "http.response.status_code": 502,
    "trace.id": "a1b2c3",
}
print(json.dumps(event))
```

Output:
```text
{"log.level": "error", "service.name": "checkout", "message": "payment refused", "http.response.status_code": 502, "trace.id": "a1b2c3"}
```

### Key points

- You can filter, count and group by exact fields such as service, level or status code, without guessing the wording.

### Questions

Question: What can you do with structured logs that is hard with free text lines?
Answer: You can filter, count and group by exact fields such as service, level or status code, without guessing the wording. Shared field names also let one search cover many services.
