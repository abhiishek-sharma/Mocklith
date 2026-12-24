---
title: Forms and Eloquent
level: basic
---

## Migrations, factories and seeders
Your application needs tables. If every developer creates them by hand, no two databases are the same. A **migration** is a PHP file that describes one change to the database. It is committed with the code, so every computer and every server can make the same change in the same order.

```bash
php artisan make:migration create_posts_table
php artisan migrate
```

```php
<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('posts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('title', 120);
            $table->string('slug')->unique();
            $table->text('body');
            $table->timestamp('published_at')->nullable()->index();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('posts');
    }
};
```

- `id()` is a growing whole number and the primary key.
- `foreignId('user_id')->constrained()` adds the column and a **foreign key** to `users`, so a post cannot point at a user that does not exist. `cascadeOnDelete` deletes the posts together with the user. `restrictOnDelete` would forbid the deletion.
- Columns do not accept null unless you write `nullable()`.
- `timestamps()` adds `created_at` and `updated_at`, which Laravel fills.

Laravel stores in the table `migrations` which files have run, so `migrate` runs only the new ones.

| Command | Does |
|---|---|
| `migrate` | run new migrations |
| `migrate:status` | show which have run |
| `migrate:rollback` | undo the last group with `down` |
| `migrate:fresh --seed` | delete all tables, build and fill them again |

> `migrate:fresh` deletes everything. It is for development only.

### Changing a table later

Never edit a migration that has already run somewhere else. Other databases would not notice. Write a new one:

```php
<?php
Schema::table('posts', function (Blueprint $table) {
    $table->unsignedInteger('views')->default(0);
    $table->index(['user_id', 'published_at']);
});
```

Think about large tables. Adding an index or changing a type can lock a table for some time, depending on the database. And while a new version is being deployed, the old code still runs. So add columns first and remove old ones only in a later release.

### Factories

Tests and development need data. A **factory** describes how to make a believable model:

```php
<?php
class PostFactory extends Factory
{
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'title' => fake()->sentence(4),
            'slug' => fake()->unique()->slug(),
            'body' => fake()->paragraphs(3, true),
            'published_at' => now(),
        ];
    }

    public function draft(): static
    {
        return $this->state(['published_at' => null]);
    }
}

$post = Post::factory()->create();
$drafts = Post::factory()->count(3)->draft()->create();
$author = User::factory()->has(Post::factory()->count(5))->create();
```

`draft` is a **state**, a named variation. `create` saves to the database, and `make` only builds the object. `User::factory()` in the definition creates a user for the post, unless you pass one.

### Seeders

A **seeder** fills the database: sample data for development, or fixed rows that the application needs, such as countries.

```php
<?php
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        Country::query()->upsert([
            ['code' => 'NO', 'name' => 'Norway'],
            ['code' => 'IT', 'name' => 'Italy'],
        ], uniqueBy: ['code'], update: ['name']);

        User::factory()->has(Post::factory()->count(5))->count(10)->create();
    }
}
```

`upsert` inserts new rows and updates existing ones, so this part can run many times. That is what you want for data that production needs too.

### Exercise

Write the `up` method for a table `comments`: it belongs to a post and a user, has a text `body`, and may answer another comment through `parent_id`. When a post is deleted, its comments go too.

### Solution

```php
<?php
Schema::create('comments', function (Blueprint $table) {
    $table->id();
    $table->foreignId('post_id')->constrained()->cascadeOnDelete();
    $table->foreignId('user_id')->constrained();
    $table->foreignId('parent_id')->nullable()
        ->constrained('comments')->cascadeOnDelete();
    $table->text('body');
    $table->timestamps();
});
```

`parent_id` points at the same table, so `constrained` needs its name. It is nullable, because most comments answer nothing.

### Key points

- Migrations are committed and run in order. Never edit one that has run elsewhere.
- Put rules into the database: foreign keys, unique indexes and columns without null.
- Factories make test data, with states for variations.
- A seeder for fixed data must be safe to run again.

### Questions

Question: Why should you not change a migration that is already on the main branch?
Answer: Laravel remembers which migrations have run, so databases that already ran it will not run it again. Their tables would differ from new ones. Write a new migration for the change.

Question: What is the difference between a factory and a seeder?
Answer: A factory describes how to build one model with believable values, and tests use it directly. A seeder is a script that fills the database, often by calling factories, or with fixed rows that the application needs.

Question: Why add a foreign key if the code already checks the relation?
Answer: Code has bugs, and other programs may write to the tables. The database checks every write, also when two requests arrive at the same moment. The foreign key makes rows without a parent impossible.

## Eloquent models and queries
**Eloquent** is Laravel's layer over the database. One class stands for one table, and one object stands for one row. This pattern is called Active Record. You read and write objects, and Eloquent writes the SQL.

```php
<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Post extends Model
{
    use HasFactory;

    protected $fillable = ['title', 'slug', 'body', 'published_at'];

    protected function casts(): array
    {
        return [
            'published_at' => 'datetime',
            'status' => PostStatus::class,
            'options' => 'array',
        ];
    }
}
```

By convention, the class `Post` uses the table `posts` and the primary key `id`. **Casts** change the type between the database and PHP: `published_at` becomes a date object, `status` an enum and `options` an array that is stored as JSON.

### Read

```php
<?php
$post = Post::find(7);                       // a model or null
$post = Post::findOrFail(7);                 // a model or a 404 answer
$post = Post::firstWhere('slug', 'hello');

$posts = Post::query()
    ->whereNotNull('published_at')
    ->where('title', 'like', '%php%')
    ->orderByDesc('published_at')
    ->limit(10)
    ->get();

$count = Post::where('user_id', 3)->count();
$titles = Post::pluck('title', 'id');
$exists = Post::where('slug', 'hello')->exists();
```

Each method adds to a query. Nothing is sent until a method that needs the result, such as `get`, `first`, `count` or `paginate`. Let the database do the work: `Post::all()->where(...)->count()` loads the whole table into memory, and `Post::where(...)->count()` returns one number. This difference decides whether a page works with a million rows.

When you mix `or` with other conditions, use a group, or the `or` applies to everything:

```php
<?php
Post::where('user_id', $user->id)
    ->where(function ($query) use ($term) {
        $query->where('title', 'like', "%$term%")
            ->orWhere('body', 'like', "%$term%");
    })->get();
```

Without the inner function, posts of other users would appear as soon as the body fits.

### Write

```php
<?php
$post = new Post();
$post->title = 'First';
$post->user_id = $user->id;
$post->save();

$post = $user->posts()->create(['title' => 'Second', 'body' => '...']);
$post->update(['title' => 'Changed']);
$post->delete();

Post::where('views', 0)->update(['archived' => true]);
$tag = Tag::firstOrCreate(['name' => 'php']);
```

`save` writes only the columns that changed. The query form of `update` sends one SQL statement for many rows. It loads no models, so model events do not run.

### Mass assignment

`create` and `update` take an array. If you pass everything that came with a request, a visitor could add a field such as `is_admin=1`. This is the **mass assignment** problem. Eloquent fills only the columns in `$fillable` and silently drops the rest. So when a field stays empty and nobody complains, look at this list first. Some teams set `$guarded = []` to allow everything and rely on validation. Then it is even more important to pass only validated data.

Set fields such as `user_id` or a role on purpose, as in the first example above, or through a relation.

### Soft deletes

With the trait `SoftDeletes` and a column `deleted_at`, `delete()` only sets the time, and normal queries skip the row. `withTrashed()` includes it, and `restore()` brings it back. Think of unique indexes: the hidden row still occupies its value.

### See the SQL

`Post::where('id', 1)->toRawSql()` shows the query. `DB::listen` or a debug toolbar shows all queries of a page. Look at them from time to time. An ORM is comfortable, but the database runs SQL, and you are responsible for it.

### Exercise

Write a query for the five most viewed published posts of the last 30 days. Return only `id`, `title` and `views`. A post is published if `published_at` is in the past.

### Solution

```php
<?php
$posts = Post::query()
    ->select(['id', 'title', 'views'])
    ->whereBetween('published_at', [now()->subDays(30), now()])
    ->orderByDesc('views')
    ->limit(5)
    ->get();
```

`whereBetween` excludes null and future dates on its own. An index on `published_at` helps.

### Key points

- A query is sent only when you ask for its result.
- Filter and count in the database, not in PHP.
- `$fillable` limits which fields `create` and `update` accept, and others are dropped silently.
- Group conditions with `or` in a function.

### Questions

Question: You add a new column and pass it to create, but it stays empty in the database. What is the likely reason?
Answer: The field is probably missing from the fillable list, so Eloquent drops it as protection against unwanted input. Add it there if users may set it, or set it directly on the object.

Question: What is the difference between Post::all()->count() and Post::count()?
Answer: The first loads every row into memory as objects and then counts them. The second asks the database for the number. With a large table the first is slow and may run out of memory.

Question: What is mass assignment, and why is it dangerous?
Answer: It means filling many fields from one array. If the array comes from the request, a visitor can add fields that your form does not have, such as an admin flag. Fillable lists and validated data prevent that.

## Relationships between models
Tables are connected: a user has posts, a post has comments, a post has many tags and a tag has many posts. Eloquent describes each connection with a method. Afterwards you can walk from object to object.

### The kinds of relations

| Relation | Example | Where is the key? |
|---|---|---|
| `hasMany` | a user has many posts | `posts.user_id` |
| `belongsTo` | a post belongs to a user | `posts.user_id` |
| `hasOne` | a user has one profile | `profiles.user_id` |
| `belongsToMany` | posts and tags | table `post_tag` between them |
| `hasManyThrough` | a country has posts through users | two steps |
| `morphMany`, `morphTo` | comments on posts and on videos | `commentable_type`, `commentable_id` |

The simple rule: the model whose table has the foreign key gets `belongsTo`.

```php
<?php
class Post extends Model
{
    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function comments(): HasMany
    {
        return $this->hasMany(Comment::class);
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class)
            ->withPivot('position')
            ->withTimestamps();
    }
}
```

Eloquent guesses the column from the name of the method: `author` would look for `author_id`. The real column is `user_id`, so the code names it.

### Property or method

This difference comes up in nearly every interview.

```php
<?php
$post->comments;                              // a collection, loaded once
$post->comments()->where('spam', false)->get(); // a new query

$post->comments()->create(['body' => 'Nice']);  // sets post_id for you
$post->author()->associate($user)->save();
```

The **property** `$post->comments` loads the related models on first use and remembers them. The **method** `$post->comments()` returns a query, so you can add conditions. Use the property to read what is there, and the method to filter in the database or to create.

### Many to many

The table between two others is the **pivot** table. By convention it is named after both models in alphabetical order, `post_tag`, with the columns `post_id` and `tag_id`.

```php
<?php
$post->tags()->attach($tag->id, ['position' => 1]);
$post->tags()->detach($tag->id);
$post->tags()->sync([1, 4, 9]);
$post->tags()->syncWithoutDetaching([4]);
echo $post->tags->first()->pivot->position;
```

`detach` without arguments removes all entries. `sync` makes the list exactly as given: it adds what is missing and removes the others. It is the right call for a form with check boxes. `attach` adds without looking, so a second call creates a duplicate, unless a unique index on both columns stops it. Add that index.

### Ask about relations

```php
<?php
Post::has('comments')->get();
Post::doesntHave('comments')->get();
Post::whereHas('comments', fn ($q) => $q->where('spam', false))->get();
Post::whereRelation('author', 'city', 'Oslo')->get();
Post::withCount('comments')->get();  // adds comments_count
Post::withSum('orders', 'total')->get();
```

These filter or count in the database. `whereHas` becomes a subquery. On large tables make sure that the foreign key has an index.

### Relations to several kinds

A comment may belong to a post or to a video. A **polymorphic** relation stores the type and the id. By default the type is the full class name, so renaming a class breaks old rows. Give short names in a provider: `Relation::enforceMorphMap(['post' => Post::class])`. Note that the database cannot check such a relation with a foreign key. If that matters, use two tables.

### Exercise

Students take courses, and each enrollment has a grade. Write the relation in `Student`, then the code that sets the grade of student `$s` for course `$c` to 5 without touching the student's other courses.

### Solution

```php
<?php
class Student extends Model
{
    public function courses(): BelongsToMany
    {
        return $this->belongsToMany(Course::class, 'enrollments')
            ->withPivot('grade');
    }
}

$s->courses()->syncWithoutDetaching([$c->id => ['grade' => 5]]);
```

The pivot table has its own name, so it is given. `syncWithoutDetaching` adds the row or updates the pivot values, and it removes nothing. If enrollments get their own rules, make `Enrollment` a full model with two `belongsTo` relations.

### Key points

- `belongsTo` goes on the model whose table has the foreign key.
- `$post->comments` is loaded data, and `$post->comments()` is a query.
- `sync` replaces the whole list, and `attach` only adds.
- `withCount` and `whereHas` let the database do the counting and filtering.

### Questions

Question: What is the difference between $post->comments and $post->comments() for performance?
Answer: The property uses the records already loaded, or loads them once. The method returns a new query, so using it in a loop hits the database each time, even if you loaded the relation before.

Question: What does sync do on a many to many relation?
Answer: It makes the pivot table hold exactly the given ids. Missing ones are added and all others are removed. Use syncWithoutDetaching if existing entries should stay.

Question: What is a disadvantage of polymorphic relations?
Answer: The id column can point at different tables, so the database cannot protect it with a foreign key. The stored type also depends on class names, unless you define a morph map.

## Validation and form requests
Everything that a visitor sends can be missing, wrong or hostile. Laravel checks input with **rules**: short descriptions of what each field must look like.

```php
<?php
public function store(Request $request)
{
    $data = $request->validate([
        'title' => ['required', 'string', 'max:120'],
        'slug' => ['required', 'alpha_dash', 'unique:posts,slug'],
        'body' => ['required', 'string'],
        'tags' => ['array', 'max:5'],
        'tags.*' => ['integer', 'exists:tags,id'],
        'cover' => ['nullable', 'image', 'max:2048'],
    ]);

    $post = $request->user()->posts()->create($data);
    $post->tags()->sync($data['tags'] ?? []);

    return redirect()->route('posts.show', $post)->with('status', 'Saved');
}
```

If a rule fails, the rest of the method does not run. A browser is sent back to the form with the errors and the old input. A client that asks for JSON gets status 422 with a list of messages. If all is well, `validate` returns **only the fields that have a rule**. Use this result, never `$request->all()`, which contains everything that the visitor added.

### Rules you will use

| Rule | Meaning |
|---|---|
| `required`, `nullable`, `sometimes` | must be there, may be null, check only if sent |
| `string`, `integer`, `numeric`, `boolean`, `array`, `date` | type |
| `min:3`, `max:120`, `between:1,5` | length, value or number of items, depending on the type |
| `email`, `url`, `uuid` | format |
| `in:a,b` or `Rule::enum(Status::class)` | one of a list |
| `unique:table,column`, `exists:table,column` | asks the database |
| `confirmed` | a second field `x_confirmation` has the same value |
| `required_if:type,company` | depends on another field |
| `image`, `mimes:pdf`, `max:2048` | files, with the size in kilobytes |

`min` and `max` depend on the type. Without `integer` or `numeric`, the value `"5"` for `min:3` is a text with one letter and fails. So always name the type.

`tags.*` checks every item of an array. In an update, the unique rule must ignore the row itself: `Rule::unique('posts')->ignore($post)`.

### Form request classes

When the rules grow, move them into a class: `php artisan make:request UpdatePostRequest`.

```php
<?php
class UpdatePostRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('post'));
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['slug' => Str::slug((string) $this->input('slug'))]);
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:120'],
            'slug' => [
                'required',
                Rule::unique('posts')->ignore($this->route('post')),
            ],
            'body' => ['required', 'string'],
        ];
    }
}

// in the controller
public function update(UpdatePostRequest $request, Post $post)
{
    $post->update($request->validated());

    return redirect()->route('posts.show', $post);
}
```

Laravel creates the request object, checks `authorize` and then the rules, all before your method starts. The controller sees only good data. `authorize` returning false gives status 403.

### Your own rules

A rule can be a closure or a class with a method `validate`. `bail` stops at the first failed rule, so the closure never sees a value that is not a date:

```php
<?php
$workingDay = function (string $attribute, mixed $value, Closure $fail) {
    if (Carbon::parse($value)->isWeekend()) {
        $fail('Please choose a working day.');
    }
};
$rules = ['start' => ['bail', 'required', 'date', $workingDay]];
```

### Validation is not enough for unique values

`unique` runs a query first, and the insert comes later. Two requests at the same moment can both pass the check. So the database needs a unique index as well. The rule gives a friendly message, and the index gives safety. If the index refuses the insert, catch `UniqueConstraintViolationException` and show the same message.

### Exercise

Write the rules for a sign-up: a name up to 80 characters, an email that is not yet used, a password of at least 12 characters that is typed twice, and a `plan` that is `free` or `team`. The field `company` is needed only for `team`.

### Solution

```php
<?php
$rules = [
    'name' => ['required', 'string', 'max:80'],
    'email' => ['required', 'string', 'email', 'max:255', 'unique:users'],
    'password' => ['required', 'confirmed', Password::min(12)],
    'plan' => ['required', Rule::in(['free', 'team'])],
    'company' => ['required_if:plan,team', 'nullable', 'string', 'max:120'],
];
```

`confirmed` expects the field `password_confirmation`. `nullable` lets the free plan send an empty company.

### Key points

- Use the result of `validate` or `validated()`, never `$request->all()`.
- Name the type, because `min` and `max` mean something else for text and numbers.
- Form requests keep rules and permission out of the controller.
- The `unique` rule needs a unique index behind it.

### Questions

Question: Why should you save the result of validate instead of everything in the request?
Answer: The result holds only fields that have a rule. The full request can contain extra fields that a user added, and saving those could change data you did not mean to open.

Question: What happens when validation fails?
Answer: Laravel stops before the rest of the method. For a normal form it redirects back with the errors and the old input in the session. For a request that expects JSON it answers with status 422 and the errors per field.

Question: The email has a unique rule, but the table contains the same email twice. How can that be?
Answer: The rule reads first, and the insert comes later, so two requests at the same time can both pass. Only a unique index in the database prevents this. Keep the rule for the friendly message.
