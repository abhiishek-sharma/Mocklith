---
title: Project: bookings for a small gym
level: advanced
---

## A booking service step by step
We build the storage for a gym with classes. Members see the classes of a day, book a place, cancel, and see their bookings. A class has a limited number of places, and nobody may book twice. The project uses most ideas of this course: item collections, an inverted index, a transaction, conditions, a stream and tests.

### Step 1: access patterns

| No. | Pattern | Key |
|---|---|---|
| 1 | classes of a gym on a day | index 1: `GYM#g1`, time begins with the day |
| 2 | one class with its bookings | table: `CLASS#c7` |
| 3 | bookings of a member, next first | index 2: `MEMBER#m1`, by start time |
| 4 | book: limited places, once for each member | transaction |
| 5 | cancel: give the place back | transaction |

### Step 2: items

```text
class    PK=CLASS#c7  SK=#META       starts, title, places_left
                      GSI1PK=GYM#g1  GSI1SK=2026-03-01T18:00#c7
booking  PK=CLASS#c7  SK=BOOKING#m1  title, starts
                      GSI2PK=MEMBER#m1  GSI2SK=2026-03-01T18:00#c7
```

The booking has a fixed key made of class and member. So a second booking of the same member has the same key, and `attribute_not_exists` refuses it. Title and start time are copied into the booking, because the member's list shows them. If a class is moved, all its bookings must be updated. There are at most some dozens of them, and they are in one collection.

### Step 3: the writes

Write functions that only build the request. They can be tested without a network.

```python
def booking_request(table, class_id, member_id, title, starts):
    pk = {"S": f"CLASS#{class_id}"}
    return [
        {"Update": {
            "TableName": table,
            "Key": {"PK": pk, "SK": {"S": "#META"}},
            "UpdateExpression": "SET places_left = places_left - :one",
            "ConditionExpression": "places_left >= :one",
            "ExpressionAttributeValues": {":one": {"N": "1"}},
        }},
        {"Put": {
            "TableName": table,
            "Item": {
                "PK": pk,
                "SK": {"S": f"BOOKING#{member_id}"},
                "GSI2PK": {"S": f"MEMBER#{member_id}"},
                "GSI2SK": {"S": f"{starts}#{class_id}"},
                "title": {"S": title},
            },
            "ConditionExpression": "attribute_not_exists(PK)",
        }},
    ]


def reason(codes):
    if codes[0] == "ConditionalCheckFailed":
        return "class is full"
    if codes[1] == "ConditionalCheckFailed":
        return "already booked"
    return "try again"


request = booking_request("gym", "c7", "m1", "Yoga", "2026-03-01T18:00")
print([next(iter(action)) for action in request])
print(request[1]["Put"]["Item"]["SK"])
print(reason(["None", "ConditionalCheckFailed"]))
print(reason(["TransactionConflict", "None"]))
```

Output:
```text
['Update', 'Put']
{'S': 'BOOKING#m1'}
already booked
try again
```

The real call catches `TransactionCanceledException` and reads the codes from `error.response["CancellationReasons"]`. The order of the reasons is the order of the actions. If the class is full **and** the member already has a place, both conditions fail. Then the message "class is full" would be wrong for a person who repeats a request. So check the second code first in real code. Finding such cases is what the tests are for.

### Step 4: cancel

A transaction deletes the booking with the condition `attribute_exists(PK)` and adds one to `places_left`. Without the condition, two clicks on "cancel" would give back two places.

### Step 5: reads

```python
from boto3.dynamodb.conditions import Key


def classes_of_day(table, gym_id, day):
    return table.query(
        IndexName="GSI1",
        KeyConditionExpression=Key("GSI1PK").eq(f"GYM#{gym_id}")
        & Key("GSI1SK").begins_with(day),
    )["Items"]


def next_bookings(table, member_id, now, count=20):
    return table.query(
        IndexName="GSI2",
        KeyConditionExpression=Key("GSI2PK").eq(f"MEMBER#{member_id}")
        & Key("GSI2SK").gte(now),
        Limit=count,
    )["Items"]
```

The index may be a moment behind. After a booking, show the new entry from the answer of the booking call and do not read the list again at once. The number of places in the list of classes can be old too. This does no harm, since the condition decides at the moment of booking.

### Step 6: follow-up work

A stream function reacts to new bookings with a confirmation mail and to deleted ones with a message to the first member on a waiting list. The mail service gets the key of the booking as its request id, so a repeated record sends no second mail.

### Step 7: tests

1. Test the builders and `reason` as above.
2. Start DynamoDB Local in the test run, create the table from the same definition as in production, and run the real calls.
3. The most important test: a class with 5 places and 20 threads that book at the same time. Exactly 5 must succeed, `places_left` must be 0, and there must be 5 booking items.

Keep the definition of the table in your infrastructure code and not in the program.

### Exercise

The gym wants: a member may have at most 3 future bookings. Extend the design.

### Solution

Counting in an index before booking is not safe, because two requests can both see 2. Add an item `PK=MEMBER#m1, SK=#META` with `open_bookings`. The booking transaction gets a third action: `SET open_bookings = open_bookings + :one` with the condition `open_bookings < :three`. Cancelling subtracts one. When a class is over, its bookings no longer count as future ones, so a job after each class lowers the numbers of its members, with a mark on the booking so that it happens once.

### Key points

- Build keys so that the rule "only once" follows from the primary key.
- One transaction with two conditions protects the limit and the uniqueness.
- Keep request builders free of network calls, and test the race with real parallel calls.
- Index reads may be old, so the condition at the write must decide.

### Questions

Question: How does this design prevent overbooking?
Answer: The number of free places is lowered with the condition that at least one is left, in the same transaction as the booking item. DynamoDB runs changes to one item one after another, so the sixth booking for five places fails and writes nothing.

Question: Why is the booking stored under the class and not under the member?
Answer: The class and its bookings are read together, and the key class plus member makes a second booking impossible. The list for the member comes from a global index. The other way round would work too, with the index for the class.

Question: Which test gives you confidence in the booking logic?
Answer: A test with real parallel calls against a local DynamoDB: many threads book a class with few places. The number of successes, the free places and the number of booking items must fit together. A test with single calls would not find a race.
