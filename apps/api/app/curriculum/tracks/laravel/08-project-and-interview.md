---
title: Project and interview preparation
level: advanced
---

## Project part 1: rules for booking a room
You will build the core of an application in which employees book meeting rooms. It sounds simple. Its main rule, no two bookings at the same time, is hard to get right, and that makes it a good exercise and a popular interview task.

### What it must do

- A user books a room from a start to an end, with a title.
- Two bookings of one room may not overlap. One may start when another ends.
- Bookings last 15 minutes to 8 hours and start in the future.
- Only the person who made a booking may cancel it.
- The person gets a confirmation by mail.

### The tables

```php
<?php
Schema::create('rooms', function (Blueprint $table) {
    $table->id();
    $table->string('name')->unique();
    $table->unsignedSmallInteger('seats');
    $table->timestamps();
});

Schema::create('bookings', function (Blueprint $table) {
    $table->id();
    $table->foreignId('room_id')->constrained()->cascadeOnDelete();
    $table->foreignId('user_id')->constrained();
    $table->string('title', 100);
    $table->dateTime('starts_at');
    $table->dateTime('ends_at');
    $table->timestamps();
    $table->index(['room_id', 'starts_at']);
});
```

### When do two bookings overlap?

Many people start to list cases: one inside the other, one begins earlier, and so on. There is one short rule: **A overlaps B if A starts before B ends and A ends after B starts.** Try it in plain PHP:

```php
<?php
function overlaps(array $a, array $b): bool
{
    return $a[0] < $b[1] && $a[1] > $b[0];
}

$existing = ["10:00", "11:00"];
$tests = [
    "ends at the start" => ["09:00", "10:00"],
    "covers it" => ["09:30", "11:30"],
    "inside it" => ["10:15", "10:45"],
    "starts at the end" => ["11:00", "12:00"],
];
foreach ($tests as $name => $booking) {
    echo $name, ": ", overlaps($booking, $existing) ? "clash" : "free", "\n";
}
```

Output:
```text
ends at the start: free
covers it: clash
inside it: clash
starts at the end: free
```

Because the comparison uses `<` and `>` and not `<=`, bookings that touch are allowed. As a query scope:

```php
<?php
class Booking extends Model
{
    protected $fillable = ['room_id', 'title', 'starts_at', 'ends_at'];

    protected function casts(): array
    {
        return [
            'starts_at' => 'immutable_datetime',
            'ends_at' => 'immutable_datetime',
        ];
    }

    public function scopeOverlapping(Builder $query, $start, $end): void
    {
        $query->where('starts_at', '<', $end)->where('ends_at', '>', $start);
    }

    public function room(): BelongsTo
    {
        return $this->belongsTo(Room::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
```

### The action, and the race in it

The obvious code asks whether an overlapping booking exists and creates a new one if not. Two requests at the same moment both see "free", and both create a booking. A unique index does not help here, because the times are not equal, they only overlap.

So let the requests for one room wait for each other. Lock the row of the room. `Room` and `User` each have a relation `bookings` with `hasMany(Booking::class)`:

```php
<?php
namespace App\Actions;

class BookRoom
{
    public function __invoke(User $user, Room $room, array $data): Booking
    {
        $booking = DB::transaction(function () use ($user, $room, $data) {
            Room::whereKey($room->id)->lockForUpdate()->firstOrFail();

            $taken = $room->bookings()
                ->overlapping($data['starts_at'], $data['ends_at'])
                ->exists();
            if ($taken) {
                throw new RoomIsTaken($room);
            }

            return $user->bookings()->create([
                'room_id' => $room->id,
                'title' => $data['title'],
                'starts_at' => $data['starts_at'],
                'ends_at' => $data['ends_at'],
            ]);
        });

        $user->notify(new BookingConfirmed($booking));

        return $booking;
    }
}
```

The second request waits at the lock until the first has committed. Then its check sees the new booking and refuses. Requests for other rooms do not wait, since they lock another row. The notification goes out after the transaction, so a rollback cannot leave a wrong mail behind.

PostgreSQL can enforce this rule itself with an **exclusion constraint** on a time range. If you use it, name it in an interview: a rule in the database holds for every program that writes to the table.

### Exercise

Why is it not enough to put the check and the insert into a transaction **without** the lock?

### Solution

At the usual isolation levels, a transaction does not see rows that another transaction has not committed yet. Both transactions check, both find nothing, and both insert. The transaction makes your own steps one unit, but it does not make others wait. The lock does.

### Key points

- Two ranges overlap if each starts before the other ends.
- A check followed by an insert is a race, also inside a transaction.
- Lock the parent row, so requests for the same room run one after another.
- Send messages after the commit.

### Questions

Question: How do you find bookings that overlap a given time range?
Answer: Select rows whose start is before the new end and whose end is after the new start. This single condition covers all cases. With strict comparisons, bookings that only touch are not counted.

Question: Why lock the row of the room and not the bookings?
Answer: The booking that causes the clash may not exist yet, so there is no row to lock. The room always exists, and every booking request for it goes through the same row, so the requests wait for each other.

Question: Where would you put this logic, in the controller, the model or somewhere else?
Answer: In an action or service class. It is a business step that uses several models, a transaction and a notification. As its own class it can be called from a web controller, an API and a command, and it can be tested directly.

## Project part 2: requests, access and tests
The rule is safe. Now add the parts around it: input checks, the controller, access, error handling, the mail and the tests that prove it all.

### The request

```php
<?php
class StoreBookingRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:100'],
            'starts_at' => ['required', 'date', 'after:now'],
            'ends_at' => ['required', 'date', 'after:starts_at'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            $start = $this->date('starts_at');
            $minutes = $start->diffInMinutes($this->date('ends_at'));
            if ($minutes < 15 || $minutes > 480) {
                $validator->errors()->add('ends_at', 'Book 15 minutes to 8 hours.');
            }
        }];
    }
}
```

`after` runs when the simple rules are done. It checks something that needs two fields together.

The browser sends local times. Convert them to UTC before you store them, with the time zone of the building and not of the server. Otherwise a booking moves by an hour when summer time begins.

### Controller, policy and routes

```php
<?php
class BookingController extends Controller
{
    public function store(StoreBookingRequest $request, Room $room, BookRoom $book)
    {
        try {
            $booking = $book($request->user(), $room, $request->validated());
        } catch (RoomIsTaken) {
            throw ValidationException::withMessages([
                'starts_at' => 'The room is already booked at this time.',
            ]);
        }

        return redirect()->route('rooms.show', $room)
            ->with('status', "Booked: $booking->title");
    }

    public function destroy(Booking $booking)
    {
        Gate::authorize('delete', $booking);
        $booking->delete();

        return back()->with('status', 'Cancelled');
    }
}

class BookingPolicy
{
    public function delete(User $user, Booking $booking): bool
    {
        return $user->id === $booking->user_id && $booking->starts_at->isFuture();
    }
}

Route::middleware('auth')->group(function () {
    Route::post('/rooms/{room}/bookings', [BookingController::class, 'store'])
        ->name('bookings.store');
    Route::delete('/bookings/{booking}', [BookingController::class, 'destroy'])
        ->name('bookings.destroy');
});
```

The action throws a business exception. The controller turns it into an error next to the field, which suits a web form. An API controller would answer 409 for the same exception. The action does not care.

### The page

The room page lists the bookings of a day. Load the names in one step, or you have N+1 again: `$room->bookings()->with('user:id,name')->whereBetween('starts_at', [$day->startOfDay(), $day->endOfDay()])->orderBy('starts_at')->get()`.

### Tests

```php
<?php
class BookRoomTest extends TestCase
{
    use RefreshDatabase;

    private function book(Room $room, string $from, string $to): TestResponse
    {
        return $this->actingAs(User::factory()->create())
            ->post(route('bookings.store', $room), [
                'title' => 'Plan',
                'starts_at' => "2026-06-01 $from",
                'ends_at' => "2026-06-01 $to",
            ]);
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2026-05-01 08:00');
        Notification::fake();
    }

    public function test_an_overlapping_booking_is_refused(): void
    {
        $room = Room::factory()->create();
        $this->book($room, '10:00', '11:00')->assertSessionHasNoErrors();
        $this->book($room, '10:30', '11:30')->assertSessionHasErrors('starts_at');

        $this->assertDatabaseCount('bookings', 1);
        Notification::assertSentTimes(BookingConfirmed::class, 1);
    }

    public function test_bookings_may_touch(): void
    {
        $room = Room::factory()->create();
        $this->book($room, '10:00', '11:00');
        $this->book($room, '11:00', '12:00')->assertSessionHasNoErrors();
    }
}
```

The clock is fixed, so the test still passes next year. A test like this cannot prove that the lock works, because it runs one request after another. To test the race, start two processes against a real database, or review the lock with care and say so in the pull request.

### Next steps

- a page for the current user's bookings, with a cursor for old ones
- a reminder 15 minutes before the start, from the scheduler, with a column `reminded_at`
- repeated bookings, for example each Monday: create single rows and connect them with a `series_id`
- an API with tokens for the displays at the doors

### Exercise

Add a limit: a user may have at most five future bookings. Where does the check go, and is there a race again?

### Solution

It belongs into the action, inside the transaction, because it is a business rule for every way of booking. And yes, there is a race: one user can send two requests at once for two rooms. The lock on the room does not cover that. Lock the user's row first, `User::whereKey($user->id)->lockForUpdate()->first()`, then the room, always in this order. Then count the future bookings and throw an exception if there are five.

### Key points

- Simple rules go into the request, and rules of the business go into the action.
- Each kind of controller turns the same exception into its own answer.
- Fix the clock in tests that use dates.
- When you add a second lock, always take the locks in the same order.

### Questions

Question: Why does the overlap check not belong into the form request?
Answer: The form request runs before the transaction and before the lock, so the answer could be out of date when the row is inserted. Other callers, such as a command or an API, would also skip it. The request may check it early for a friendly message, but the action must decide.

Question: How do you store the time of a booking made in a local time zone?
Answer: Convert the local time to UTC with the time zone of the building and store that. For events far in the future, also store the local time and the zone, since the rules for summer time may change.

Question: Your test for overlapping bookings passes. Does it prove that there is no race?
Answer: No. The requests in the test run one after another, so the second always sees the first. A race needs two transactions at the same time, for example two processes against a real database.

## Laravel interview questions with traps
An interview about Laravel usually mixes short questions about the framework with small pieces of code that contain a mistake. The interviewer wants to see whether you have worked with it or only read about it. Here are the traps that come up most, grouped by topic.

### Find the mistake

```php
<?php
public function index()
{
    $orders = Order::all()
        ->where('user_id', auth()->id())
        ->sortByDesc('created_at')
        ->take(10);

    return view('orders.index', compact('orders'));
}
```

`all()` loads every order of every customer into memory. After that, `where`, `sortByDesc` and `take` are collection methods. It works in development and dies in production. Correct: `auth()->user()->orders()->latest()->limit(10)->get()`.

```php
<?php
foreach ($users as $user) {
    if ($user->posts()->count() > 0) {
        echo $user->posts->first()->title;
    }
}
```

Three queries hide here: `posts()->count()` is a query per user, and `posts` then loads all posts of the user to show one. Better: `User::has('posts')->with('latestPost')`, where `latestPost` is a relation defined with `hasOne(Post::class)->latestOfMany()`.

```php
<?php
DB::transaction(function () use ($order) {
    $order->update(['status' => 'paid']);
    ShipOrder::dispatch($order);
});
```

The worker may start before the commit and still see the old status. Use `afterCommit()`.

```php
<?php
$user = User::create($request->all());
```

Two problems: nothing was validated, and extra fields may get in. `$fillable` stops some of them, but do not depend on it alone.

### Short questions

| Question | Good short answer |
|---|---|
| `find` or `findOrFail`? | null, or an exception that becomes a 404 |
| `firstOrCreate` or `updateOrCreate`? | find or insert, or find and change or insert |
| `save` or `update`? | writes the changed attributes, or fills an array and saves |
| `$fillable` or `$guarded`? | list of allowed fields, or list of forbidden fields |
| `hasOne` or `belongsTo`? | key in the other table, or key in the own table |
| `env` or `config`? | only in config files, or everywhere |
| `redirect()->back()` after an error? | with errors and old input |
| `dispatch` or `dispatchSync`? | into the queue, or at once in this process |
| `Route::resource` or `apiResource`? | seven routes, or five without the forms |
| `each` or `map`? | does something, or returns changed items |

### Traps in behavior

- `firstOrCreate` is not safe alone. Two requests can both find nothing. With a unique index, the second insert fails, and recent versions catch that and read the row.
- `$request->validated()` contains a missing optional field **not at all**, not as null.
- `$model->update()` runs events, and `Model::where()->update()` does not.
- An observer does not run in a test with `Event::fake()`.
- A relation called as a property on a missing parent fails: `$post->author->name` when the author was deleted. Use `?->`, or `withDefault()` on the relation.
- `Cache::remember` with a closure that returns null stores nothing useful, so the closure runs every time.
- `sync([])` removes all entries.

### Questions about judgment

**When would you not use Eloquent?** For reports over many rows, large imports and complex joins, the query builder or plain SQL is faster and clearer, because no objects are built. Both can live in the same application.

**Do you need repositories?** Eloquent already hides much of the database. A repository for each model often only repeats its methods. It pays off when the data comes from several sources, or when you want to test complex logic without a database. Give both sides, and then say what you would do in this project.

**Fat model, thin controller?** Thin controllers are widely agreed on. But a model with 2,000 lines is no better. Move business steps into action classes, and keep relations, casts and scopes in the model.

### Exercise

What is wrong here, and what happens at night? `Schedule::call(fn () => User::all()->each(fn ($u) => Mail::to($u)->send(new Digest($u))))->daily();`

### Solution

All users are loaded into memory. The mails are sent one after another in one process, so one failure stops the rest, and nobody knows who has received a mail. With several servers, everyone gets several. Better: a command with `onOneServer()` that uses `lazyById` and queues one job per user. Each job checks `digest_sent_on` and sets it, so it can be repeated.

### Key points

- Watch where `get()` or `all()` stands: after it, everything happens in PHP.
- `posts()` in a loop is always a query.
- Bulk updates skip events, and a job may start before the commit.
- For questions of taste, give both sides and then decide.

### Questions

Question: When would you use the query builder instead of Eloquent?
Answer: For reports, bulk changes and joins over many rows, where building a model for each row costs time and memory and no model behavior is needed. For normal reading and writing of single records, Eloquent is clearer.

Question: Is firstOrCreate safe when two requests arrive at the same time?
Answer: Only together with a unique index. Without it, both requests can find nothing and both insert. With the index, one insert fails, and the code or the framework can then read the existing row.

Question: Would you add a repository layer to every Laravel project?
Answer: No. For simple applications it mostly repeats Eloquent's methods and adds files. It is worth it when the data comes from different sources or when complex logic must be tested without a database. Action classes for business steps usually bring more.

## Laravel interview scenarios
In the last part of an interview you often get a situation instead of a question. Speak in a clear order: what you ask first, what you suspect, how you check, what you change, and how you prevent it next time.

### Design a feature: import a customer list

"Customers upload a CSV file with up to 200,000 contacts. Design it."

Ask: how often, how large, what happens with duplicates and bad rows, and does the user wait for the result?

1. The upload is checked for type and size and stored on a private disk. A row in the table `imports` holds the user, the path and the status. The page answers at once.
2. A job reads the file line by line. It puts chunks of 500 rows into a batch of jobs.
3. Each job validates its rows, writes the good ones with `upsert` on `company_id` and `email`, and stores the bad ones with their line number and reason.
4. The batch updates the progress, and the page reads it every few seconds.
5. At the end, the user gets a notification with the numbers and a file of the bad rows.

Name the reasons: `upsert` makes a repeated job harmless, chunks keep memory small, and a separate queue keeps large imports from blocking other jobs.

### Debug: the queue is growing

Mails arrive an hour late. First look: do workers run, how long is each queue, which job takes the time, and since when? Common causes are:

- Workers stopped after a deployment, because the process manager does not start them again.
- One kind of slow job fills the shared queue. Give it its own queue and workers.
- A service is slow, and jobs wait for the timeout. Shorten the timeout, and add backoff.
- Failing jobs try again and again. Look at the failed jobs and the exceptions.

More workers are the right answer only if the jobs are healthy and there are simply many. Then check that the database and the outside service can take the load. Afterwards add an alarm on the age of the oldest job.

### Design: one application for many companies

Each company may see only its data. There are two main ways. With a column `company_id` in every table, there is one database that is easy to run, but a forgotten condition shows foreign data. With a database for each company, the separation is strong, but migrations and connections multiply.

For most products, start with the column. Protect it in several layers: a global scope, a middleware that sets the current company in a `scoped` object, policies, unique indexes that include `company_id`, and tests that try to reach the data of another company. In jobs there is no logged-in user, so pass the company along.

### Upgrade an old application

"The application runs on a Laravel version that no longer gets fixes." Do not jump. First raise the test coverage of the important paths. Then go up one major version at a time, following the upgrade notes, and deploy after each step. Check your packages early, because an abandoned package is usually what blocks an upgrade. Keep the old folder structure if it works, since new versions still support it.

### Explain a decision: Livewire or a separate front end?

Weigh the team, the product and the time. A small team that knows PHP and builds forms and tables is faster with Blade and Livewire: one language and one deployment. A product with rich interaction, offline use or a mobile app gains from an API and a JavaScript front end, and pays with two code bases and more work for login and errors. Inertia stands between the two.

### Exercise

Answer in one minute: "After a marketing mail, 5,000 people opened the site in ten minutes, and it went down. The CPU of the web servers was at 20 percent."

### Solution

Low CPU means that the PHP workers were waiting, most likely for the database. I would look at the database load and the slow queries of that time, and at the landing page: its number of queries, and whether it is cached. At once: cache the page, which is the same for every guest, for a minute. Then remove N+1 queries and add missing indexes. Before the next mail, run a load test with the expected number of visitors, and send the mail in waves. Adding web servers alone would have sent even more queries to the database.

### Key points

- Ask about size, frequency and failure before you design.
- Large work goes into chunks, jobs and a status that the user can see.
- For a growing queue, find the cause before you add workers.
- Data of several companies needs protection in more than one layer.

### Questions

Question: How do you let users upload a file with 200,000 rows without a timeout?
Answer: Store the file, create an import record and answer at once. Jobs then read the file in chunks, write rows with upsert and save bad rows with the reason. The page shows the progress, and a notification tells the user when it is done.

Question: How do you separate the data of several companies in one database?
Answer: Put company_id on every table and into unique indexes, add it to queries with a global scope, check it in policies, and pass the company into jobs. Write tests in which a user of one company tries to reach the data of another.

Question: How do you upgrade an application that is several major versions behind?
Answer: Secure the important paths with tests, check whether the packages support newer versions, and then go up one major version at a time with the upgrade notes. Deploy each step separately, so a problem has only one possible cause.
