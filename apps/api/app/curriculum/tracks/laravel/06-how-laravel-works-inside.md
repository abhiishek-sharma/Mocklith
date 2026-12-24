---
title: How Laravel works inside
level: advanced
---

## The service container and providers
You wrote a parameter of type `Feed` in a controller, and an object was there. You asked for an interface, and the right class arrived. Behind both is the **service container**, the heart of Laravel. If you understand it, the rest of the framework stops being magic.

### What it does

The container answers one question: "give me an object of this type". If the type is a normal class, it reads the constructor, creates everything that the constructor needs in the same way, and then the object itself. This is called **autowiring**, and it needs no configuration.

It cannot guess two things: which class to use for an interface, and which value to use for a plain parameter such as an address. You tell it in a **service provider**.

```php
<?php
namespace App\Providers;

use App\Payments\{HttpPaymentGateway, PaymentGateway};
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Support\ServiceProvider;

class PaymentServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(PaymentGateway::class, function (Application $app) {
            return new HttpPaymentGateway(
                config('services.payments.url'),
                $app->make(Signer::class),
            );
        });
    }

    public function boot(): void
    {
        // here all providers are registered, and services can be used
    }
}
```

`make:provider` creates the file and lists it in `bootstrap/providers.php`.

### register and boot

Laravel first calls `register` on all providers and then `boot` on all. In `register`, only add bindings. If you ask for a service there, its provider may not have run yet. In `boot`, everything exists, so this is the place for gates, scopes, view data and rate limits.

### Lifetimes

| Method | Result |
|---|---|
| `bind` | a new object every time |
| `singleton` | one object for the life of the application |
| `scoped` | one object per request or job |
| `instance` | exactly the object that you pass |

With PHP-FPM, the application lives for one request, so `singleton` and `scoped` look the same. In a queue worker or with Octane, the application lives for many. A singleton that remembers the current user then shows this user to the next visitor. Use `scoped` for anything that belongs to one request.

### Different classes for different users

Two classes need the same interface, but not the same object:

```php
<?php
$this->app->when(InvoiceExporter::class)
    ->needs(Filesystem::class)
    ->give(fn () => Storage::disk('s3'));
```

This is **contextual binding**. For configuration values there are attributes in the constructor, for example `#[Config('app.timezone')] string $timezone`, with classes from `Illuminate\Container\Attributes`.

### Build it yourself

This small container shows the main idea in plain PHP:

```php
<?php
interface Gateway { public function name(): string; }
final class HttpGateway implements Gateway
{
    public function name(): string { return "http"; }
}
final class Checkout
{
    public function __construct(public Gateway $gateway) {}
}

final class MiniContainer
{
    private array $bindings = [];
    private array $shared = [];

    public function singleton(string $type, Closure $make): void
    {
        $this->bindings[$type] = fn () => $this->shared[$type] ??= $make($this);
    }

    public function make(string $type): object
    {
        if (isset($this->bindings[$type])) {
            return $this->bindings[$type]();
        }
        $constructor = (new ReflectionClass($type))->getConstructor();
        $arguments = array_map(
            fn (ReflectionParameter $p) => $this->make($p->getType()->getName()),
            $constructor?->getParameters() ?? [],
        );
        return new $type(...$arguments);
    }
}

$app = new MiniContainer();
$app->singleton(Gateway::class, fn () => new HttpGateway());
$one = $app->make(Checkout::class);
$two = $app->make(Checkout::class);
echo $one->gateway->name(), "\n";
var_dump($one === $two, $one->gateway === $two->gateway);
```

Output:
```text
http
bool(false)
bool(true)
```

`Checkout` is new each time, and the gateway is shared, because only the gateway was registered as a singleton.

### Where Laravel uses it

The container creates controllers, middleware, jobs, listeners, commands and form requests. It fills the parameters of controller methods and of `handle` in jobs. Your own classes get the same service if you let the container create them. If you write `new Checkout()`, you are on your own. Use the constructor, and call `app(Checkout::class)` only at borders where nothing is injected.

### Exercise

`ReportController` needs a `Clock` interface with `now()`. In production it should use `SystemClock`, and one test needs a fixed time. Show the binding and the line in the test.

### Solution

```php
<?php
// AppServiceProvider::register
$this->app->bind(Clock::class, SystemClock::class);

// in the test, before the request
$this->app->instance(Clock::class, new FixedClock('2026-03-01 09:00'));
```

If the constructor of the class needs nothing special, `bind` takes the name of the class and no closure is needed. The controller does not change.

### Key points

- The container builds classes from the types in their constructors.
- Interfaces and plain values must be bound in a provider.
- `register` is for bindings, and `boot` is for using services.
- `scoped` protects against data that leaks between requests in long-lived processes.

### Questions

Question: What is the difference between bind, singleton and scoped?
Answer: bind creates a new object for each request to the container. singleton keeps one object for the life of the application. scoped keeps one per HTTP request or job and forgets it afterwards, which matters in queue workers and Octane.

Question: Why should you not use another service inside the register method?
Answer: Providers register one after another, so the service may not be bound yet. Laravel calls boot only after all providers are registered, and there you can use everything.

Question: You get the error "Target [App\Contracts\Gateway] is not instantiable". What is missing?
Answer: A class asks for the interface, and the container has no binding that says which class to use. Bind the interface to a class in a service provider, and check that the provider is listed.

## Facades, the pipeline and the request lifecycle
You have used `Cache::get`, middleware and route files for a while. This lesson opens the box and shows how a request really travels. You will be able to follow it with a debugger, and you can answer the interview question "what is a facade?" without repeating a phrase.

### Facades

`Cache::get('x')` looks like a static method. There is none. A **facade** is a small class with one task: it knows the name of a service in the container. PHP calls the magic method `__callStatic` for the missing method, and the facade passes the call to the real object.

```php
<?php
final class Container
{
    public static array $services = [];
}

abstract class Facade
{
    abstract protected static function name(): string;

    public static function swap(object $service): void
    {
        Container::$services[static::name()] = $service;
    }

    public static function __callStatic(string $method, array $arguments): mixed
    {
        return Container::$services[static::name()]->$method(...$arguments);
    }
}

final class Greeter
{
    public function hello(string $name): string { return "Hello $name"; }
}

final class Greet extends Facade
{
    protected static function name(): string { return "greeter"; }
}

Container::$services["greeter"] = new Greeter();
echo Greet::hello("Mina"), "\n";

Greet::swap(new class {
    public function hello(string $name): string { return "fake $name"; }
});
echo Greet::hello("Mina"), "\n";
```

Output:
```text
Hello Mina
fake Mina
```

This is why facades can be tested: `Cache::shouldReceive(...)` and `Mail::fake()` replace the object behind the name.

There are three ways to reach the same service: the facade, a helper such as `cache()`, and injection of the interface `Illuminate\Contracts\Cache\Repository`. Facades are short and good in routes and controllers. Injection shows openly what a class needs, so prefer it in your business classes. A constructor with nine parameters tells you that the class does too much. Nine facades hidden in the methods do not tell you.

### The pipeline

Middleware forms layers, like the skins of an onion. The code behind it is short. Each layer gets a function that runs the rest:

```php
<?php
function pipeline(array $layers, callable $core): callable
{
    return array_reduce(
        array_reverse($layers),
        fn (callable $next, callable $layer) =>
            fn (string $request) => $layer($request, $next),
        $core,
    );
}

$log = function (string $request, callable $next): string {
    echo "in $request\n";
    $response = $next($request);
    echo "out $response\n";
    return $response;
};
$auth = fn (string $request, callable $next): string =>
    str_contains($request, "token") ? $next($request) : "401";

$handle = pipeline([$log, $auth], fn (string $request) => "200");
$handle("GET /orders token");
$handle("GET /orders");
```

Output:
```text
in GET /orders token
out 200
in GET /orders
out 401
```

The list is wrapped from the inside out, so the first layer ends up outside. In the second request `$auth` does not call `$next`, so the core never runs, but the log layer still sees the answer. You can use the same tool for your own steps with `Pipeline::send($order)->through([...])->thenReturn()`.

### The whole way

1. `public/index.php` loads the autoloader and `bootstrap/app.php`, which creates the application. The application **is** the container.
2. The HTTP kernel **bootstraps**: it loads the environment and the config, sets up error handling, registers the facades, and calls `register` and then `boot` on all providers.
3. The request goes through the global middleware.
4. The router finds the route, and the middleware of the route runs.
5. The parameters are bound to models. The container creates the controller and calls the method.
6. What the method returns becomes a response: a string becomes HTML, an array or a model becomes JSON, a view is rendered.
7. The response goes back through the layers and is sent. Then `terminate` methods run.

Steps 1 and 2 happen in every request under PHP-FPM. That is the price of the fresh start, usually some milliseconds. `php artisan optimize` makes it smaller, and Octane keeps the application in memory.

### How Eloquent uses the same tricks

`$post->title` is not a property. The model has `__get`, which looks into the array of attributes, applies casts and accessors, and finally checks whether a relation has this name. `Post::where(...)` goes through `__callStatic` to a new query builder. So an editor needs help to know these names, and helper packages can generate it.

### Exercise

Someone says: "Facades are static classes, so they cannot be tested and should never be used." Write a correct answer in three or four sentences.

### Solution

Facades are not static classes. They pass each call to an object from the container, and that object can be replaced, which is what `Mail::fake()` does. The real disadvantage is that they hide what a class depends on. So they are fine in controllers and routes, and in business classes constructor injection is clearer.

### Key points

- A facade passes calls to an object in the container through `__callStatic`.
- Middleware is a chain of functions, built from the inside out.
- The application object is the container, and each request bootstraps it anew under PHP-FPM.
- Eloquent attributes and static queries work through magic methods.

### Questions

Question: What is a facade in Laravel?
Answer: It is a class that gives a short, static-looking way to a service in the container. The facade knows the name of the service, and __callStatic passes the method call to the real object. That object can be replaced in tests.

Question: In which order do the middleware layers [A, B] run?
Answer: A runs first on the way in, then B, then the controller. On the way out, B finishes first and then A. If A does not call $next, neither B nor the controller runs.

Question: What happens before your controller is called?
Answer: The application is created, the environment and configuration are loaded, and all providers are registered and booted. Then the request passes the global middleware, the router finds the route, its middleware runs, and models are bound to the parameters.
