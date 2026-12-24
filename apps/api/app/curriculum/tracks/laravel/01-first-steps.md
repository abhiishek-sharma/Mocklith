---
title: First steps
level: basic
---

## Create a project and follow a request
Every web application needs the same parts: something that connects an address to code, a way to talk to the database, forms, logins, mail and tests. You can write them all in plain PHP, and then every project looks different. **Laravel** is a framework that brings these parts, already connected, with one agreed place for each kind of code. You should know basic PHP before you start: classes, arrays, closures and Composer.

### Create and run

```bash
composer create-project laravel/laravel shop
cd shop
php artisan migrate
composer run dev
```

The first command downloads the framework and a skeleton project. `artisan` is Laravel's command line tool. `migrate` creates the tables, by default in an SQLite file, so you need no database server at first. `composer run dev` starts the development server, a queue worker and the tool that builds CSS and JavaScript. To run only the server, use `php artisan serve`. Then open `http://localhost:8000`.

### The folders you will use

| Place | What belongs there |
|---|---|
| `routes/web.php` | the list of addresses |
| `app/Http/Controllers` | code that answers requests |
| `app/Models` | classes for database tables |
| `resources/views` | HTML templates |
| `database/migrations` | changes to the tables |
| `config/` | settings, which read from `.env` |
| `tests/` | tests |
| `public/` | the only folder that the web server shows |
| `storage/logs/laravel.log` | errors and log messages |
| `bootstrap/app.php` | routing files, middleware and error handling |

### What happens in a request

1. The web server passes the request to `public/index.php`.
2. That file starts the application and turns the request into an object.
3. The request passes through **middleware**: small steps that start the session, check a token and more.
4. The **router** finds the route that fits the address and the method.
5. The route calls a controller method, which uses models and returns a view, JSON or a redirect.
6. The answer goes back through the middleware to the browser.

Keep this picture in mind. When something does not work, ask at which step it stops.

### A first route

```php
<?php
// routes/web.php
use Illuminate\Support\Facades\Route;

Route::get('/hello/{name}', function (string $name) {
    return "Hello, $name";
});
```

Open `/hello/mina` and you see the text. The part in braces is a parameter, and Laravel passes it to the function.

### Settings and secrets

The file `.env` holds what differs between machines: the database address, mail settings, keys. It is not committed. The files in `config/` read it with `env()`, and your code reads the config:

```php
<?php
// config/services.php
return [
    'rates' => [
        'url' => env('RATES_URL', 'https://rates.example.com'),
        'timeout' => 5,
    ],
];

// anywhere in the application
$url = config('services.rates.url');
```

> Call `env()` only inside the config files. In production the configuration is cached into one file, and then `.env` is not read any more, so `env()` in other places returns null.

`APP_KEY` in `.env` encrypts cookies and other data. Each installation needs its own, made with `php artisan key:generate`. `APP_DEBUG=true` shows detailed error pages. It must be false in production, because these pages show code and settings.

### Helpful commands

| Command | Does |
|---|---|
| `php artisan list` | all commands |
| `php artisan make:model Product -mfc` | a model with migration, factory and controller |
| `php artisan route:list` | all routes with their controllers |
| `php artisan tinker` | a prompt where you can call your own code |
| `php artisan about` | versions and settings |
| `php artisan config:show app` | the settings as Laravel sees them |

### Exercise

Add a route `/sum/{a}/{b}` that returns the sum of two whole numbers as text. An address such as `/sum/2/x` should give a 404 page.

### Solution

```php
<?php
Route::get('/sum/{a}/{b}', function (int $a, int $b) {
    return (string) ($a + $b);
})->whereNumber(['a', 'b']);
```

`whereNumber` makes the route fit only if both parts consist of digits. Otherwise no route matches, and Laravel answers with 404.

### Key points

- Laravel gives each kind of code one agreed place.
- A request goes through `public/index.php`, middleware, the router and a controller.
- Read `env()` only in config files, and use `config()` everywhere else.
- `APP_DEBUG` must be false in production.

### Questions

Question: A call to env in a service works locally but returns null in production. What is the reason?
Answer: Production usually caches the configuration, and then the .env file is not loaded. Read env only in config files and use the config function everywhere else.

Question: Describe the way of a request through a Laravel application.
Answer: The web server passes it to public/index.php, which starts the application. The request goes through the global and the route middleware, the router picks a route, and the controller returns a response. The response then goes back through the middleware to the client.

Question: Why is only the public folder reachable from the web?
Answer: The other folders hold the .env file with secrets, logs, code and the vendor folder. If the web root were the project folder, a visitor could download them.

## Routes and controllers
A route says: for this method and this address, run this code. A closure in the routes file is fine for a test. A real application moves the code into **controllers**, classes that group the actions for one kind of thing.

```bash
php artisan make:controller PostController --model=Post --resource
```

```php
<?php
// routes/web.php
use App\Http\Controllers\{HomeController, PostController};

Route::get('/', HomeController::class)->name('home');
Route::resource('posts', PostController::class);
```

`Route::resource` creates seven routes with one line:

| Method and address | Action | Route name |
|---|---|---|
| GET `/posts` | `index` | `posts.index` |
| GET `/posts/create` | `create` | `posts.create` |
| POST `/posts` | `store` | `posts.store` |
| GET `/posts/{post}` | `show` | `posts.show` |
| GET `/posts/{post}/edit` | `edit` | `posts.edit` |
| PUT or PATCH `/posts/{post}` | `update` | `posts.update` |
| DELETE `/posts/{post}` | `destroy` | `posts.destroy` |

Limit the list with `->only(['index', 'show'])` or `->except([...])`. A controller with a single action can have the method `__invoke`, and then the route names only the class, as with `HomeController`.

### Names

Give routes names and build addresses from them: `route('posts.show', $post)`. If you change the address later, all links still work. `redirect()->route('posts.index')` uses names too.

### A controller

```php
<?php
namespace App\Http\Controllers;

use App\Models\Post;
use App\Services\Feed;
use Illuminate\Http\Request;

class PostController extends Controller
{
    public function __construct(private Feed $feed) {}

    public function index(Request $request)
    {
        $posts = Post::query()
            ->when($request->query('tag'), fn ($q, $tag) => $q->where('tag', $tag))
            ->latest()
            ->paginate(20);

        return view('posts.index', ['posts' => $posts]);
    }

    public function show(Post $post)
    {
        return view('posts.show', compact('post'));
    }
}
```

You never create the controller yourself. Laravel does it and looks at the types of the parameters. For `Feed` and `Request` it passes in the right objects. This is **dependency injection**, and a later lesson explains how it works.

`when` adds a condition only if the first value counts as true.

### Route model binding

In `show(Post $post)`, the route has the parameter `{post}` and the method a parameter of the same name with a model type. Laravel then loads the post with that id, or answers 404 if there is none. This is **route model binding**. The names must be equal. If the route says `{post}` and the method says `$article`, you get an empty model, which is a common puzzle for beginners.

To find a post by another column, write `{post:slug}`. For nested addresses such as `/users/{user}/posts/{post}`, add `->scopeBindings()`, and Laravel checks that the post belongs to the user.

### Groups

```php
<?php
Route::middleware('auth')
    ->prefix('admin')
    ->name('admin.')
    ->group(function () {
        Route::get('/reports', [ReportController::class, 'index'])->name('reports');
    });
```

The group gives its routes the address `/admin/reports`, the name `admin.reports` and the check that the visitor is logged in.

### Order matters

Laravel takes the first route that fits. If `/posts/{post}` stands above `/posts/archive`, then "archive" is taken for an id, and you get a 404. Put fixed addresses above those with parameters, or limit the parameter with `whereNumber`.

### Keep controllers thin

A controller should read the request, call one thing that does the work and return an answer. If a method grows past 20 or 30 lines, move the rules into a class of their own, often called an action or a service. That code can then also be used by a console command or a queued job, and you can test it without HTTP.

### Exercise

Users have a public page under `/@name`, for example `/@mina`, with the column `username`. Write the route and the controller method. Unknown names give 404.

### Solution

```php
<?php
// routes/web.php
Route::get('/@{user:username}', [ProfileController::class, 'show'])
    ->name('profile.show');

// in ProfileController
public function show(User $user)
{
    return view('profile.show', ['user' => $user]);
}
```

The binding searches the column `username`. No code for the missing user is needed. Links are built with `route('profile.show', $user)`.

### Key points

- `Route::resource` creates the seven usual routes, and `route:list` shows them.
- Route model binding loads the model by the name of the parameter and gives 404 if it is missing.
- Laravel uses the first route that fits, so put fixed addresses first.
- Use route names, and keep controllers thin.

### Questions

Question: What is route model binding?
Answer: If a route parameter and a controller parameter have the same name and the second has a model type, Laravel loads the model for the value in the address. If no row exists, it returns a 404 answer without any code from you.

Question: The controller receives an empty model and not the one from the address. What do you check?
Answer: The names. The route parameter and the variable in the method must be the same, for example {post} and $post. If they differ, Laravel only creates a new empty object for the type.

Question: Why use named routes?
Answer: Links and redirects refer to the name, so an address can change in one place without breaking the rest of the application. Names also say clearly what a link is for.

## Blade templates and components
A page needs HTML with values in it. Plain PHP can do that, but you would have to escape every value and repeat the frame of the page in every file. **Blade** is Laravel's template language. Files end in `.blade.php` and live in `resources/views`. Laravel compiles each one into plain PHP and stores the result, so Blade costs almost nothing at run time.

### The syntax

```html
<h1>{{ $post->title }}</h1>

@if ($post->comments->isEmpty())
    <p>No comments yet.</p>
@else
    @foreach ($post->comments as $comment)
        <p>{{ $loop->iteration }}. {{ $comment->body }}</p>
    @endforeach
@endif

@forelse ($tags as $tag)
    <span>{{ $tag->name }}</span>
@empty
    <span>No tags</span>
@endforelse

@auth
    <a href="{{ route('posts.edit', $post) }}">Edit</a>
@endauth
```

- `{{ $value }}` prints the value and **escapes** it, so HTML from users is shown as text. This protects you against cross-site scripting.
- `{!! $value !!}` prints without escaping. Use it only for HTML that you made or cleaned yourself. Every use is a place to check in a review.
- Lines with `@` are **directives**. Inside a loop, `$loop` knows the index, the first and the last item.
- `{{-- text --}}` is a comment that never reaches the browser.

### Layouts with components

A **component** is a piece of a page with its own file. A layout is a component too:

```html
{{-- resources/views/components/layout.blade.php --}}
@props(['title' => 'Shop'])
<!doctype html>
<html lang="en">
<head>
    <title>{{ $title }}</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body>
    <nav>{{ $nav ?? '' }}</nav>
    <main>{{ $slot }}</main>
</body>
</html>
```

```html
{{-- resources/views/posts/index.blade.php --}}
<x-layout title="All posts">
    @foreach ($posts as $post)
        <x-card :post="$post" class="wide" />
    @endforeach
    {{ $posts->links() }}
</x-layout>
```

What stands between the tags arrives in `$slot`. `@props` lists the values that the component accepts, with defaults. In `:post="$post"` the colon means that the value is PHP code. Without it, the value is plain text. Everything that is not a prop, such as `class`, is in `$attributes`, and the component can print it with `{{ $attributes->merge(['class' => 'card']) }}`.

`@vite` adds the CSS and JavaScript files that the build tool Vite produced. In older projects you will see layouts with `@extends`, `@section` and `@yield`. They do the same job.

### Forms

```html
<form method="POST" action="{{ route('posts.update', $post) }}">
    @csrf
    @method('PUT')
    <input name="title" value="{{ old('title', $post->title) }}">
    @error('title')
        <p class="error">{{ $message }}</p>
    @enderror
    <button>Save</button>
</form>
```

- `@csrf` adds a hidden token. Without it, Laravel refuses the form with status 419, "Page Expired".
- HTML forms know only GET and POST. `@method('PUT')` adds a hidden field, and Laravel treats the request as PUT.
- `old('title', ...)` gives back what the user typed if the check failed, and otherwise the second value.
- `@error` shows the message for one field.

### Logic in templates

A template should show data, not fetch it. A query in a loop inside a view is hard to see and slow. Load what you need in the controller. If a value needs a calculation, put it into the model or a component class.

### Blade, Livewire or a JavaScript front end

| Choice | How it works | Good for |
|---|---|---|
| Blade | the server sends HTML | content, forms, admin pages |
| Livewire | Blade components that update without a page load | interactive pages written in PHP |
| Inertia | Laravel routes with pages in React, Vue or Svelte | rich pages, one application |
| Separate front end | Laravel sends only JSON | mobile apps, several clients |

Start with the simplest that fits. Many business applications need only Blade and a little JavaScript.

### Exercise

Write a component `x-badge` that shows its content in a `span`. It accepts `color` with the default `gray` and adds the class `badge-gray` or `badge-red`. Show how a page uses it for the text "Late" in red.

### Solution

```html
{{-- resources/views/components/badge.blade.php --}}
@props(['color' => 'gray'])
<span {{ $attributes->merge(['class' => "badge badge-$color"]) }}>
    {{ $slot }}
</span>

{{-- in a page --}}
<x-badge color="red">Late</x-badge>
```

`merge` joins the classes of the component with those that a page may add.

### Key points

- `{{ }}` escapes, and `{!! !!}` does not.
- Components have props and a slot, and layouts are components.
- Every POST form needs `@csrf`, and `@method` names the other verbs.
- Load data in the controller, not in the template.

### Questions

Question: What is the difference between {{ }} and {!! !!} in Blade?
Answer: The first escapes HTML, so text from users cannot run as code in the page. The second prints the value as it is. Use it only for HTML that you trust, or you open the door to cross-site scripting.

Question: A form gives the error 419 Page Expired. What are the likely causes?
Answer: The form has no @csrf token, or the token no longer fits the session, for example because the session has expired or the session cookie is not kept. Add the directive, then check the session settings.

Question: Why does a form for an update need @method('PUT')?
Answer: HTML forms can send only GET and POST. The directive adds a hidden field with the name of the verb, and Laravel then matches the request with the PUT route.
