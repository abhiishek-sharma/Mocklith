---
title: Inside Rails and in production
level: advanced
---

## How Rails works inside
Rails seems to know everything: which file holds a class, which columns a table has, what `has_many` means. There is no magic in it. Each part uses a feature of Ruby that you know. If you understand four of them, you can read the source of Rails and find strange errors yourself.

### Start of the application

The file `config.ru` loads `config/environment.rb`. That loads all gems of the Gemfile, reads `config/application.rb` and runs the **initializers**: first those of Rails and of the gems, then your files in `config/initializers` in the order of their names. A gem joins in through a **Railtie**, a class with hooks for the start. A larger one, an **engine**, also brings routes, models and views, like a small application inside yours.

### Loading code: Zeitwerk

You never write `require` for a model. The gem **Zeitwerk** walks through the folders in `app` and connects names with files: `app/models/billing/invoice.rb` must define `Billing::Invoice`. When Ruby first meets the constant, the file is loaded. In production, everything is loaded at the start, which is called **eager loading**. A wrong name may go unnoticed in development and then stop the start in production. `bin/rails zeitwerk:check` finds that before.

In development, changed files are loaded again. An object that keeps an old class, such as a constant in an initializer with `MAILER = OrderMailer`, then points at the old version. Refer to such classes by name, or put the code into `config.to_prepare`.

### The Rack stack

A Rails application is an object with `call(env)`, as the agreement Rack demands. In front of the router stands a chain of middleware: serving static files, request ids, logs, showing errors, cookies, sessions and more. `bin/rails middleware` lists them. Your own is added with `config.middleware.use`. The router is the last one, and each controller action is a small Rack application too.

### Models without code

How can `Book` have a method `title`, although you never wrote it? At first use, Active Record asks the database for the columns and defines a method for each. `has_many` is a class method that defines more methods. A tiny version:

```ruby
class MiniRecord
  COLUMNS = { "books" => %w[id title author_id], "authors" => %w[id name] }.freeze
  ROWS = {
    "books" => [[1, "Sand", 7], [2, "Rain", 7]],
    "authors" => [[7, "Mina"]]
  }.freeze

  def self.table = "#{name.downcase}s"

  def self.inherited(child)
    super
    COLUMNS.fetch("#{child.name.downcase}s").each_with_index do |column, index|
      child.define_method(column) { @row[index] }
    end
  end

  def self.all = ROWS.fetch(table).map { |row| new(row) }

  def self.has_many(plural)
    key = "#{name.downcase}_id"
    define_method(plural) do
      other = Object.const_get(plural.to_s.delete_suffix("s").capitalize)
      other.all.select { |record| record.public_send(key) == id }
    end
  end

  def initialize(row) = @row = row
end

class Book < MiniRecord; end

class Author < MiniRecord
  has_many :books
end

author = Author.all.first
puts author.name
puts author.books.map(&:title).inspect
```

Output:
```text
Mina
["Sand", "Rain"]
```

The name of the class gives the table, the table gives the methods, and `has_many :books` finds the class `Book` and the key `author_id` by their names. The real one builds SQL, remembers results and handles many options, but the idea is this.

### Concerns and callbacks

`before_action` and `before_save` add to a list that belongs to the class. When the action or the save runs, Rails goes through the list. A child class gets a copy of the list, and so a rule in `ApplicationController` holds everywhere. `ActiveSupport::Concern` is a comfortable form of Ruby's hook `included`.

### Look into it

- `Book.method(:where).source_location` and `bundle show activerecord` lead to the source.
- `Book.where(pages: 1).to_sql` shows the SQL of a relation.
- `ActiveSupport::Notifications.subscribe("sql.active_record") { |event| ... }` receives an event for each query. Logs and monitoring tools are built on these events.

### Exercise

In production, the application stops at the start with "expected file app/models/pdf_report.rb to define constant PdfReport, but didn't". The file contains `class PDFReport`. Explain it, and give two fixes.

### Solution

Zeitwerk turns the file name `pdf_report` into `PdfReport`. The class has another name, and with eager loading in production this is noticed at the start. Either rename the class to `PdfReport`, or tell Rails about the acronym in an initializer:

```ruby
# config/initializers/inflections.rb
ActiveSupport::Inflector.inflections(:en) do |inflect|
  inflect.acronym "PDF"
end
```

The second way changes every name with "pdf" in it, so check the others with `bin/rails zeitwerk:check`.

### Key points

- Zeitwerk connects constants with file names, and production loads everything at the start.
- A Rails application is a Rack application behind a chain of middleware.
- Active Record reads the columns from the database and defines methods for them.
- Many "magic" words are class methods that define methods or add to lists.

### Questions

Question: How does Rails find the file for a class without a require?
Answer: Zeitwerk maps constants to paths by naming rules. Billing::Invoice must be in billing/invoice.rb below one of the folders in app. In development the file is loaded at the first use of the constant, and in production all files are loaded at the start.

Question: Where do the attribute methods of a model come from?
Answer: Active Record asks the database for the columns of the table and defines a method for each at first use. That is why a new column works without code, and why running processes must be restarted to know it.

Question: What is a Rails engine?
Answer: It is a small Rails application packed as a gem, with its own controllers, models, routes and views, that you mount in your application. Admin panels and the job dashboards are often engines.

## Processes, threads and database connections
Your application answers ten visitors well, but with a hundred it reports that no database connection is free, although the CPU has little to do. To set it up properly you need to know how the web server divides the work.

### Puma

**Puma** is the usual server. It runs one or more **processes**, called workers, and each has several **threads**. One thread answers one request at a time. Two processes with three threads can therefore work on six requests at once.

```ruby
# config/puma.rb
threads_count = ENV.fetch("RAILS_MAX_THREADS", 3).to_i
threads threads_count, threads_count
workers ENV.fetch("WEB_CONCURRENCY", 2).to_i
preload_app!
port ENV.fetch("PORT", 3000)
```

In the standard Ruby, only one thread of a process can run Ruby code at a time, because of the global VM lock. While a thread waits for the database or the network, another one can run. So:

- **Processes** use the CPU cores. Start with one per core, if memory allows.
- **Threads** use the waiting time. Three to five are a good start. With more, the threads wait for each other, and every single request gets slower.

`preload_app!` loads the application once and then copies the process. The copies share memory until somebody writes, which saves a lot.

### The connection pool

Each thread that talks to the database needs a connection. Active Record keeps a **pool** for each process:

```yaml
# config/database.yml
production:
  adapter: postgresql
  url: <%= ENV["DATABASE_URL"] %>
  pool: <%= ENV.fetch("RAILS_MAX_THREADS", 3) %>
```

If all connections are in use, a thread waits, and after five seconds it raises `ActiveRecord::ConnectionTimeoutError`. The pool must be at least as large as the number of threads in the process. Add the threads of jobs, if they run in the same process, and those of `load_async`.

The database has a limit too. The total is **pool times processes times servers**, plus the job workers and the consoles. With 4 servers, 3 processes and 5 threads, that is 60 connections. PostgreSQL uses a process for each connection, and its usual limit is 100. If you need more, put a pooler such as PgBouncer in front.

### Waiting in line

If all threads are busy, new requests wait. Load balancers can add a header with the start time, and monitoring tools show the **queue time** from it. This is the best sign that you need more processes. The CPU alone does not tell you. First ask whether slow queries or outside calls hold the threads: a call without a timeout can block all six threads in one bad minute.

### Threads and shared data

Several requests run in one process at the same time, so everything that they share must be safe:

```ruby
class PriceList
  @cache = {}
  @lock = Mutex.new

  def self.price(sku)
    @lock.synchronize { @cache[sku] ||= yield }
  end
end

results = 5.times.map do
  Thread.new { PriceList.price("tea") { sleep 0.01; 250 } }
end
puts results.map(&:value).inspect
```

Output:
```text
[250, 250, 250, 250, 250]
```

Without the lock, all five threads could calculate the price at once. Such a cache also exists once per process, so other processes know nothing of a change. For most needs, `Rails.cache` is the better choice.

Do not keep data of a request in class variables, globals or `Thread.current`. The next request on this thread would see it. `Current` is cleared after each request and each job. Instance variables of a controller are safe, since every request gets a new object. A constant that holds an array which somebody changes is not.

### Workers for jobs

A process for jobs has the same two numbers. Solid Queue sets them in `config/queue.yml`, and Sidekiq with `concurrency`. Jobs often wait for services, so they can have more threads, such as ten. The pool must grow with them.

### Exercise

You have 2 servers with 4 cores each. Every server runs 4 Puma processes with 5 threads. One further machine runs 2 processes for jobs with 10 threads each. How many connections can be open, and what must the pool size be?

### Solution

The web part: 2 x 4 x 5 = 40. The jobs: 2 x 10 = 20. Together 60, and a few more for consoles and migrations. Web processes need a pool of at least 5, and job processes one of at least 10. If both share the same `database.yml`, the environment variable must differ between the roles. During a deployment, old and new processes may run together for a while, so plan for up to twice the number, or replace them one by one.

### Key points

- Processes use cores, and threads use waiting time.
- The pool of a process must be at least as large as its number of threads.
- Pool times processes times servers must stay below the limit of the database.
- Keep request data out of globals and class variables, and use `Current`.

### Questions

Question: Requests fail with an error about waiting for a database connection. Which numbers do you compare?
Answer: Compare the thread count of each process, plus any jobs in it, with its pool size. Also compare the pool size times all processes with the limit of the database. Slow queries make it worse, because they hold connections longer.

Question: Why do more threads per Puma process not always make the application faster?
Answer: Only one thread per process runs Ruby code at a time. More threads help while others wait for the database or network. Beyond a few, they compete for the lock, and each request takes longer.

Question: Is it safe to store the current user in a class variable?
Answer: No. All threads of the process share it, so one visitor's request can read the user of another. Use CurrentAttributes, which is separate for each request and is cleared at the end.

## Security of a Rails application
Rails has good defaults: escaped output, CSRF tokens, safe query methods, filtered parameters, encrypted cookies. The holes that remain are mostly in code that leaves these paths. This lesson shows where to look, as in a real review.

### Injection

```ruby
# Wrong: input becomes part of the SQL
User.where("name = '#{params[:name]}'")
User.order(params[:sort])
User.pluck(params[:column])

# Right
User.where(name: params[:name])
SORTS = { "name" => :name, "newest" => { created_at: :desc } }.freeze
User.order(SORTS.fetch(params[:sort], :name))
```

Rails refuses some dangerous texts in `order` and `pluck`, but a visitor could still sort by a private column and learn from the order. A hash with allowed values solves both.

Other forms of injection: `system("convert #{name}")` runs a shell, so pass separate arguments. `redirect_to params[:back]` can send your visitors to a foreign page. Rails can refuse other hosts for this, and `url_from(params[:back])` returns nil for them. `params[:type].constantize` lets the visitor choose any class. Use a list.

### Script in the page

Everything in `<%= %>` is escaped. Search for `raw`, `html_safe` and `<%==`. Text from a Markdown converter must go through `sanitize`. In links, check that an address from a user starts with `https://`, because `javascript:` in `href` runs code. A **Content Security Policy**, set in `config/initializers/content_security_policy.rb`, tells the browser which scripts may run, and limits the damage if something is missed.

### Forged requests

Rails adds a secret token to each form and checks it for POST, PATCH, PUT and DELETE. Never use `skip_forgery_protection` in a controller that relies on cookies. For webhooks, skip it and check the signature of the sender:

```ruby
require "openssl"

def genuine?(body, signature, secret)
  expected = OpenSSL::HMAC.hexdigest("SHA256", secret, body)
  OpenSSL.secure_compare(expected, signature)
end

secret = "example-webhook-secret"
body = '{"id":7,"paid":true}'
signature = OpenSSL::HMAC.hexdigest("SHA256", secret, body)
puts genuine?(body, signature, secret)
puts genuine?('{"id":8,"paid":true}', signature, secret)
```

Output:
```text
true
false
```

Use the raw body, `request.raw_post`, and not the parsed parameters. In Rails you can write `ActiveSupport::SecurityUtils.secure_compare`. And actions that change something must never be reachable by GET, since GET has no token.

### Secrets

`bin/rails credentials:edit` opens an encrypted file that you can commit. The key, `config/master.key`, stays out of the repository and reaches the server as `RAILS_MASTER_KEY`. Read a value with `Rails.application.credentials.dig(:bank, :api_key)`. `secret_key_base` signs cookies. If it leaks, attackers can make their own sessions, so replace it at once.

Passwords and tokens must not reach the logs. `config/initializers/filter_parameter_logging.rb` lists the names to hide. Add your own, such as `:iban`. Sensitive columns can be stored with `encrypts :iban` in the model.

### Settings

- `config.force_ssl = true` sends everybody to HTTPS and marks cookies as secure.
- `config.hosts` lists the names under which the application answers, which protects against forged host headers.
- `rate_limit` in the controller, or the gem `rack-attack`, slows down guessing.
- For the console in production: give access to few people, and record who uses it.

### Tools

**Brakeman** reads your code and finds many of the patterns above. New applications contain it as `bin/brakeman`. `bundle audit` checks the gems. Run both in the pipeline. Neither can find a missing permission check, so this remains the first question of every review: whose record is this?

### Exercise

Find four problems:

```ruby
def update
  user = User.find(params[:id])
  user.update(params.require(:user).permit!)
  logger.info "Updated with #{params[:user]}"
  redirect_to params[:return_to]
end
```

### Solution

- Any logged-in user can change any user. Use `Current.user`, or check a policy.
- `permit!` allows all fields, also `admin` and `password_digest`. Name the fields.
- The log line prints the parameters by hand, without the filter, so a password may land in the log. Remove it, since Rails logs filtered parameters anyway.
- `redirect_to` with a value from outside can lead to a foreign page. Use `url_from(params[:return_to]) || root_path`.

The result of `update` is also ignored, so the user learns nothing about a failure.

### Key points

- Never put input into SQL text, shell commands, class names or redirects.
- `raw` and `html_safe` need a reason at each place.
- Webhooks skip the CSRF check and verify a signature on the raw body.
- Brakeman finds patterns, but only people find a missing permission check.

### Questions

Question: Rails escapes SQL. How can an application still have SQL injection?
Answer: When input is joined into a text for where, order, pluck, from or find_by_sql. The hash form and placeholders are safe for values. Column names and directions must come from a fixed list.

Question: Where do you keep API keys in a Rails application?
Answer: In the encrypted credentials file, which is committed while its key is not, or in environment variables from a secret store. Never as plain text in the repository, and with their names in the parameter filter.

Question: How do you accept a webhook safely?
Answer: Skip the CSRF check for this action only, compute the HMAC of the raw body with the shared secret and compare it in constant time with the header. Also ignore events that you have already handled, by storing their ids.

## Caching and performance
Speed work starts with a measurement. A page takes 900 ms. Where do they go? The log line at the end of each request gives a first answer: total time, time in views and time in the database. A tool in production, an **APM**, collects this for all requests and shows the slowest five percent, which matter more than the average.

### The usual order

1. **Too many queries.** Remove N+1 with `includes`.
2. **Slow queries.** Look at `explain`, add an index, read fewer columns and rows.
3. **Work that does not belong in the request.** Mail, reports and calls to services go into jobs.
4. **Repeated work.** Cache it.
5. **Creating many objects.** `pluck` in place of full records, and calculations in SQL.

In development, the gem `rack-mini-profiler` shows the queries and times on each page.

### Fragment caching

Most of the time in views goes into drawing the same pieces again. A **fragment cache** stores the finished HTML:

```erb
<%= render partial: "book", collection: @books, cached: true %>

<%# in _book.html.erb %>
<% cache book do %>
  <article><%= book.title %> by <%= book.author.name %></article>
<% end %>
```

Nobody deletes these entries. The **key** contains the id and `updated_at` of the book, and a fingerprint of the template. If the book or the template changes, the key changes, and the old entry is simply never asked for again. The store removes old entries when space runs out. This is **key-based expiration**:

```ruby
Book = Struct.new(:id, :title, :updated_at)

class FragmentCache
  def initialize = @store = {}

  def fetch(book)
    key = "books/#{book.id}-#{book.updated_at}"
    @store[key] ||= begin
      puts "drawing #{book.title}"
      "<article>#{book.title}</article>"
    end
  end
end

cache = FragmentCache.new
book = Book.new(1, "Sand", 100)
2.times { cache.fetch(book) }
book.title = "Sand and Sea"
book.updated_at = 101
puts cache.fetch(book)
```

Output:
```text
drawing Sand
drawing Sand and Sea
<article>Sand and Sea</article>
```

One case needs care: the fragment shows the **author's** name, but the key depends only on the book. So put both into the key: `cache [book, book.author]`.

For data below the book, there is another way. With `belongs_to :book, touch: true` in `Review`, each change of a review also sets the book's `updated_at`. The fragment of the book, which contains the fragments of its reviews, is then drawn again, and the reviews that did not change come from the cache. Such nested fragments are called **Russian doll caching**. `cached: true` reads all entries of a collection in one step.

Never cache something that depends on the visitor, such as an "Edit" link, without the visitor in the key.

### Low-level caching

```ruby
def self.top_sellers
  options = { expires_in: 15.minutes, race_condition_ttl: 10.seconds }
  Rails.cache.fetch("top_sellers", **options) do
    joins(:lines).group(:id).order("SUM(lines.count) DESC")
                 .limit(10).pluck(:id, :title)
  end
end
```

Store simple values and not records or relations. A relation that has not run would be useless, and a stored record becomes old. `race_condition_ttl` lets others use the old value for some seconds while one process calculates.

The store is chosen in the configuration: **Solid Cache** in the database, the default since Rails 8, or Redis or Memcached. The memory store belongs to one process only. In development, caching is off until you run `bin/rails dev:cache`.

### HTTP caching

`fresh_when @book` sends an ETag. If the browser already has this version, the answer is 304 and no view is drawn. For public pages, `expires_in 5.minutes, public: true` lets a CDN answer without touching your application.

### Further tools

- `load_async` starts a query in the background, so two slow independent queries run at the same time.
- A counter cache or a table with daily totals replaces heavy counts.
- `find_each` and `in_batches` keep memory low in scripts.
- `insert_all` writes thousands of rows with one statement.
- YJIT, Ruby's compiler, is on by default in new applications with a recent Ruby version, and gives a gain without any change in the code.
- `connected_to(role: :reading)` sends queries to a replica of the database. A replica lags behind by a moment, so read your own fresh writes from the primary.

### Exercise

A dashboard shows sales per month for five years, calculated from 8 million rows on each visit in 6 seconds. Propose two steps.

### Solution

Past months do not change. Create a table `monthly_sales` with month and total, filled by a nightly job, and calculate only the current month from the orders, with an index on `created_at`. That alone brings the page down to some milliseconds. If the current month is still slow, cache its value for a few minutes. Caching the whole six-second result would be the smaller change, but one visitor would still wait each time it expires.

### Key points

- Measure first: queries, then outside work, then views.
- A fragment key with `updated_at` makes deleting unnecessary.
- Everything that a fragment shows must be part of its key.
- Store simple values in the cache, and never data of one visitor under a shared key.

### Questions

Question: How does Rails know that a cached fragment is out of date?
Answer: It does not check. The key contains the record's id and updated_at and a digest of the template. After a change the key is different, so nothing is found under it and the fragment is drawn again. Old entries are removed by the store later.

Question: A cached list shows the old name of an author. Why, and how do you fix it?
Answer: The key depends on the book, and changing the author does not change the book's updated_at. Put the author into the key, or touch the books when the author changes.

Question: Why should you not cache Active Record objects?
Answer: They are large, they hold an old state, and they may fail to load after the class or the table has changed. Cache ids or plain values and load the records fresh.

## Deploy and operate Rails
Your application runs on your laptop. A production system needs more: a built image, secrets, a database that somebody backs up, processes that are restarted, and a way to put new code live while people use the site.

### What must run

| Process | Command |
|---|---|
| web | `bin/rails server` or `bundle exec puma` |
| jobs | `bin/jobs` or `bundle exec sidekiq` |
| once per release | `bin/rails db:migrate` |

In front stands a proxy that ends HTTPS and passes requests on.

### The image

A new application contains a `Dockerfile` for production. It builds in stages, so the tools for building are not in the final image. In a shortened form:

```dockerfile
FROM ruby:3.4-slim AS base
WORKDIR /rails
ENV RAILS_ENV=production BUNDLE_DEPLOYMENT=1 BUNDLE_WITHOUT="development:test"

FROM base AS build
RUN apt-get update && apt-get install -y build-essential libpq-dev git
COPY Gemfile Gemfile.lock ./
RUN bundle install
COPY . .
RUN SECRET_KEY_BASE_DUMMY=1 bin/rails assets:precompile

FROM base
RUN apt-get update && apt-get install -y libpq5
COPY --from=build /usr/local/bundle /usr/local/bundle
COPY --from=build /rails /rails
RUN useradd rails && chown -R rails db log storage tmp
USER rails
CMD ["bin/rails", "server"]
```

`assets:precompile` gives CSS and JavaScript their fingerprints. It needs a secret key only formally, so a dummy value is enough, and no real secret lands in the image. Copying the Gemfile first means that gems are installed again only when they change.

### Kamal and platforms

**Kamal** comes with Rails. `config/deploy.yml` lists the servers, the image and the secrets. `kamal deploy` builds the image, starts new containers, waits until `/up` answers, sends the visitors to them and stops the old ones. `kamal rollback` goes back to an earlier version. A platform as a service does the same for you and costs more. Kubernetes makes sense if your company already runs it.

`/up` answers 200 if the application has started. It does not check the database on purpose: if the database is briefly away, restarting all web processes would not help.

### Database changes

Old and new code run at the same time during a deployment. So a migration must suit both:

1. Add a column that may be null. Deploy.
2. Deploy code that writes the new column. Fill the old rows with a job, in batches.
3. Deploy code that reads it. Then forbid null.
4. For a removal: ignore the column first, deploy, then drop it.

Set a `lock_timeout` for migrations. A change that waits for a lock blocks every query that comes after it. It is better that the migration fails and is tried again.

### Upgrades

Go one minor version at a time: 7.1, 7.2, 8.0. Fix the deprecation warnings of the old version first, because they tell you what the next one removes. `bin/rails app:update` shows new configuration files. Behavior that changed is collected in `config.load_defaults`. Raise this number in a separate step, setting by setting. Large teams run the tests against both versions for a while.

### Watch it

- Log to the standard output, one line per request, with the request id: `config.log_tags = [:request_id]`.
- An error tracker groups exceptions and shows the release in which they began.
- Measure the slowest five percent of requests, the queue time, the age of the oldest job, the memory per process and the connections of the database.
- Test your backups by restoring them. Think of the uploaded files too.

If memory grows without end, look for caches in class variables and for jobs that load whole tables. If it grows and then stays level, that is normal for Ruby. The memory allocator jemalloc, which the generated image uses, reduces it.

### Exercise

A release adds `add_column :orders, :channel, :string, null: false` and code that sets `channel`. During the deployment, customers cannot order for a minute. Why, and how should it have been done?

### Solution

The migration ran first, and the old code was still answering. It knows nothing of `channel` and sends no value, so the database refused each insert. On a table with rows, the command would even fail without a default. Better: add the column with a default, `null: false, default: "web"`, so inserts of the old code get a value. Then deploy the new code. If no sensible default exists, allow null first and forbid it in a later release.

### Key points

- Web, jobs and migrations are separate commands from one image.
- Each migration must work with the old and the new code.
- `/up` shows that the process has started, not that everything is well.
- Upgrade in small steps, and fix deprecation warnings first.

### Questions

Question: How do you deploy a Rails application without downtime?
Answer: Start new processes with the new image next to the old ones, wait for the health check, switch the traffic and then stop the old ones, which finish their requests. Migrations must work with both versions, and job workers must be restarted too.

Question: Why is assets:precompile done when the image is built and not at the start?
Answer: It takes time and needs build tools. Done once at build time, all containers start fast and have the same files. It needs no real secrets, so a dummy key base is enough.

Question: How do you upgrade an application by several Rails versions?
Answer: One minor version at a time. Fix the deprecation warnings, update the gems that block, run app:update, run the tests and deploy. Raise load_defaults later and separately, so a problem has a single cause.
