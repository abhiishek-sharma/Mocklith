---
title: In depth
level: advanced
---

## The service container and providers
The service container creates objects. When a constructor asks for a class, the container builds it, together with everything it needs. For an interface, you tell it which class to use, in the `register` method of a service provider. Then your code depends on the interface, and a test can bind a fake. `bind` gives a new object each time, `singleton` keeps one, and `scoped` keeps one per request or job.

In `register`, only add bindings, because other providers may not be ready. Use services in `boot`. Facades such as `Cache::get()` look static, but they fetch an object from the container, so they can be replaced in tests. They hide what a class needs, so use the constructor for important dependencies. Read `env()` only in config files. Once the config is cached, the `.env` file is not loaded, and `env()` elsewhere can return null.

```php
<?php

class PaymentServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(PaymentGateway::class, function ($app) {
            return new HttpPaymentGateway(
                $app->make(HttpClient::class),
                config('services.payments.url'),
            );
        });
    }
}

class CheckoutController extends Controller
{
    public function __construct(private PaymentGateway $payments) {}
}

// in a test
$this->app->instance(PaymentGateway::class, new FakePaymentGateway());
```

### Key points

- Production usually caches the configuration, and then the .env file is not loaded.

### Questions

Question: A call to env in a service works locally but returns null in production. What is the reason?
Answer: Production usually caches the configuration, and then the .env file is not loaded. Read env only in config files and use the config function everywhere else.

## Long-lived workers and leaking state
With PHP-FPM, each request starts with fresh application memory, so mistakes with static data disappear at the end. Octane works differently: it starts the app once and keeps it in memory for many requests. This saves the startup time, but anything stored in a static property or a singleton stays for the next user. A singleton that received the request in its constructor keeps the old request. A static array that grows is a memory leak.

Use `scoped` for services that hold data of one request, and pass the request as a method argument. Give workers a maximum number of requests, so slow leaks are cut off. Queue workers have the same rules, because they also live long. Before you choose Octane, measure: if the time goes into slow queries, a faster startup changes little.

```php
<?php

class CurrentTenant
{
    private ?Tenant $tenant = null;

    public function set(Tenant $tenant): void
    {
        $this->tenant = $tenant;
    }

    public function get(): ?Tenant
    {
        return $this->tenant;
    }
}

// Wrong with Octane: one object for all requests of a worker
$this->app->singleton(CurrentTenant::class);

// Right: a new object for each request or job
$this->app->scoped(CurrentTenant::class);
```

### Key points

- Search for state that survives a request, such as static properties and singletons that store a user, tenant or request.

### Questions

Question: An app that was safe under PHP-FPM shows the data of another customer under Octane. What would you search for?
Answer: Search for state that survives a request, such as static properties and singletons that store a user, tenant or request. Under PHP-FPM this memory is cleared after each request, but Octane keeps it.
