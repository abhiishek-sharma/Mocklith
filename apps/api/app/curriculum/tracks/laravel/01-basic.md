---
title: The basics
level: basic
---

## Routes, controllers and validation
A route in `routes/web.php` connects a URL and method to a controller. Laravel creates the controller and passes in what its methods ask for by type. With route model binding, a parameter such as `{post}` becomes the matching `Post` object, or a 404 answer if none exists. Check input with `$request->validate()`. If a rule fails, a browser is sent back to the form with the errors, and a request that expects JSON gets status 422. The method returns only the fields that have a rule, so use that result, not `$request->all()`. Web routes also check a CSRF token, so add `@csrf` to each form.

```php
<?php

use App\Http\Controllers\PostController;
use Illuminate\Support\Facades\Route;

Route::put('/posts/{post}', [PostController::class, 'update'])
    ->middleware('auth');

// in app/Http/Controllers/PostController.php
class PostController extends Controller
{
    public function update(Request $request, Post $post)
    {
        Gate::authorize('update', $post);
        $data = $request->validate([
            'title' => ['required', 'string', 'max:120'],
            'body' => ['required', 'string'],
        ]);
        $post->update($data);

        return redirect()->route('posts.show', $post);
    }
}
```

### Key points

- The result holds only fields that have a rule.

### Questions

Question: Why should you save the result of validate instead of everything in the request?
Answer: The result holds only fields that have a rule. The full request can contain extra fields that a user added, and saving those could change data you did not mean to open.

## Eloquent models and mass assignment
Eloquent maps a class to a table. `Post` uses the table `posts`, and each row becomes an object. Relations are methods: `hasMany`, `belongsTo` and others. Calling `create()` or `update()` with an array fills many fields at once, which is called mass assignment. To protect you, Eloquent fills only the fields named in `$fillable`. If a field is not saved and you see no error, check this list first. Casts turn column values into useful PHP types, such as dates and booleans. The table itself is changed with migrations, which you commit with the code.

```php
<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Post extends Model
{
    protected $fillable = ['title', 'body', 'published_at'];

    protected function casts(): array
    {
        return ['published_at' => 'datetime'];
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
```

### Key points

- The field is probably missing from the fillable list, so Eloquent drops it as protection against unwanted input.

### Questions

Question: You add a new column and pass it to create, but it stays empty in the database. What is the likely reason?
Answer: The field is probably missing from the fillable list, so Eloquent drops it as protection against unwanted input. Add it there if users may set it, or set it directly on the object.
