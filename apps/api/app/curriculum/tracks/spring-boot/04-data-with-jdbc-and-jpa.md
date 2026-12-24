---
title: Data with JDBC, JPA and Hibernate
level: intermediate
---

## The data source, the connection pool and JdbcClient
A Java program talks to a database through a **connection**. Opening one costs a network round trip, a password check and memory on the server, often tens of milliseconds. Doing this for each query would be slow. A **connection pool** keeps some connections open and lends them out.

```yaml
spring:
  datasource:
    url: jdbc:postgresql://localhost:5432/shop
    username: shop
    password: ${DB_PASSWORD}
    hikari:
      maximum-pool-size: 10
      connection-timeout: 2s
```

Add the starter `spring-boot-starter-jdbc` and the driver of your database, and Boot creates a `DataSource`, the standard Java type that hands out connections. Behind it is the pool **HikariCP**. It has ten connections by default. If all are busy, the next thread waits up to `connection-timeout`, 30 seconds by default, and then gets an exception:

```text
HikariPool-1 - Connection is not available, request timed out after 2000ms
(total=10, active=10, idle=0, waiting=37)
```

The numbers tell the story: ten in use, 37 threads waiting. The usual causes are slow queries and code that holds a connection while it waits for something else. A larger pool is rarely the cure, because the database can only do as much work at once as it has processors and disks. Two hundred connections often make everything slower than twenty.

### Queries with JdbcClient

`JdbcClient` runs SQL and turns rows into objects. It takes a connection from the pool, and it always gives it back.

```java
record Product(long id, String name, long priceCents) {}

@Repository
class ProductStore {
    private final JdbcClient jdbc;

    ProductStore(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Optional<Product> find(long id) {
        return jdbc.sql("""
                select id, name, price_cents from product where id = :id
                """)
            .param("id", id)
            .query(Product.class)
            .optional();
    }

    List<Product> cheaperThan(long cents) {
        return jdbc.sql("""
                select id, name, price_cents from product
                where price_cents < :cents order by name
                """)
            .param("cents", cents)
            .query(Product.class)
            .list();
    }

    boolean rename(long id, String name) {
        return jdbc.sql("update product set name = :name where id = :id")
            .param("name", name)
            .param("id", id)
            .update() == 1;
    }
}
```

- `:id` is a named parameter. The value travels separately from the SQL text.
- `query(Product.class)` matches columns with the components of the record. `price_cents` fits `priceCents`.
- `optional()` gives nothing or one row, `single()` demands exactly one, and `list()` gives all.
- `update()` returns the number of changed rows. Zero means that no such row exists. Check it.

For special rows, pass a lambda: `.query((rs, rowNum) -> new Product(rs.getLong("id"), ...))`.

### Never build SQL from input

```java
jdbc.sql("select * from product where name = '" + name + "'"); // dangerous
```

If `name` is `' or '1'='1`, the condition is always true, and all rows come back. This attack is called **SQL injection**. With a parameter, the database treats the value only as data, whatever it contains. Names of tables and columns cannot be parameters. If the user picks a sort column, compare it with a fixed list and use the entry of your list.

### Getting the new key and writing many rows

```java
long insert(String name, long cents) {
    KeyHolder keys = new GeneratedKeyHolder();
    jdbc.sql("insert into product (name, price_cents) values (:name, :cents)")
        .param("name", name)
        .param("cents", cents)
        .update(keys, "id");
    return keys.getKeyAs(Long.class);
}
```

For thousands of rows, one insert each means thousands of round trips. `JdbcTemplate`, the older class below `JdbcClient`, has `batchUpdate`, which sends many rows together.

### Exceptions

JDBC throws `SQLException` with a code that is different for each database. Spring translates it into its own unchecked types below `DataAccessException`, for example `DuplicateKeyException`, `DataIntegrityViolationException` or `QueryTimeoutException`. Your code can react to a duplicate key without knowing the database.

### JdbcClient or JPA?

The next lessons show JPA, which maps objects to tables and writes most SQL for you. Choose by the work:

- **JdbcClient**: reports, lists, bulk changes, special features of your database. You see each statement.
- **JPA**: many business objects with relations that are loaded, changed and saved.

Both can live in one application and even in one transaction. Many good services use JPA for changes and SQL for complex reads.

> Never call a remote service while you hold a connection. A partner that answers in five seconds would then block one of your ten connections for five seconds.

### Exercise

Write a method `takeFromStock(id, quantity)` that lowers the column `stock` only if enough pieces are left, in one statement. It returns whether it worked. Why is this better than a read followed by an update?

### Solution

```java
boolean takeFromStock(long id, int quantity) {
    return jdbc.sql("""
            update product set stock = stock - :quantity
            where id = :id and stock >= :quantity
            """)
        .param("quantity", quantity)
        .param("id", id)
        .update() == 1;
}
```

The check and the change are one step in the database. With a read first, two requests could both see the last piece and both take it. Here the second one changes zero rows, and the method returns false.

### Key points

- A pool lends open connections. The default size is ten, and a full pool makes threads wait.
- Active equal to total with many waiting threads means that connections are held too long.
- Always pass values as parameters. Joining input into SQL allows injection.
- Check the number of changed rows after an update.
- Spring turns database errors into `DataAccessException` types.

### Questions

Question: What does a connection pool do, and how large should it be?
Answer: It keeps connections open and lends them to threads, because opening one is slow. Start small, around ten, and measure. The database can only work on a limited number of queries at once, so a very large pool adds waiting inside the database and not speed.

Question: The log says that no connection is available and 40 threads are waiting. What do you check?
Answer: What holds the connections: slow queries, long transactions, remote calls inside a transaction, or code that takes a second connection. I look at query times and a thread dump. Only if the queries are fast and the database has room do I raise the pool size.

Question: How do parameters prevent SQL injection?
Answer: The SQL text and the values are sent separately. The database parses the statement first and then uses the value only as data, so quotes or keywords in it have no meaning. Column and table names cannot be parameters and must come from a fixed list.

Question: When do you choose plain SQL over JPA?
Answer: For reports, large lists, bulk updates and database features, where I want exact control over the statement and need no objects to change. JPA is better when a use case loads a few related objects, changes them and saves them.

## Schema migrations with Flyway
The code changes every week, and so do the tables. If somebody types `alter table` by hand on each server, sooner or later one server is different, and nobody knows why. A **migration** is a file with a change to the schema. It is kept with the code and applied automatically, once, in a fixed order.

**Flyway** is a common tool for this. Add `spring-boot-starter-flyway` and the Flyway module for your database, such as `flyway-database-postgresql`. In Boot 3, the Flyway library alone was enough. Put the files into `src/main/resources/db/migration`:

```text
db/migration/
  V1__create_product.sql
  V2__add_stock_to_product.sql
  V3__create_orders.sql
```

The name has a fixed form: `V`, a number, two underscores, a description. At startup, before any repository is used, Flyway looks into its table `flyway_schema_history`, sees which versions are done, runs the missing ones in order and records them with a checksum.

```sql
create table product (
    id          bigint generated by default as identity primary key,
    name        varchar(200) not null,
    price_cents bigint not null check (price_cents >= 0)
);

create unique index product_name_uq on product (name);
```

### The rules

- **Never change a file that has run anywhere.** The checksum no longer fits, and the next start fails with `Migration checksum mismatch`. Write a new file that corrects the old one.
- Small steps. One topic for each file.
- Test migrations against the same kind of database as in production, not an in-memory one.
- There is no automatic way back. If a change was wrong, write the next migration. So plan each change to be harmless for the old code.

If a migration fails in the middle, the result depends on the database. PostgreSQL rolls back the whole file, because it can change tables inside a transaction. MySQL cannot, so half of the file may stay. This is one more reason for small files.

### Do not let Hibernate change production

Hibernate can create tables from your classes with `spring.jpa.hibernate.ddl-auto`. The values are `none`, `validate`, `update`, `create` and `create-drop`. `update` looks handy, but it never renames or removes anything, it cannot move data, and nobody reviews what it does. Use Flyway for all changes and set:

```yaml
spring:
  jpa:
    hibernate:
      ddl-auto: validate
```

Now Hibernate only compares classes and tables at startup and stops if a column is missing.

### Changing a table without stopping the service

During a normal deployment, the old and the new version run side by side for some minutes. Both use the same database. If the migration renames a column, the old version breaks at once. The way out is called **expand and contract**: first add, then move, then remove, in separate releases.

Say that `full_name` must be split into two columns.

```sql
create table customer (id integer primary key, full_name text not null);
insert into customer values (1, 'Mina Rao'), (2, 'Ben Okoro');

-- release 1: expand, the new columns may be empty
alter table customer add column first_name text;
alter table customer add column last_name text;

-- release 1: copy the old data
update customer
set first_name = substr(full_name, 1, instr(full_name, ' ') - 1),
    last_name = substr(full_name, instr(full_name, ' ') + 1)
where first_name is null;

select id, full_name, first_name, last_name from customer;
```

Output:
```text
id | full_name | first_name | last_name
1 | Mina Rao | Mina | Rao
2 | Ben Okoro | Ben | Okoro
```

1. Release 1 adds the columns, and the new code writes both the old and the new ones. It still reads the old.
2. After the copy, release 2 reads the new columns.
3. Release 3 stops writing the old column.
4. Release 4 drops it.

At each step the version before still works, so you can also go back one release.

### Large tables

A change that takes a second in a test can lock a table with 100 million rows for minutes. Creating an index normally blocks writes. PostgreSQL offers `create index concurrently`, which must run outside a transaction, so it gets its own file. Copy data in batches of some thousand rows, not in one update. And set a lock timeout, so that a migration gives up instead of stopping everybody.

### Several copies, existing databases and alternatives

If three copies of the service start together, Flyway takes a lock, and only one migrates. The others wait. Some teams run migrations as a separate step before the deployment, so that the service itself needs no right to change tables.

For a database that existed before Flyway, set `spring.flyway.baseline-on-migrate=true`. It records the current state as the starting version.

**Liquibase** is the other well-known tool. It describes changes in XML, YAML or SQL and can write some rollbacks. The rules above are the same.

> Files with the prefix `R__` are repeatable. They run again whenever their content changes, after all numbered ones. Use them for views and stored functions.

### Exercise

You must add a required column `country` to `customer`, which has five million rows. Old and new code run together during the deployment. Write the steps.

### Solution

1. Migration: add `country` as a column that may be null. This is quick and the old code ignores it.
2. Release code that always writes `country` for new and changed customers.
3. Fill old rows in batches, for example with a value derived from the address.
4. When no nulls are left, a later migration sets `not null`.

If you added it as required at once without a default, the inserts of the old code would fail, because it does not know the column.

### Key points

- Schema changes are files in the repository, applied once and in order.
- Never edit a migration that has run. Add a new one.
- Flyway changes the schema, and Hibernate only validates it.
- Expand first, move data and code, and remove last, in separate releases.
- Think about locks on large tables.

### Questions

Question: Why use Flyway when Hibernate can create the tables?
Answer: Hibernate's update mode cannot rename, remove or move data, and nobody reviews its changes. Migration files are versioned with the code, reviewed, run in the same order everywhere and recorded. Hibernate should only validate in production.

Question: The start fails with a checksum mismatch. What happened and what do you do?
Answer: Someone changed a migration file that had already run. I restore the original content and put the change into a new file. The repair command only fixes the recorded checksum, so use it only if the schema is really correct.

Question: How do you rename a column without downtime?
Answer: Not with one rename, because old code still runs during the deployment. Add the new column, write both, copy the old data, read the new one, stop writing the old one and drop it, spread over several releases.

Question: What happens when three instances start at the same time with a new migration?
Answer: Flyway takes a lock in the database, so one instance runs the migration while the others wait and then find nothing to do. The migration must still be compatible with the old version that may be running next to them.

## Entities and the persistence context
**JPA**, the Jakarta Persistence API, is a standard for mapping Java objects to tables. **Hibernate** is the library that does the work, and Boot uses it when you add `spring-boot-starter-data-jpa`. An **entity** is a class whose objects are rows.

```java
@Entity
@Table(name = "product")
public class Product {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 200)
    private String name;

    private long priceCents;

    @Enumerated(EnumType.STRING)
    private Status status = Status.ACTIVE;

    protected Product() {
    } // for Hibernate

    public Product(String name, long priceCents) {
        this.name = name;
        changePrice(priceCents);
    }

    public void changePrice(long cents) {
        if (cents < 0) {
            throw new IllegalArgumentException("price below zero");
        }
        this.priceCents = cents;
    }
    // getters
}
```

- Hibernate needs a constructor without parameters to rebuild objects. Make it `protected`, so that your code uses the real one.
- `priceCents` becomes the column `price_cents` by Boot's naming rule.
- `EnumType.STRING` stores the name. The default stores the position, 0 or 1, and adding a constant in the middle would change the meaning of old rows.
- An entity cannot be a record, because Hibernate must change its fields.

### The persistence context

This is the idea that explains most surprises. During a transaction, Hibernate keeps all loaded entities in a map from id to object, the **persistence context**. An entity in it is **managed**. Three things follow.

**1. One row, one object.** Loading product 7 twice in a transaction gives the same Java object, and the second load needs no query. This is the **first level cache**.

**2. Changes are found automatically.** When Hibernate loads an entity, it remembers the values. Before the commit it compares, and writes an `UPDATE` for each changed object. This is **dirty checking**.

```java
@Service
class PriceService {
    private final ProductRepository products;

    PriceService(ProductRepository products) {
        this.products = products;
    }

    @Transactional
    void raise(long id, long cents) {
        Product product = products.findById(id).orElseThrow();
        product.changePrice(product.getPriceCents() + cents);
        // no save needed
    }
}
```

```text
select p.id, p.name, p.price_cents, p.status from product p where p.id=?
update product set name=?, price_cents=?, status=? where id=?
```

The reverse is just as important: if you change a managed entity only for display, the change lands in the database.

**3. Writes come late.** SQL is sent at the **flush**, which happens before the commit, and before a query that could be affected. So an error such as a violated unique index may appear at the end of the method, not at the line with `save`. Call `saveAndFlush` or `flush` if you must see it at once.

### The four states

| State | Meaning | How to get there |
|---|---|---|
| New | an object you just made | `new Product(...)` |
| Managed | in the context, changes are stored | `persist`, or loading |
| Detached | the context is closed, changes are ignored | the transaction ended |
| Removed | will be deleted at the flush | `remove` |

A frequent bug: a method loads an entity, the transaction ends, and other code changes the object. Nothing is stored, because the object is detached.

`repository.save(x)` decides what to do. If `x` is new, it calls `persist`, and `x` becomes managed. If it has an id already, it calls `merge`: Hibernate loads the row, copies the values of `x` onto the managed copy and returns that copy. `x` itself stays detached, so continue with the returned object.

### Ids

`IDENTITY` lets the database count. It is simple, but Hibernate must send each insert at once to learn the id, so it cannot send them in batches. `SEQUENCE` asks a sequence for a block of ids, by default 50 at a time, and then batches are possible. On PostgreSQL, prefer `SEQUENCE` if you insert much.

### equals and hashCode

If you do nothing, two entities are equal only if they are the same object. Inside one persistence context that is correct. If you put entities into sets across transactions, write `equals` by id, and let `hashCode` return a constant for the class, because the id is null before saving and changes afterwards. Never use all fields, and be careful with tools that generate these methods: they may read lazy relations and start queries.

> See the SQL while you develop: `logging.level.org.hibernate.SQL=debug`. If you do not know which statements your code sends, you do not know what it costs.

### Exercise

What does this method store, and what is the error of the author? Give the shortest correction.

```java
void rename(long id, String name) {
    Product product = products.findById(id).orElseThrow();
    product.setName(name);
}
```

### Solution

Without `@Transactional` on this method, the repository call has its own short transaction, which ends when `findById` returns. The entity is detached in a background job, or at least no transaction commits the change, so nothing is stored. Add `@Transactional` to the method. Then the entity stays managed, and dirty checking writes the update at the commit.

### Key points

- Managed entities are compared at the flush, and changes are stored without `save`.
- Within one transaction, one row is one object.
- SQL is sent late, at the flush, so errors can appear late.
- Changes to detached objects are lost. `save` with an id returns the managed copy.
- Store enums as text.

### Questions

Question: What is the persistence context?
Answer: It is Hibernate's map of all entities that were loaded or saved in the current transaction. It guarantees one object for each row, serves repeated loads by id without a query, and finds changed objects at the flush to write updates.

Question: An entity is changed, save is never called, and still the database changes. Why?
Answer: The entity is managed, because it was loaded in a running transaction. At the flush Hibernate compares it with the loaded values and writes an update. This is dirty checking. If you do not want it, change a copy or return a DTO.

Question: What is the difference between persist and merge?
Answer: Persist makes a new object managed and inserts it. Merge takes a detached object, loads or creates the managed copy, copies the values onto it and returns that copy, while the argument stays detached. Repository.save chooses between them by checking whether the entity is new.

Question: Why is GenerationType.IDENTITY slow for inserting many rows?
Answer: Hibernate must know the id of each managed entity, and with identity columns it learns it only after the insert has run. So every insert is sent alone. With a sequence it gets ids in advance and can send inserts in batches.

Question: Why should enums be stored as strings?
Answer: The default stores the position in the enum. If someone adds or reorders constants, old rows silently change their meaning. The name is stable, readable in the table, and fails loudly if a constant is removed.

## Repositories, queries and paging
**Spring Data JPA** writes the usual data access code for you. You declare an interface, and Spring creates an object that implements it at startup.

```java
public interface OrderRepository extends JpaRepository<Order, Long> {

    List<Order> findByStatusAndCreatedAtAfter(OrderStatus status, Instant time);

    Optional<Order> findFirstByCustomerIdOrderByCreatedAtDesc(long customerId);

    boolean existsByCustomerIdAndStatus(long customerId, OrderStatus status);

    long countByStatus(OrderStatus status);
}
```

`JpaRepository<Order, Long>` means "entity `Order` with an id of type `Long`". You inherit `findById`, `findAll`, `save`, `saveAll`, `deleteById`, `count` and more.

The other methods are **derived queries**: Spring reads the method name and builds the query. `findBy`, `existsBy`, `countBy` and `deleteBy` start it. Then come field names joined by `And` or `Or`, with words such as `After`, `Between`, `In`, `IsNull`, `Containing` and `IgnoreCase`. If a field name is wrong, the application does not start. That is an advantage over a query in a text that fails at run time.

### Writing the query yourself

With more than two conditions, a name becomes hard to read. Use `@Query`:

```java
@Query("""
        select o from Order o
        where o.customer.country = :country and o.total > :min
        """)
List<Order> findLarge(String country, BigDecimal min);

@Query(value = "select * from orders where note ilike :text", nativeQuery = true)
List<Order> searchNotes(String text);
```

The first is **JPQL**. It looks like SQL but speaks of entities and fields: `Order` and `o.customer.country`, not tables and columns. Hibernate writes the join. JPQL works on every database. A **native query** is plain SQL for things that only your database can do.

### Do not load more than you need

A list page shows a number, a name and a total. Loading complete entities costs memory, dirty checking and possibly more queries for relations. Load a **projection** instead, only the needed columns in a record:

```java
record OrderRow(long id, String customerName, BigDecimal total) {}

@Query("""
        select new com.example.shop.OrderRow(o.id, c.name, o.total)
        from Order o join o.customer c
        where o.status = :status
        """)
Page<OrderRow> findRows(OrderStatus status, Pageable pageable);
```

A rule for daily work: entities when you want to change something, projections when you only show it.

### Paging

`Pageable` holds the page number, the size and the sort order. Create one with `PageRequest.of(0, 20, Sort.by("createdAt").descending())`.

| Return type | Runs | Knows |
|---|---|---|
| `Page<T>` | the query and a `count` query | the total number |
| `Slice<T>` | one query for size + 1 rows | whether there is a next page |
| `List<T>` | one query | only the rows |

The `count` query on a large table with filters can take longer than the page itself. If the screen has only a "next" button, use `Slice`. And always sort by something unique at the end, such as the id. If two rows have the same date, their order is not fixed, and one of them can appear on two pages.

### Changing many rows

```java
@Modifying(clearAutomatically = true, flushAutomatically = true)
@Query("update Order o set o.status = 'EXPIRED' where o.expiresAt < :now")
int expire(Instant now);
```

This runs one statement for all rows, without loading them. The price is that it goes past the persistence context. Entities that are already loaded still hold the old status. `clearAutomatically` empties the context afterwards, and `flushAutomatically` sends waiting changes first. The same method with a loop over entities would load each row and send an update for each.

To insert many entities quickly, set `spring.jpa.properties.hibernate.jdbc.batch_size=50`, use `SEQUENCE` for the ids, and call `flush` and `clear` on the `EntityManager` every few hundred objects. Otherwise the context grows until the memory is full.

### Conditions that change

A search form has eight optional filters. A query for each combination is impossible. A **specification** is a condition as an object, and you can join them:

```java
static Specification<Order> hasStatus(OrderStatus status) {
    return (order, query, cb) ->
        status == null ? null : cb.equal(order.get("status"), status);
}

Page<Order> found = orders.findAll(
    hasStatus(filter.status()).and(createdAfter(filter.from())), pageable);
```

The repository must also extend `JpaSpecificationExecutor<Order>`. `null` means no condition. For complex searches, `JdbcClient` with SQL built from fixed pieces and parameters is often easier to read.

### Transactions of repositories

Each inherited repository method runs in a transaction of its own if none is active. Reading methods use a read-only one. Two calls are therefore two transactions, unless your service method has `@Transactional`. Put it on the service, where one business step begins and ends.

> `findById` returns an `Optional`. Use `orElseThrow(() -> new NotFoundException(...))`, and never `get()` without a check.

### Exercise

The method `orders.findAll().stream().filter(o -> o.getStatus() == PAID).count()` is slow. Explain what it does and write a better one.

### Solution

It loads every order as an entity into memory, all columns and all rows, only to count some. Declare `long countByStatus(OrderStatus status);` in the repository and call `orders.countByStatus(PAID)`. The database counts, often with an index only, and one number travels over the network.

### Key points

- Method names become queries, and a wrong field name stops the start.
- JPQL speaks of entities and fields. Native SQL speaks of tables.
- Load entities to change, projections to show.
- `Page` runs an extra count, `Slice` does not. Sort by something unique.
- Bulk updates skip the persistence context, so clear it.

### Questions

Question: How can an interface without an implementation work as a repository?
Answer: At startup Spring Data creates a proxy object for the interface. Calls to inherited methods go to a general implementation, and for your own methods it builds a query from the method name or from the Query annotation.

Question: What is the difference between Page and Slice?
Answer: Page also runs a count query, so it knows the total number of elements and pages. Slice loads one row more than asked and only knows whether there is a next part. For large tables or endless scrolling, Slice is cheaper.

Question: After a @Modifying update, the entity in memory still has the old value. Why?
Answer: The statement goes directly to the database and does not touch the persistence context. Loaded entities keep their old values. Use clearAutomatically, or load the entities after the bulk update.

Question: When do you use a projection?
Answer: When data is only shown. It selects only the needed columns, creates no managed entities, needs no dirty checking and cannot trigger lazy loading. Entities are for use cases that change data and need the rules in them.

Question: Where should @Transactional go: repository, service or controller?
Answer: On the service method, because it covers one complete business step that may use several repositories. A controller would hold the transaction during the web work, and separate repository transactions could leave half of the step done.

## Relations between entities
An order belongs to a customer and has several lines. In tables, a foreign key connects them: `orders.customer_id` and `order_line.order_id`. In objects there are references and lists. JPA maps one to the other, and you must say how.

```java
@Entity
@Table(name = "orders")
public class Order {
    @Id
    @GeneratedValue
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id")
    private Customer customer;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL,
               orphanRemoval = true)
    private List<OrderLine> lines = new ArrayList<>();

    public void addLine(Product product, int quantity) {
        lines.add(new OrderLine(this, product, quantity));
    }

    public void removeLine(OrderLine line) {
        lines.remove(line);
    }
}

@Entity
public class OrderLine {
    @Id
    @GeneratedValue
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id")
    private Order order;
    // product, quantity
}
```

The table is called `orders`, because `order` is a reserved word in SQL.

### The owning side

A relation in the database is stored in one place: the foreign key. In Java it can be seen from two sides, and they may disagree. JPA therefore names one side the **owner**. It is the side with the foreign key, the one with `@JoinColumn`. Only the owner counts when Hibernate writes.

`mappedBy = "order"` says: "I am not the owner. Look at the field `order` in `OrderLine`." So if you only call `order.getLines().add(line)` and forget to set `line.order`, the foreign key stays null. That is why `addLine` sets both sides, and why nobody outside should get the raw list to change it.

### Cascade and orphan removal

**Cascade** passes an action on to the related objects. With `CascadeType.ALL`, saving the order saves its lines, and deleting it deletes them. `orphanRemoval` goes further: a line that you take out of the list is deleted.

Use both only for parts that cannot live without the whole, as lines and orders. Never cascade from many to one. With `CascadeType.REMOVE` on `customer`, deleting one order would delete the customer, and with it maybe all other orders.

### The kinds of relations

| Annotation | Example | Default loading |
|---|---|---|
| `@ManyToOne` | order to customer | at once |
| `@OneToOne` | user to profile | at once |
| `@OneToMany` | order to lines | when touched |
| `@ManyToMany` | book to tags | when touched |

Loading "at once" is a poor default, as the next lesson shows. Write `fetch = FetchType.LAZY` on every `@ManyToOne` and `@OneToOne`.

### Many to many

`@ManyToMany` with a `@JoinTable` hides the table between the two. It is fine for simple tags. Use a `Set`, not a `List`: with a list, removing one entry makes Hibernate delete all rows of the relation and insert the rest again. As soon as the relation has data of its own, such as the date when a student joined a course, it is a thing with a name. Make it an entity, `Enrollment`, with two `@ManyToOne`. Most real relations end there, so many teams start there.

### Do you need the other direction?

Every relation can stay one-sided. An order needs its lines. But does a customer need `List<Order>`? A good customer may have ten thousand, and touching the list loads them all. Leave it out, and write `orders.findByCustomerId(id, pageable)`. Map a list only if it is small and belongs to the object.

You can also reference only by id: `private Long customerId;`. Between large parts of a system this is often better, since nobody can walk by accident from an order to the invoices of its customer.

### Values without an id

An address is not a thing of its own. It is a group of columns. Use `@Embeddable`:

```java
@Embeddable
public record Address(String street, String city, String zip) {}

@Embedded
private Address shippingAddress;
```

The columns lie in the table of the order. Records can be embeddables with current Hibernate versions, though not entities.

### Class hierarchies

If `CardPayment` and `BankPayment` extend `Payment`, there are three ways to store them:

| Strategy | Tables | Note |
|---|---|---|
| `SINGLE_TABLE` | one, with a type column | fastest, but columns of subclasses must allow null |
| `JOINED` | one for each class | clean, needs joins |
| `TABLE_PER_CLASS` | one for each concrete class | slow to query the parent |

Often you need no inheritance here: a `type` column and one class are enough.

> Do not return entities with two-sided relations as JSON. The order writes its lines, each line writes its order, and so on without end. Your output records prevent this.

### Exercise

`Team` has many `Player`s. A player can change the team, and players exist without a team. Decide: which side owns the relation, which cascade types, and is `orphanRemoval` right?

### Solution

`Player` owns it, because the foreign key `team_id` is in its table: `@ManyToOne(fetch = LAZY) @JoinColumn(name = "team_id")`, and the column may be null. No `REMOVE` cascade and no `orphanRemoval`: deleting a team, or taking a player out of the list, must not delete the player. A method `player.moveTo(team)` that sets the owner side is enough. The list in `Team` is optional.

### Key points

- The side with the foreign key owns the relation, and only it is written.
- Set both sides in one method such as `addLine`.
- Cascade and `orphanRemoval` only from a whole to its own parts.
- Set `@ManyToOne` and `@OneToOne` to lazy.
- Turn a many to many relation with data into its own entity.

### Questions

Question: What does mappedBy mean?
Answer: It marks the side that does not own the relation and names the field on the other side that does. Hibernate writes only what the owning side says, which is the one with the foreign key. If you change only the mappedBy side, nothing is stored.

Question: What is the difference between CascadeType.REMOVE and orphanRemoval?
Answer: With cascade remove, the children are deleted when the parent is deleted. With orphanRemoval, a child is also deleted when it is taken out of the parent's collection. Both make sense only when the child belongs to exactly one parent.

Question: When do you replace @ManyToMany by an entity?
Answer: When the relation carries its own data, such as a date, a role or a price, or when I need to query it or control its rows. Then an entity with two ManyToOne relations is clearer, and changes are single inserts and deletes.

Question: Would you map all orders as a list in the customer entity?
Answer: Usually not. The list has no limit, and touching it loads everything. A repository query with paging gives exactly what a screen needs. I map collections only when they are small and are changed together with their owner.

## Lazy loading and the N+1 problem
You show 50 orders with the name of each customer. The page takes two seconds, and the log shows 51 statements. This is the most common performance problem with JPA, and one of the most common interview questions.

### Lazy and eager

A **lazy** relation is not loaded with its owner. For `order.getCustomer()`, Hibernate puts in a stand-in object, a **proxy**, that knows only the id. The first call of another method on it, such as `getName()`, runs a query. An **eager** relation is loaded together with its owner every time.

Lazy sounds slow and eager sounds safe, but it is the other way round. A lazy relation can be loaded when a use case needs it. An eager one can never be switched off, and every use pays for it, also those that only need the date.

### What N+1 is

```java
List<Order> list = orders.findByStatus(OrderStatus.OPEN);
for (Order order : list) {
    names.add(order.getCustomer().getName());
}
```

```text
select ... from orders where status=?          one query
select ... from customer where id=?            again for each customer
select ... from customer where id=?
...
```

One query for the list, and N more for the relations. Each is fast, but each needs a round trip over the network. With `EAGER` it is no better: a JPQL query loads the orders, and Hibernate then loads each missing customer with its own query.

### Four cures

**1. Join fetch.** Load the relation in the same query.

```java
@Query("select o from Order o join fetch o.customer where o.status = :status")
List<Order> findWithCustomer(OrderStatus status);
```

**2. Entity graph.** The same without writing the query:

```java
@EntityGraph(attributePaths = "customer")
List<Order> findByStatus(OrderStatus status);
```

**3. Projection.** If you only show data, select the few columns into a record, as in the lesson on repositories. This is the best choice for lists.

**4. Batch loading.** With `spring.jpa.properties.hibernate.default_batch_fetch_size=50`, Hibernate loads missing relations in groups: `where id in (?, ?, ...)`. Then 50 orders need 2 queries and not 51. It is one line, needs no change in the code and is a good safety net for the whole application.

### Traps with collections

Joining a collection multiplies rows. An order with 10 lines gives 10 rows. Two collections at once, 10 lines and 5 payments, give 50 rows for one order. Hibernate refuses to join two lists and throws `MultipleBagFetchException`. Changing the lists to sets removes the error but not the 50 rows. Fetch one collection with a join, and the other in a second query or by batch loading.

Paging with a join on a collection is worse. The database cannot count 20 orders if each has a different number of rows. So Hibernate loads everything and cuts the page in memory, with this warning:

```text
HHH90003004: firstResult/maxResults specified with collection fetch;
applying in memory
```

Take this warning seriously. The cure is to load the page of ids first, and then the orders with their lines `where o.id in :ids`, or to use batch loading.

### LazyInitializationException

If the transaction is over and the persistence context is closed, a proxy cannot load any more:

```text
LazyInitializationException: Could not initialize proxy
[com.example.shop.Customer#3] - no session
```

The code asks for data that nobody loaded in time. Decide inside the service what the caller needs, load it with one of the cures, and return a record.

Boot hides this error in web requests, because it keeps the persistence context open until the response is written. This is called **open session in view**, and Boot writes a warning about it at startup. The danger is that the JSON writer can run queries that no one planned, and a connection may be kept for the whole request. Switch it off early in a project:

```yaml
spring:
  jpa:
    open-in-view: false
```

Then missing loads show up in development, and not as slow pages later.

### Finding it

Log the SQL in development and look at what one click does. In tests, count the statements: with `hibernate.generate_statistics=true`, Hibernate counts them, and a test can check that a list of 50 needs no more than 2. That way the problem cannot come back unnoticed.

> The second level cache of Hibernate keeps entities between transactions. It helps for small tables that rarely change, such as countries. It is not a cure for N+1.

### Exercise

A page shows 20 products. For each it shows the category name and the number of reviews. Reviews can be thousands for one product. How many queries does the simple code run, and what do you write?

### Solution

The simple code runs 1 query for the products, up to 20 for the categories and 20 for the reviews. The last ones load thousands of review objects only to count them. A projection does everything in one:

```java
@Query("""
        select new com.example.shop.ProductCard(
            p.id, p.name, c.name,
            (select count(r) from Review r where r.product = p))
        from Product p join p.category c
        """)
Slice<ProductCard> cards(Pageable pageable);
```

The database counts, and nothing else is loaded. Counting in the database is always better than `product.getReviews().size()`.

### Key points

- N+1 is one query for a list and one more for each element.
- Make relations lazy and load per use case: join fetch, entity graph, projection or batch size.
- Do not join two collections, and do not page over a joined collection.
- `LazyInitializationException` means that data was not loaded inside the transaction.
- Switch `open-in-view` off and watch the SQL log.

### Questions

Question: What is the N+1 problem and how do you solve it?
Answer: A query loads N entities, and then a lazy relation is loaded for each with its own query. I load the relation in the first query with join fetch or an entity graph, use a projection for pure display, or set a batch fetch size so that relations load in groups.

Question: Why not simply make the relation eager?
Answer: Then every use of the entity pays for it, also where it is not needed, and it cannot be switched off for a query. With JPQL queries, eager relations are still loaded by extra selects, so N+1 stays. Lazy with explicit loading per use case is better.

Question: What causes a LazyInitializationException?
Answer: Code touches a lazy relation after the persistence context was closed, for example in the controller after the transaction. The right fix is to load what is needed inside the service and return a DTO. Keeping the session open for the view only hides the problem.

Question: What is wrong with join fetch on a collection together with paging?
Answer: The join returns one row for each child, so the database cannot limit by parents. Hibernate then reads all rows and pages in memory, which can exhaust it. Load the ids of the page first and fetch the collections for these ids in a second query.

Question: What does open-in-view do, and why do many teams turn it off?
Answer: It keeps the persistence context open until the web response is finished, so lazy loading works in the view. It hides missing fetches, allows queries during JSON writing and can hold connections longer. With it off, such mistakes appear in development.
