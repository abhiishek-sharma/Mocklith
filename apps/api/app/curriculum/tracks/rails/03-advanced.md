---
title: In depth
level: advanced
---

## Transactions, callbacks and jobs
A transaction makes several writes succeed or fail together. It rolls back when an exception leaves the block, so use `save!` inside, since plain `save` only returns false. Work outside the database is not rolled back. If you send a mail or start a job inside the block, a rollback cannot take it back, and the job may start before the data is visible to it. Start such work after the commit, for example with `after_create_commit`. Whether Rails delays jobs until the commit by itself depends on the version and settings, so do not assume it.

Jobs may run more than once after a crash, so make them safe to repeat. Pass ids, not large objects. Long chains of callbacks are hard to follow and run in tests and imports too. For a process with several steps, a plain service object is clearer.

```ruby
class PlaceOrder
  def call(cart)
    order = nil
    Order.transaction do
      order = Order.create!(user: cart.user, total: cart.total)
      cart.items.each { |item| order.lines.create!(sku: item.sku) }
      cart.destroy!
    end
    ReceiptJob.perform_later(order.id)
    order
  end
end

class ReceiptJob < ApplicationJob
  def perform(order_id)
    order = Order.find(order_id)
    return if order.receipt_sent_at?

    OrderMailer.receipt(order).deliver_now
    order.update!(receipt_sent_at: Time.current)
  end
end
```

### Key points

- A worker can start before the commit and fail to find the record, or the transaction can roll back while the job still runs.

### Questions

Question: Why should a job that uses a new record be started after the transaction commits?
Answer: A worker can start before the commit and fail to find the record, or the transaction can roll back while the job still runs. After the commit, the data is certain and visible.

## Processes, threads and the connection pool
Puma, the usual Rails server, runs several processes, and each has several threads. In the standard Ruby build, a global lock lets one thread of a process run Ruby code at a time. Threads still help, because the lock is released while waiting for the database or network. For heavy calculation you need more processes. More threads per process raise the waiting time of each request, so the default is small.

Each thread that uses the database needs a connection. The pool of a process should be at least as large as its thread count, and jobs that run in the same process count too. The total is the pool size times all processes on all machines, and it must stay below the limit of the database. Threads also share memory. Class variables and globals that change are therefore dangerous. Use `Current` attributes for data of one request.

```ruby
# config/puma.rb
threads_count = Integer(ENV.fetch("RAILS_MAX_THREADS", 3))
threads threads_count, threads_count
workers Integer(ENV.fetch("WEB_CONCURRENCY", 2))
preload_app!

# app/models/current.rb
class Current < ActiveSupport::CurrentAttributes
  attribute :user, :request_id
end
```

### Key points

- Compare the thread count of each process, plus any jobs in it, with its pool size.

### Questions

Question: Requests fail with an error about waiting for a database connection. Which numbers do you compare?
Answer: Compare the thread count of each process, plus any jobs in it, with its pool size. Also compare the pool size times all processes with the limit of the database. Slow queries make it worse, because they hold connections longer.
