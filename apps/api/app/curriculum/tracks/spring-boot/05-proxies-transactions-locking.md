---
title: Proxies, transactions and locking
level: intermediate
---

## Proxies and aspects
Some work belongs to many methods and to none of them: opening a transaction, checking a right, measuring time, filling a cache. If you write it into every method, the real rule drowns. **Aspect-oriented programming**, AOP, keeps such work in one place and applies it around chosen methods. `@Transactional`, `@Cacheable`, `@Async` and `@PreAuthorize` all work this way, so understanding it once explains them all.

### A proxy by hand

A **proxy** is an object that looks like another one and stands in front of it. The caller talks to the proxy, which does something before and after and passes the call on. Java can make such objects at run time for interfaces.

```java
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;

public class Main {
    interface Accounts {
        void transfer(int amount);
        void transferTwice(int amount);
    }

    static class RealAccounts implements Accounts {
        public void transfer(int amount) {
            System.out.println("  move " + amount);
        }

        public void transferTwice(int amount) {
            transfer(amount);
            transfer(amount);
        }
    }

    static Accounts withTransaction(Accounts target) {
        InvocationHandler handler = (proxy, method, args) -> {
            System.out.println("begin " + method.getName());
            Object result = method.invoke(target, args);
            System.out.println("commit " + method.getName());
            return result;
        };
        return (Accounts) Proxy.newProxyInstance(
            Main.class.getClassLoader(), new Class<?>[] {Accounts.class}, handler);
    }

    public static void main(String[] args) {
        Accounts accounts = withTransaction(new RealAccounts());
        accounts.transfer(5);
        accounts.transferTwice(1);
    }
}
```

Output:
```text
begin transfer
  move 5
commit transfer
begin transferTwice
  move 1
  move 1
commit transferTwice
```

Look at the last call. Inside `transferTwice`, the two calls of `transfer` have no "begin" and "commit". They are calls on `this`, the real object, and the proxy never sees them. This is the famous **self-invocation** problem.

### What Spring does

When a bean has a method with such an annotation, Spring creates the bean, then wraps it, and puts the proxy into the container. Everyone who injects the bean gets the proxy. There are two techniques:

- A **JDK proxy**, as above, implements the interfaces of the bean.
- A **class-based proxy** (CGLIB) is a subclass made at run time. Boot uses this by default, so you can inject the class itself.

From this follow the rules that you must know:

1. A call to a method of the same object goes past the proxy, so the annotation has no effect.
2. `private` and `final` methods cannot be overridden by the subclass, so they are not wrapped. A `final` class cannot be wrapped at all.
3. An object that you make with `new` has no proxy.
4. In the constructor and in `@PostConstruct` the proxy does not exist yet.

The cure for the first is to move the method into another bean. That is usually also the better design. Injecting the bean into itself works, but it looks odd and hides the reason.

### Writing your own aspect

Say that some methods need a time measurement. Add `spring-boot-starter-aspectj` (in Boot 3 it is `spring-boot-starter-aop`), and write an annotation and an aspect:

```java
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@interface Timed {
    String value();
}

@Aspect
@Component
class TimedAspect {
    private static final Logger log = LoggerFactory.getLogger(TimedAspect.class);

    @Around("@annotation(timed)")
    Object measure(ProceedingJoinPoint call, Timed timed) throws Throwable {
        long start = System.nanoTime();
        try {
            return call.proceed();
        } finally {
            long ms = (System.nanoTime() - start) / 1_000_000;
            log.info("{} took {} ms", timed.value(), ms);
        }
    }
}
```

The words of AOP are few:

- An **aspect** is the class with the extra work.
- An **advice** is a method in it. `@Around` surrounds the call. There are also `@Before`, `@AfterReturning` and `@AfterThrowing`.
- A **pointcut** is the expression that chooses the methods, here all with the annotation `@Timed`. Another one is `execution(* com.example.shop..*Service.*(..))`, all methods of classes whose name ends in `Service`.
- `call.proceed()` runs the real method. An `@Around` advice must call it and return its result. If you forget the `return`, every caller gets null.

### Order

A method can have several wrappers. They lie around it like shells, and `@Order` decides which is outside: the lower number is the outer one. It matters. A retry must be outside the transaction, so that each attempt gets a new transaction. If the retry were inside, it would repeat work in a transaction that is already marked as failed.

### Use with care

An aspect acts at a distance. A reader of the method does not see it. Choose methods by an annotation, so that there is at least a sign, and not by name patterns. Never put business rules into an aspect. And do not use one for what a filter or a plain method call can do.

> In a stack trace you recognize proxies by names such as `OrderService$$SpringCGLIB$$0`. If `getClass()` of an injected bean shows this, it is wrapped.

### Exercise

`ReportService` has `public void runAll()`, which calls `this.runOne(id)` for each report. `runOne` has `@Async`. The author wonders why all reports run one after another. Explain, and give two solutions.

### Solution

`this.runOne` is a call inside the object. It goes past the proxy that would hand the work to another thread, so it is a normal call. Solution one: move `runOne` to a new bean, `ReportRunner`, inject it and call `runner.runOne(id)`. Solution two: remove the annotation and submit the work yourself to an executor in `runAll`. The second is the more visible one.

### Key points

- Annotations such as `@Transactional` work through a proxy that wraps the bean.
- Calls inside the same object skip the proxy.
- Private and final methods are not wrapped.
- An `@Around` advice must call `proceed` and return its result.
- With several aspects, the order decides what surrounds what.

### Questions

Question: Why does @Transactional have no effect when a method of the same class calls it?
Answer: The transaction is started by a proxy that wraps the bean. A call through this stays inside the real object and never passes the proxy. Move the method to another bean, or put the annotation on the outer method.

Question: What is the difference between JDK proxies and CGLIB proxies?
Answer: A JDK proxy implements the interfaces of the target, so you can only inject by interface. A CGLIB proxy is a generated subclass and works with classes, but it cannot override final or private methods. Spring Boot uses class-based proxies by default.

Question: What are aspect, pointcut and advice?
Answer: The aspect is the class with the shared behavior. The pointcut selects the methods it applies to. The advice is the code that runs before, after or around those methods.

Question: Which problems would you solve with an aspect, and which not?
Answer: Technical work that repeats around many methods: timing, auditing, retries, transactions. Not business rules, because they would be hidden from the reader. I select methods with an annotation, so that the effect is visible at the method.

## Transactions and rollback
Placing an order writes the order, its lines and the lower stock. If the program fails after the second step, the data is wrong. A **transaction** groups steps, so that all happen or none does. The database promises four things, called **ACID**: the group is all or nothing (atomic), rules such as unique indexes hold afterwards (consistent), parallel transactions disturb each other only in defined ways (isolated), and after the commit the data survives a crash (durable).

```java
@Service
class OrderService {
    private final OrderRepository orders;
    private final StockService stock;

    OrderService(OrderRepository orders, StockService stock) {
        this.orders = orders;
        this.stock = stock;
    }

    @Transactional
    public long place(NewOrder input) {
        Order order = orders.save(Order.from(input));
        stock.take(input.productId(), input.quantity());
        return order.getId();
    }
}
```

The proxy around the bean asks the **transaction manager** to begin. The manager takes a connection from the pool, switches off automatic commits and ties the connection to the current thread. All repositories and `JdbcClient` calls in this thread use this one connection. When the method returns, the proxy commits. When it throws, the proxy decides.

### Which exceptions roll back

| What leaves the method | Result |
|---|---|
| nothing | commit |
| `RuntimeException` or `Error` | rollback |
| a checked exception, such as `IOException` | **commit** |

The last row surprises almost everyone. If a checked exception means failure, write `@Transactional(rollbackFor = Exception.class)`, or use unchecked exceptions for your own types, which most Spring code does.

If you catch the exception inside the method, the proxy sees a normal return and commits. That may be what you want. Often it is a bug.

### The rollback-only surprise

```java
@Transactional
public void placeAll(List<NewOrder> inputs) {
    for (NewOrder input : inputs) {
        try {
            orderService.place(input);
        } catch (OutOfStockException e) {
            log.warn("skipped {}", input.productId());
        }
    }
}
```

The idea is to skip orders that fail. But `place` joins the transaction of `placeAll`, since it is also `@Transactional`. When it throws, its proxy marks the shared transaction as **rollback-only**. The loop goes on happily, and at the end the commit fails:

```text
UnexpectedRollbackException: Transaction silently rolled back
because it has been marked as rollback-only
```

All orders are lost. If each order should stand alone, remove `@Transactional` from `placeAll`.

### Propagation

What happens when a transactional method calls another one is set by the **propagation**.

| Value | With a running transaction | Without |
|---|---|---|
| `REQUIRED` (default) | join it | start one |
| `REQUIRES_NEW` | pause it, start a second one | start one |
| `SUPPORTS` | join it | run without |
| `MANDATORY` | join it | exception |
| `NOT_SUPPORTED` | pause it, run without | run without |
| `NEVER` | exception | run without |
| `NESTED` | set a savepoint | start one |

`REQUIRES_NEW` fits an audit entry that must stay even if the main work fails. It has a price: the outer transaction keeps its connection while the inner one takes a second. If ten threads each hold one of ten connections and want one more, all wait for each other until the timeout. And the inner transaction does not see changes that the outer one has not committed.

### Keep it short

A transaction holds a connection and row locks. So do slow things outside. This order is wrong: begin, insert the order, call the payment service over the network, commit. If the payment takes five seconds, the rows are locked for five seconds. If the commit fails afterwards, the customer has paid for an order that does not exist. Save the order as `PENDING` and commit. Then call the payment service without a transaction. Then store the result in a second transaction.

`@Transactional(readOnly = true)` on reading methods tells Hibernate that it need not compare objects at the end, which saves time and memory. Some setups also send such transactions to a copy of the database.

### After the commit

A receipt should go out only if the order is really stored.

```java
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
void sendReceipt(OrderPlaced event) {
    mail.send(event.email(), "Thank you");
}
```

This listener waits for the commit of the transaction in which the event was published. If it rolls back, nothing is sent. Two notes: database writes in this listener need a new transaction, `REQUIRES_NEW`, because the old one is finished. And if the program dies right after the commit, the mail is lost. For messages that must not be lost, see the outbox pattern in the chapter on messaging.

### Without the annotation

If only a part of a method needs a transaction, `TransactionTemplate` is clear and has no proxy problem:

```java
long id = transactions.execute(status -> orders.save(order).getId());
PaymentResult result = payments.charge(id, amount);
transactions.executeWithoutResult(status -> orders.markPaid(id, result));
```

> The transaction is tied to the thread. Work that you start in another thread, with `@Async` or a parallel stream, does not take part in it.

### Exercise

`importFile` is `@Transactional` and throws `IOException` in the middle of the file. How many of the rows saved before that are in the database? Change it, so that none are. Then say what is wrong with one transaction for a file with two million rows.

### Solution

All rows saved before the error are stored, because a checked exception commits by default. With `@Transactional(rollbackFor = Exception.class)` none are. One transaction for two million rows holds locks and a connection for a long time, fills the persistence context and must start from zero after an error. Better: transactions of about a thousand rows, together with a stored position, so that the import can continue where it stopped.

### Key points

- The proxy begins, commits on return and rolls back on unchecked exceptions.
- Checked exceptions commit unless you set `rollbackFor`.
- An exception in an inner `REQUIRED` method marks the whole transaction as failed, even if you catch it.
- `REQUIRES_NEW` needs a second connection.
- Never wait for the network inside a transaction.

### Questions

Question: Which exceptions roll back a Spring transaction by default?
Answer: Unchecked exceptions and errors. A checked exception leads to a commit unless rollbackFor names it. An exception that is caught inside the method does not reach the proxy, so it also commits.

Question: What is the difference between REQUIRED and REQUIRES_NEW?
Answer: REQUIRED joins a running transaction or starts one, so everything commits or fails together. REQUIRES_NEW pauses the running one and uses a second, independent transaction with its own connection. It fits audit records but can exhaust the pool.

Question: You catch an exception from an inner transactional method, and still get an UnexpectedRollbackException. Why?
Answer: Both methods share one transaction. When the exception left the inner method, its proxy marked the transaction as rollback-only. Catching it later does not remove the mark, so the commit fails. Give the inner method its own transaction, or let the outer method have none.

Question: Why should you not call a remote service inside a transaction?
Answer: The connection and the locks are held while you wait, so a slow partner blocks your pool. The call also cannot be rolled back if the commit fails. Store a pending state, commit, call, and store the result in a new transaction.

Question: What does readOnly = true do?
Answer: It tells the transaction manager that nothing will be written. Hibernate then skips the comparison of loaded entities, which saves time and memory, and the driver or a routing data source can use a read replica. It is mainly an optimization, not a security barrier.

## Isolation, optimistic and pessimistic locking
Two transactions run at the same time and touch the same rows. What may they see of each other? What if both change the same row? These questions decide whether you sell the last seat twice.

### Isolation levels

The SQL standard names three effects that can happen, and levels that forbid them.

| Level | Dirty read | Non-repeatable read | Phantom |
|---|---|---|---|
| `READ_UNCOMMITTED` | possible | possible | possible |
| `READ_COMMITTED` | no | possible | possible |
| `REPEATABLE_READ` | no | no | possible |
| `SERIALIZABLE` | no | no | no |

- A **dirty read** sees changes that were never committed.
- A **non-repeatable read**: you read a row twice, and the value has changed in between.
- A **phantom**: you run a query twice, and new rows have appeared.

Spring uses the default of the database: `READ_COMMITTED` for PostgreSQL and Oracle, `REPEATABLE_READ` for MySQL. You can set it for one method with `@Transactional(isolation = Isolation.SERIALIZABLE)`. Databases differ in the details, and `SERIALIZABLE` may stop one of two transactions with an error, so you must be ready to repeat it.

### The lost update

This happens on the default level of most databases:

1. Asha loads product 7: stock 10.
2. Ben loads product 7: stock 10.
3. Asha sets the stock to 9 and commits.
4. Ben sets the stock to 9 and commits.

Two pieces were sold, but the stock fell by one. Each transaction was correct by itself. There are three cures.

**Cure 1: let the database calculate.** `update product set stock = stock - 1 where id = 7 and stock >= 1`, as in the JDBC lesson. Best when the change fits in one statement.

**Cure 2: optimistic locking.** Assume that conflicts are rare, and detect them. Each row has a version number.

```java
@Entity
public class Product {
    @Id
    private Long id;
    private int stock;

    @Version
    private long version;
}
```

Hibernate adds the version to each update. This is what happens in SQL:

```sql
create table product (id integer primary key, stock int, version int);
insert into product values (7, 10, 1);

-- both have read version 1, Asha writes first
update product set stock = 9, version = 2 where id = 7 and version = 1;
select changes() as asha_changed;

-- Ben still believes in version 1
update product set stock = 9, version = 2 where id = 7 and version = 1;
select changes() as ben_changed;
```

Output:
```text
asha_changed
1
ben_changed
0
```

Zero changed rows tell Hibernate that somebody else was faster. It throws, and Spring gives you `ObjectOptimisticLockingFailureException`. Nothing is locked while people think, so this also works for a form that is open for ten minutes: send the version to the client and get it back with the change. If it does not fit, answer 409 and show the new state.

**Cure 3: pessimistic locking.** Assume that conflicts are likely, and lock the row when you read it.

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@Query("select p from Product p where p.id = :id")
Optional<Product> findForUpdate(long id);
```

This sends `select ... for update`. The second transaction waits at this line until the first ends, and then reads the new value. It must run inside a transaction, since the lock ends with it.

| Point | Optimistic | Pessimistic |
|---|---|---|
| Conflict | is detected at the end | is avoided by waiting |
| Good for | many reads, few conflicts, forms | short work, many conflicts |
| Costs | repeat the work | waiting, risk of deadlock |

### Repeating after a conflict

A conflict is not a fault. Often you can just try again, with fresh data and a new transaction:

```java
void reserveWithRetry(long id, int quantity) {
    for (int attempt = 1; ; attempt++) {
        try {
            stock.reserve(id, quantity); // another bean, @Transactional
            return;
        } catch (OptimisticLockingFailureException e) {
            if (attempt == 3) {
                throw e;
            }
        }
    }
}
```

The loop is outside the transaction. Inside, it would see the same old objects again and again.

### Deadlocks

Transaction 1 locks product A and wants B. Transaction 2 has B and wants A. Neither can go on. The database notices, stops one of them, and Spring throws a type of `PessimisticLockingFailureException`. Lock rows always in the same order, for example sorted by id, keep transactions short, and repeat the one that was stopped.

### Locks between copies of the service

`synchronized` works only inside one Java process. With two copies of the service it protects nothing. A row lock or a unique index works for all, because all share the database. For a queue in a table, `select ... for update skip locked` lets several workers take different rows without waiting for each other.

> Whenever a rule can be written as a constraint in the database, such as a unique index on seat and show, write it. It is the only check that no path in the code can avoid.

### Exercise

A concert sells numbered seats. At 10:00, thousands of people click at the same moment, often on the same seats. Which cure do you choose for "a seat can be sold only once", and what does the second buyer see?

### Solution

A unique index on `(show_id, seat_id)` in the table of reservations is the base. Reserving is then a single insert, with no read before it. The first insert wins. The second fails with `DataIntegrityViolationException`, which you translate to 409, "this seat was just taken". There is no waiting on locks and no version to compare. A locked read of the seat row would also work, but everyone would queue at the popular seats.

### Key points

- Levels of isolation say what a transaction may see. The default does not prevent lost updates in most databases.
- `@Version` finds conflicts at the write. `PESSIMISTIC_WRITE` makes others wait.
- Repeat a failed transaction from outside, with fresh data.
- Lock rows in a fixed order to avoid deadlocks.
- Constraints in the database hold for all copies of the service.

### Questions

Question: What is a lost update, and how do you prevent it with JPA?
Answer: Two transactions read the same row, both change it, and the second overwrites the first. With a @Version field the second update finds a different version, changes no row and fails with an exception. A locked read or a single update statement that calculates in the database also prevents it.

Question: When do you choose optimistic and when pessimistic locking?
Answer: Optimistic when conflicts are rare or a person thinks between read and write, because nothing is locked. Pessimistic when conflicts are frequent and the work is short, because repeating would cost more than waiting. For simple counters, one atomic update is better than both.

Question: What does REPEATABLE_READ guarantee compared to READ_COMMITTED?
Answer: With READ_COMMITTED each statement sees the newest committed data, so the same row can change between two reads. With REPEATABLE_READ a row that was read keeps its value for the whole transaction. Details for new rows and conflicts depend on the database.

Question: Why must a retry be outside the transaction?
Answer: After a failed write the transaction can only roll back, and its persistence context holds old objects. A new attempt needs a new transaction that reads the current data. So the loop or retry aspect has to surround the transactional method.

Question: Why is synchronized not enough to protect stock in a service?
Answer: It locks only inside one JVM. In production several copies run, and each has its own lock. Also the lock may be released before the transaction commits, so another thread reads old data. The protection must be in the shared database.
