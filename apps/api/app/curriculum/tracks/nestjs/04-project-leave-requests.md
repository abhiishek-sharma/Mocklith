---
title: Project, a service for leave requests
level: advanced
---

## Project part 1: rules, state and storage
Employees ask for days off, and their manager says yes or no. This small service contains what real ones contain: states that may change only in certain ways, a limit that must hold under competition, rights for single records, and messages. Build it along the text.

### The rules

1. An employee requests leave from a first to a last day. The days must not overlap with another open or approved request of the same person.
2. Each person has a number of days per year. Approved days may never exceed it.
3. Only the manager of the person can approve or reject, and not the person.
4. The employee can cancel until the first day.
5. The employee gets a mail about each decision.

### Pure rules first

The allowed changes of state are a table. Write them without Nest, so that they can be tested in milliseconds:

```typescript
type State = 'open' | 'approved' | 'rejected' | 'cancelled';
type Action = 'approve' | 'reject' | 'cancel';

const NEXT: Record<State, Partial<Record<Action, State>>> = {
  open: { approve: 'approved', reject: 'rejected', cancel: 'cancelled' },
  approved: { cancel: 'cancelled' },
  rejected: {},
  cancelled: {},
};

export function nextState(state: State, action: Action): State {
  const next = NEXT[state][action];
  if (!next) throw new Error(`Cannot ${action} a request that is ${state}`);
  return next;
}

export function workingDays(first: string, last: string): number {
  const day = new Date(`${first}T00:00:00Z`);
  const end = new Date(`${last}T00:00:00Z`);
  let count = 0;
  while (day <= end) {
    const weekday = day.getUTCDay();
    if (weekday !== 0 && weekday !== 6) count += 1;
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return count;
}

console.log(nextState('open', 'approve'), nextState('approved', 'cancel'));
console.log(workingDays('2026-05-01', '2026-05-11'));
try {
  nextState('rejected', 'approve');
} catch (error) {
  console.log((error as Error).message);
}
```

Output:
```text
approved cancelled
7
Cannot approve a request that is rejected
```

A leave day is a **date** and not a moment. So the type in the API is the text `2026-05-01`, and the column is `date`. With `Date` objects in local time, a person in another time zone would lose a day. Inside the function, everything uses UTC.

### Modules

```text
src/
  leave/       controller, service, rules.ts, entities, DTOs
  people/      persons, managers, days per year
  auth/        login guard, roles
  mail/        outbox worker, templates
```

`leave` imports `people` and asks `PeopleService` for the person and the manager. `people` does not know `leave`. `mail` reads only the outbox table. No module imports another in a circle.

### Entities

```typescript
@Entity()
@Index(['personId', 'state'])
export class LeaveRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  personId: number;

  @Column({ type: 'date' })
  firstDay: string;

  @Column({ type: 'date' })
  lastDay: string;

  @Column()
  days: number;

  @Column({ default: 'open' })
  state: State;

  @Column({ type: 'int', nullable: true })
  decidedBy: number | null;
}
```

`days` is stored although it can be computed. If the rules for holidays change next year, old requests must keep their number. That is a good reason for a copy, unlike pure convenience.

### The request DTO

```typescript
export class CreateLeaveDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  firstDay: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  lastDay: string;
}
```

There is no `personId` in it. The person comes from the login. `strict` refuses dates such as `2026-02-30`, and the pattern refuses a time of day.

### No overlap

"Look for an overlapping request, then insert" has the known gap between look and insert. PostgreSQL can hold the rule itself, with an **exclusion constraint** in a migration:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE leave_request ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (
    "personId" WITH =,
    daterange("firstDay", "lastDay", '[]') WITH &&
  ) WHERE (state IN ('open', 'approved'));
```

It says: no two rows with the same person and overlapping ranges, as long as they are open or approved. `[]` includes both ends. The second of two parallel inserts fails with code `23P01`, and the service answers 409. A query before it is still useful for a friendly message with the dates of the other request.

### Exercise

Write the function `overlaps(a, b)` for two requests with `firstDay` and `lastDay` as text. Both ends count.

### Solution

```typescript
type Range = { firstDay: string; lastDay: string };

const overlaps = (a: Range, b: Range) =>
  a.firstDay <= b.lastDay && b.firstDay <= a.lastDay;

const may = { firstDay: '2026-05-01', lastDay: '2026-05-08' };
console.log(overlaps(may, { firstDay: '2026-05-08', lastDay: '2026-05-09' }));
console.log(overlaps(may, { firstDay: '2026-05-09', lastDay: '2026-05-12' }));
```

Output:
```text
true
false
```

ISO dates can be compared as text, because the largest unit stands first. Two ranges overlap when each begins before the other ends.

### Key points

- A table of allowed changes makes states clear and testable.
- A day is a date without a time and without a time zone.
- The person comes from the login and never from the body.
- Rules about several rows belong in a database constraint.

### Questions

Question: Why do you store the first and last day as a date and not as a timestamp?
Answer: Leave is about calendar days. A timestamp has a moment, which falls on another day in another time zone, so days shift. The date type and ISO text have no such problem.

Question: How do you guarantee that two requests of a person never overlap?
Answer: With an exclusion constraint on the person and the date range in PostgreSQL. A check in the code alone fails when two requests come at the same moment.

Question: How do you model allowed changes of state?
Answer: As a table from state and action to the next state, in a pure function. Everything that is not in the table is refused, and each cell can be tested.

## Project part 2: decisions, messages, tests and release
The most delicate step is the decision. Two managers may click at once, a person may have two open requests that together exceed the limit, and a mail must follow.

### The controller

```typescript
@Controller('leave-requests')
export class LeaveController {
  constructor(private readonly leave: LeaveService) {}

  @Post()
  create(@CurrentUser() user: SessionUser, @Body() input: CreateLeaveDto) {
    return this.leave.create(user.id, input);
  }

  @Post(':id/decision')
  @HttpCode(200)
  decide(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: SessionUser,
    @Body() input: DecisionDto,
  ) {
    return this.leave.decide(id, user.id, input.action);
  }
}
```

A decision has its own route. With `PATCH { "state": "approved" }`, the client would write the state, and the code would have to guess what is meant.

### The service

```typescript
async decide(id: string, managerId: number, action: 'approve' | 'reject') {
  return this.dataSource.transaction(async (tx) => {
    const request = await tx.findOneBy(LeaveRequest, { id });
    if (!request) throw new NotFoundException();

    const person = await tx.findOneOrFail(Person, {
      where: { id: request.personId },
      lock: { mode: 'pessimistic_write' },
    });
    if (person.managerId !== managerId) throw new NotFoundException();

    const current = await tx.findOneByOrFail(LeaveRequest, { id });
    const state = this.next(current.state, action);
    if (action === 'approve') {
      const year = Number(current.firstDay.slice(0, 4));
      const used = await this.approvedDays(tx, person.id, year);
      if (used + current.days > person.daysPerYear) {
        throw new ConflictException('Not enough days left');
      }
    }
    await tx.update(LeaveRequest, { id }, { state, decidedBy: managerId });
    await tx.insert(OutboxMessage, {
      type: 'leave.decided',
      payload: { requestId: id, state },
    });
    return { id, state };
  });
}
```

Step by step:

- The lock is on the **person** and not on the request. The rule "not more than 30 days" is about all requests of a person. If we locked only the request, two different requests could be approved in parallel, each with 20 days.
- After the lock, the request is read **again**. While we waited, another manager may have decided. The first copy could be old.
- `next` calls `nextState` and turns its error into a 409. A second click on "approve" thus gives a clear answer and no second mail.
- A stranger gets 404. The manager of another team learns nothing.
- The mail is a row in the outbox, in the same transaction.

What about leave over the end of the year? The code counts it for the year of the first day. That is a decision, and it must come from the company and not from the developer. Write the question down and ask. Such gaps in the rules are more common than technical problems.

### The outbox worker

```typescript
@Injectable()
export class OutboxWorker {
  @Interval(5000)
  async sendNext() {
    await this.dataSource.transaction(async (tx) => {
      const messages = await tx
        .createQueryBuilder(OutboxMessage, 'm')
        .where('m.sentAt IS NULL')
        .orderBy('m.id')
        .limit(20)
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .getMany();
      for (const message of messages) {
        await this.mail.send(message.type, message.payload, message.id);
        await tx.update(OutboxMessage, message.id, { sentAt: new Date() });
      }
    });
  }
}
```

`skip_locked` lets several copies of the app work on the table without taking the same row. If the process dies after sending and before the commit, a mail goes out twice. Pass the message id to the mail service as an idempotency key, if it supports one.

Sending inside a transaction holds a database connection while the mail service answers. For 20 mails with a short timeout this is acceptable. For large numbers, mark rows as "taken" first, commit, and then send.

### Tests

- **Units**: every cell of the state table, the working days around weekends, the overlap.
- **With the database**: two parallel approvals of 20 days each with a limit of 30:

```typescript
it('never approves more days than allowed', async () => {
  const [first, second] = await requestsOf(person, [20, 20]);

  const results = await Promise.allSettled([
    service.decide(first.id, manager.id, 'approve'),
    service.decide(second.id, manager.id, 'approve'),
  ]);

  const states = results.map((r) => r.status).sort();
  expect(states).toEqual(['fulfilled', 'rejected']);
});
```

- **Through HTTP**: without a login 401, the person approving their own request 404, a manager of another team 404, twice the same decision 409, wrong dates 400.

Remove the lock once and run the parallel test again. If it still passes, it proves nothing. Run it in a loop until it fails without the lock and always passes with it.

### Release

1. Run the migrations as a step before the rollout.
2. Set limits on `POST /leave-requests` for each person.
3. Log the decision with the ids of request and manager. Decisions about people must be traceable.
4. Add a metric for the oldest unsent row of the outbox, and an alarm if it is older than ten minutes.
5. Decide how long requests are kept, since they are personal data.

### Exercise

New rule: if the manager is on leave themselves, their deputy may decide. Which places change?

### Solution

Only the check of who may decide. Move it from `decide` into a function of the people module, `mayDecideFor(tx, userId, person, today)`, that returns true for the manager, or for the deputy if the manager has an approved leave today. But this function needs data from `leave`, and `leave` already imports `people`: a circle. So place the function in the `leave` module, which knows both. Add tests for the deputy on a normal day, who must get 404.

### Key points

- Lock the row that the rule is about, here the person.
- Read again after waiting for a lock.
- Name actions in routes, and do not let clients write states.
- Prove a test for competition by removing the lock once.

### Questions

Question: Why does the service lock the person and not the leave request?
Answer: The limit concerns the sum over all requests of a person. Two different requests can be approved at the same time, so a lock on each request alone would not stop them. The person's row is common to both.

Question: Why is the request read a second time after the lock?
Answer: Between the first read and the lock, another transaction may have changed it. The decision must use the state that is valid while the lock is held.

Question: What does skip_locked do in the outbox worker?
Answer: A worker skips rows that another worker has locked and takes the next ones. So several copies share the work without sending the same message and without waiting for each other.

Question: Why is POST /leave-requests/:id/decision better than PATCH with a state?
Answer: The client says what it wants to do, and the server decides which state follows and what else happens. With a free state field, every change must be compared and guessed, and forbidden changes slip through easily.
