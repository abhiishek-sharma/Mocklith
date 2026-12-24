---
title: Ruby on Rails
group: frameworks
summary: Build web apps quickly with conventions, Active Record, background jobs and caching.
aliases: Rails, RoR, ActiveRecord, Active Record
---

# Basic

## Conventions connect the parts of a request
Rails splits an app into models for data, views for output and controllers in between. It relies on naming conventions, so you write little configuration. `resources :articles` creates the usual routes. A request to `/articles/5` goes to the `show` method of `ArticlesController`, which by default renders `articles/show.html.erb`. Instance variables such as `@article` are passed to the view.

Input from forms must be filtered. You name the allowed fields with `params.expect` or, in older code, `params.require(...).permit(...)`. Otherwise a user could add a field such as `admin` to the form and set it.

```ruby
class ArticlesController < ApplicationController
  def show
    @article = Article.find(params[:id])
  end

  def create
    @article = Article.new(article_params)
    if @article.save
      redirect_to @article
    else
      render :new, status: :unprocessable_content
    end
  end

  private

  def article_params
    params.expect(article: [:title, :body])
  end
end
```

Question: Why must a controller list the allowed form fields before it saves them?
Answer: The user controls everything in the request and can add fields that the form does not show, such as an admin flag. Listing the allowed fields drops all others.

## Active Record and migrations
Active Record maps a class to a table. `Book` uses the table `books`, and each column becomes a method on the object. Associations describe relations: `belongs_to` goes on the side that holds the foreign key, and `has_many` on the other side. You change the table with a migration, a small Ruby file with a version number. `bin/rails db:migrate` runs the new ones and updates the schema file, which you commit. Do not edit a migration that has already run on another machine. Write a new one. Queries such as `where` can be chained, and they run only when you use the result.

```ruby
class CreateBooks < ActiveRecord::Migration[8.0]
  def change
    create_table :books do |t|
      t.string :title, null: false
      t.references :author, null: false, foreign_key: true
      t.timestamps
    end
  end
end

class Author < ApplicationRecord
  has_many :books, dependent: :destroy
end

class Book < ApplicationRecord
  belongs_to :author
end
```

Question: How do you know which of two related models gets belongs_to?
Answer: The model whose table holds the foreign key gets belongs_to. Here books has the author_id column, so Book belongs to an author and Author has many books.

# Intermediate

## Preloading stops N+1 queries
If you list 30 posts and show the author of each, Rails loads each author with its own query. This is the N+1 problem: one query for the list and one more for every row. `includes(:author)` loads all needed authors ahead of time, usually in one extra query. When you also filter on the related table, Rails can use a single join instead. `joins` alone does not load the related objects. It only lets you filter by them.

Calling `where` or `order` on a loaded association sends a new query, so the preloading is wasted. Sort the loaded records in Ruby, or define an association with the order you need. With `strict_loading`, Rails raises an error on lazy loading, so tests find the problem early.

```ruby
posts = Post.includes(:author, :tags)
            .where(published: true)
            .order(created_at: :desc)
            .limit(30)

posts.each do |post|
  render_row(post.title, post.author.name, post.tags.map(&:name))
end
```

Question: You used joins to get the authors, but the log still shows one author query per post. Why?
Answer: joins adds the table to the SQL so you can filter by it, but it does not load the author objects. Use includes or preload to load them for all posts at once.

## Validations need database constraints
Validations in a model check a record before it is saved and give friendly messages. But they run in Ruby, and some methods skip them, such as `update_all` and `insert_all`. The uniqueness check has a further weakness. It first asks the database if the value exists and then inserts. Two requests at the same moment can both get the answer no and both insert.

Only the database can really prevent this, with a unique index. Use both: the validation for a clear message, and the index for safety. Then handle the rare `ActiveRecord::RecordNotUnique` error. The same thinking applies to `null: false` and foreign keys, since other programs may write to the tables too.

```ruby
class AddUniqueIndexToUsersEmail < ActiveRecord::Migration[8.0]
  def change
    add_index :users, :email, unique: true
  end
end

class User < ApplicationRecord
  normalizes :email, with: ->(email) { email.strip.downcase }
  validates :email, presence: true, uniqueness: true
end
```

Question: Your model validates that emails are unique, yet the table has two rows with the same email. How is that possible?
Answer: Two requests can check at the same time, both find no match, and both insert. Some methods also skip validations. A unique index in the database is the only safe protection.

# Advanced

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

Question: Requests fail with an error about waiting for a database connection. Which numbers do you compare?
Answer: Compare the thread count of each process, plus any jobs in it, with its pool size. Also compare the pool size times all processes with the limit of the database. Slow queries make it worse, because they hold connections longer.
