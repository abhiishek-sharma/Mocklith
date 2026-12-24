---
title: In depth
level: advanced
---

## Fast scaling can break what is behind it
Functions scale quickly, but your database does not. If a thousand copies start, each may open a connection, and a relational database refuses new ones long before that. The failure then spreads to every other user of the database. Limit how many copies may run at once, and put a queue in front, so that a peak waits instead of hitting the database. A connection proxy shares a few connections between many copies. Remember that limits also exist per account: one busy function can use the whole allowance, and others in the same account are refused. So reserve a part for important functions. Watch refused calls and the age of the oldest waiting event, not only errors.

```yaml
# AWS SAM
Resources:
  ImportOrders:
    Type: AWS::Serverless::Function
    Properties:
      Handler: app.handler
      Runtime: python3.13
      Timeout: 30
      ReservedConcurrentExecutions: 20
      Events:
        Orders:
          Type: SQS
          Properties:
            Queue: !GetAtt OrdersQueue.Arn
            BatchSize: 10
```

### Key points

- Too many copies opened connections to the database at once and overloaded it.

### Questions

Question: Traffic rises ten times. The functions scale without a problem, but the whole system goes down. What probably happened, and what helps?
Answer: Too many copies opened connections to the database at once and overloaded it. Limit the concurrency, put a queue in front of the work and share connections through a proxy.

## Many functions, one process
A business process often has several steps, such as reserve, pay and ship. If functions call each other directly, the first one waits and you pay for its idle time, and nobody knows what to do when step three fails. Passing events between functions is looser, but the whole process is then written down nowhere. For steps with an order, use a workflow service, which keeps the state, repeats failed steps, and starts the undo steps when one cannot succeed. Also decide on the size. Forty tiny functions are hard to test and deploy, and one giant function gets every permission. Group code that changes together. The code itself moves easily to a container if you keep business logic apart from the handler. The connections to the provider's events are harder to move.

### Key points

- You pay for functions that only wait, timeouts add up, and a failure in the middle leaves the work half done with no clear owner.

### Questions

Question: Why is it a problem when one function calls the next and waits for its answer, over several steps?
Answer: You pay for functions that only wait, timeouts add up, and a failure in the middle leaves the work half done with no clear owner. A workflow service or events with stored state handles retries and undo steps.
