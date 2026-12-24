---
title: Going further
level: intermediate
---

## Eager loading related data
Eloquent loads a relation when you first use it. In a loop over 40 posts, `$post->author->name` runs one query per post. Use `with('author')` to load all authors in one extra query. For a number, `withCount('comments')` lets the database count, so no comment is loaded. Note the difference between `$post->comments`, which uses the loaded records, and `$post->comments()`, which starts a new query each time.

You can turn lazy loading into an error outside production, so the problem is found while you develop. For large tables, do not load everything with `all()`. Use pages for users and `chunkById` or `lazyById` for scripts.

```php
<?php

// AppServiceProvider::boot
Model::preventLazyLoading(! app()->isProduction());

// in a controller
$posts = Post::query()
    ->with('author:id,name')
    ->withCount('comments')
    ->whereNotNull('published_at')
    ->latest('published_at')
    ->paginate(20);

return view('posts.index', ['posts' => $posts]);
```

### Key points

- The property uses the records already loaded, or loads them once.

### Questions

Question: What is the difference between $post->comments and $post->comments() for performance?
Answer: The property uses the records already loaded, or loads them once. The method returns a new query, so using it in a loop hits the database each time, even if you loaded the relation before.

## Queues move slow work out of the request
Sending mail or calling a slow API makes the user wait. Put that work in a job class that implements `ShouldQueue`, and dispatch it. A separate process, started with `queue:work`, takes jobs and runs them. Models passed to a job are stored as an id and loaded again when the job runs, so the job sees the current data.

Three points matter in practice. A worker keeps the code in memory, so restart it with `queue:restart` after each deploy. A job can run more than once, so it must be safe to repeat. And a job started inside a database transaction may run before the commit, so use `afterCommit()`.

```php
<?php

class SendReceipt implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;
    public array $backoff = [10, 60];

    public function __construct(public Order $order) {}

    public function handle(): void
    {
        if ($this->order->receipt_sent_at) {
            return;
        }
        Mail::to($this->order->email)->send(new ReceiptMail($this->order));
        $this->order->update(['receipt_sent_at' => now()]);
    }
}

SendReceipt::dispatch($order)->afterCommit();
```

### Key points

- Queue workers are long-running processes that loaded the old code at start.

### Questions

Question: You deployed a fix for a job, but the old behavior continues. Why?
Answer: Queue workers are long-running processes that loaded the old code at start. Run queue:restart, so they finish their current job and exit. A process manager then starts them again with the new code.
