---
title: In depth
level: advanced
---

## Transactions work through a proxy
`@Transactional` works because Spring gives other beans a proxy, an object that wraps your bean. The proxy starts the transaction, calls your method, and then commits or rolls back. This explains the usual surprises. If one method of a class calls another method of the same class, the call does not go through the proxy, so the annotation on the second method has no effect. Private methods cannot be intercepted either.

By default, only unchecked exceptions and errors cause a rollback. A checked exception commits, unless you set `rollbackFor`. If you catch an exception inside the method, the proxy never sees it. Do not call a slow remote service inside a transaction, because the database connection stays in use while you wait, and the pool can run empty.

```java
@Service
public class ImportService {
    private final RowSaver saver;

    public ImportService(RowSaver saver) {
        this.saver = saver;
    }

    public void importAll(List<Row> rows) throws ImportException {
        for (Row row : rows) {
            saver.saveOne(row); // another bean, so the proxy is used
        }
    }
}

@Service
class RowSaver {
    @Transactional(rollbackFor = Exception.class)
    public void saveOne(Row row) throws ImportException {
        // several writes that must succeed or fail together
    }
}
```

### Key points

- The transaction is started by a proxy around the bean.

### Questions

Question: A method calls this.saveOne, which is marked @Transactional, but no transaction starts. Why?
Answer: The transaction is started by a proxy around the bean. A call through this stays inside the object and skips the proxy. Move the method to another bean, or put the transaction on the outer method.

## Threads, connection pools and virtual threads
In a classic Spring MVC app, each request uses one thread until it is done. If a slow partner service holds those threads, new requests wait even though the CPU is idle. Virtual threads, available from Java 21, make waiting cheap: a blocked virtual thread gives its real thread back. You turn them on with one setting, and normal blocking code can then serve many more waiting requests.

They do not make calculations faster, and they do not add database connections. The pool, often only about ten connections, becomes the new limit, and requests now wait there. So set timeouts on every outside call, keep transactions short, and limit how many calls you make to weak partners. A much larger pool is rarely the answer, since the database has its own limits.

```yaml
spring:
  threads:
    virtual:
      enabled: true
  datasource:
    hikari:
      maximum-pool-size: 10
      connection-timeout: 2000
```

### Key points

- More requests can now run at the same time, but the number of connections is the same.

### Questions

Question: After you turn on virtual threads, many requests fail while waiting for a database connection. Why?
Answer: More requests can now run at the same time, but the number of connections is the same. The pool is the new bottleneck. Shorten transactions, limit the parallel work and check for slow queries before you raise the pool size.

## Test slices and the full context
Choose the smallest test that can fail for the right reason. Business rules need no Spring at all: create the class with `new` and pass fakes. A slice test starts only one layer. `@WebMvcTest` loads the web layer, so you can check paths, JSON, validation and security with fake services. `@DataJpaTest` loads the repositories. `@SpringBootTest` starts the whole app, so keep it for a few important flows.

Spring keeps started contexts and reuses them for tests with the same configuration. Every different set of mock beans or properties needs a new context, which is the usual reason for a slow test suite. An in-memory database can also hide problems, because its SQL differs from your real one. Run repository tests against the real database type in a container.

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean OrderService service;

    @Test
    void rejectsAnEmptySku() throws Exception {
        mvc.perform(post("/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"sku\": \"\", \"quantity\": 1}"))
           .andExpect(status().isBadRequest());

        verifyNoInteractions(service);
    }
}
```

### Key points

- Spring reuses a context only when the configuration is the same.

### Questions

Question: Your Spring test suite became slow because the app starts again and again. What causes this and what helps?
Answer: Spring reuses a context only when the configuration is the same. Different mock beans, profiles or properties each need a new one. Share one test setup, use slices, and test plain logic without Spring.
