---
title: The basics
level: basic
---

## Starters and auto-configuration
Spring is a large set of Java libraries. Spring Boot makes them quick to start with. A starter is one dependency that brings the libraries for a job in versions that fit together. Auto-configuration then looks at what is on the class path and in your settings, and creates sensible objects for you. With the web starter, you get an embedded web server and JSON support without setup, so the app runs from a plain `main` method. If you define your own object of the same kind, Boot usually steps back and uses yours. Nothing is hidden for good: start with `--debug` to see a report of what was configured and why.

```java
package com.example.shop;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class ShopApplication {
    public static void main(String[] args) {
        SpringApplication.run(ShopApplication.class, args);
    }
}
```

### Key points

- It creates common objects based on the libraries and settings it finds.

### Questions

Question: What does auto-configuration do, and what happens when you define your own bean instead?
Answer: It creates common objects based on the libraries and settings it finds. If you define your own bean of that kind, Boot usually does not create its default and uses yours.

## Beans and constructor injection
A bean is an object that Spring creates and manages. Classes marked with `@Component`, `@Service` or `@Repository` are found by scanning the package of your main class and the packages below it. When a bean needs another one, ask for it in the constructor. Spring passes it in. With constructor injection the fields can be `final`, missing parts are noticed at startup, and a unit test can create the class with plain `new`.

By default there is one instance of each bean for the whole app, and many requests use it at the same time. So never keep data of one request in a field.

```java
@Service
public class OrderService {
    private final OrderRepository orders;
    private final MailSender mail;

    public OrderService(OrderRepository orders, MailSender mail) {
        this.orders = orders;
        this.mail = mail;
    }

    public void place(Order order) {
        orders.save(order);
        mail.sendReceipt(order);
    }
}
```

### Key points

- A service is a single shared instance by default, and many requests use it at once.

### Questions

Question: Why is it a bug to store the current user in a field of a service class?
Answer: A service is a single shared instance by default, and many requests use it at once. One request would overwrite the user of another. Pass the user as a method parameter instead.

## REST controllers
A class with `@RestController` handles web requests, and its return values are written to the response as JSON. `@GetMapping` and similar annotations connect a method to a path and an HTTP method. `@PathVariable` reads a part of the path, `@RequestParam` reads the query string, and `@RequestBody` turns JSON into an object. Keep controllers thin: read the request, call a service, return the answer. Return a small response class, often a Java record, not your database entity. An entity can leak private columns, and it ties your public API to your tables.

```java
@RestController
@RequestMapping("/orders")
public class OrderController {
    private final OrderService service;

    public OrderController(OrderService service) {
        this.service = service;
    }

    @GetMapping("/{id}")
    public OrderView one(@PathVariable long id) {
        return service.find(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OrderView create(@RequestBody NewOrder body) {
        return service.create(body);
    }
}
```

### Key points

- The entity may contain fields the client must not see, and any table change would change the public API.

### Questions

Question: Why should a controller return a separate response class instead of the database entity?
Answer: The entity may contain fields the client must not see, and any table change would change the public API. A separate class makes you choose exactly what is sent.
