---
title: In depth
level: advanced
---

## Head sampling and tail sampling
Keeping every trace of a busy system costs a lot, and most traces are normal. Head sampling decides at the start of a request, for example to keep 5 percent. It is cheap, and the decision travels with the context, so traces are complete. But it decides before it knows whether the request will fail, so it loses most of the rare errors. Tail sampling waits for the whole trace and then keeps the slow and failed ones. It needs a Collector that holds spans in memory for some seconds, and all spans of a trace must reach the same instance. So you need a first layer that routes by trace id. Count request and error rates with metrics, not from sampled traces.

```yaml
processors:
  tail_sampling:
    decision_wait: 10s
    policies:
      - name: errors
        type: status_code
        status_code: { status_codes: [ERROR] }
      - name: slow
        type: latency
        latency: { threshold_ms: 1000 }
      - name: some-normal
        type: probabilistic
        probabilistic: { sampling_percentage: 2 }
```

### Key points

- The decision depends on the whole trace, for example whether any span failed or how long it took.

### Questions

Question: Why does tail sampling need all spans of a trace to arrive at the same Collector instance?
Answer: The decision depends on the whole trace, for example whether any span failed or how long it took. If the spans are split over instances, each sees only a part and can decide wrongly, so traces are routed by trace id first.

## Attributes, conventions and cost
Semantic conventions are agreed names, such as `http.request.method` and `service.name`. When all teams use them, one dashboard works for every service and a query can cross languages. Treat attributes on metrics and on spans differently. Every new combination of metric attributes makes a new time series, so a user id on a metric is expensive. On a span it is only one more value, so detail belongs there. An exemplar joins the two: a metric keeps the trace id of an example request, and you can go from a peak on a chart to a real trace. Baggage passes your own values to other services, but they travel in headers, so never put secrets or private data there.

```python
from opentelemetry import metrics

meter = metrics.get_meter("checkout")
orders = meter.create_counter("shop.orders", unit="{order}")


def order_placed(payment_method):
    orders.add(1, {"payment.method": payment_method})
```

### Key points

- A metric makes one time series for each combination of attributes, so many customers mean many series and high cost.

### Questions

Question: Why is a customer id acceptable as a span attribute but a problem as a metric attribute?
Answer: A metric makes one time series for each combination of attributes, so many customers mean many series and high cost. A span is a single event anyway, so an extra value on it adds little.
