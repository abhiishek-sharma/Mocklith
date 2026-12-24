---
title: Jobs, live pages, APIs and tests
level: intermediate
---

## Background jobs, mail and files
Sending a mail takes a second, making a report takes a minute, and a payment service may not answer at all. A visitor should not wait for any of that. **Active Job** lets you write a task as a class and run it later in another process.

```ruby
class ReceiptJob < ApplicationJob
  queue_as :mail
  retry_on Net::OpenTimeout, wait: :polynomially_longer, attempts: 5
  discard_on ActiveJob::DeserializationError

  def perform(order)
    return if order.receipt_sent_at?

    OrderMailer.receipt(order).deliver_now
    order.update!(receipt_sent_at: Time.current)
  end
end

ReceiptJob.perform_later(order)
ReceiptJob.set(wait: 1.hour).perform_later(order)
```

`perform_later` stores the class name and the arguments in a queue. An Active Record object is stored as a short reference and loaded again when the job runs. So the job sees the present data. If the row was deleted in the meantime, a `DeserializationError` is raised, and here the job is dropped.

- `retry_on` tries again after certain errors, with a growing pause. Without it, a failed job is not repeated by Active Job.
- `discard_on` gives up at once.
- `queue_as` names the queue. Separate quick and slow work, so an export does not block the mails.

### Backends

| Backend | Stores jobs in | Notes |
|---|---|---|
| Solid Queue | your database | default since Rails 8, no other service needed |
| Sidekiq | Redis | very fast, uses threads, large community |
| GoodJob | PostgreSQL | uses features of PostgreSQL |
| `:async` | memory of the process | development only, jobs are lost at a restart |

In production, a separate process does the work: `bin/jobs` for Solid Queue. Repeated tasks stand in `config/recurring.yml`:

```yaml
production:
  daily_reminders:
    class: ReminderJob
    schedule: every day at 8am
```

### Make jobs safe to repeat

A worker can be killed after the mail went out and before the job was marked as done. Then the job runs again. So write each job so that a second run does no harm: check a flag, as above, use a unique key in the database, or give the outside service an idempotency key. Keep jobs small. One job that mails 50,000 users cannot be continued after a crash. One job per user can.

Pass ids or records, never large objects or whole files. Remember that old jobs may still be in the queue after a deployment. If you change the arguments of `perform`, accept the old form for a while.

### Mail

```ruby
class OrderMailer < ApplicationMailer
  def receipt(order)
    @order = order
    attachments["receipt.pdf"] = ReceiptPdf.new(order).render
    mail to: order.user.email, subject: "Receipt #{order.number}"
  end
end

OrderMailer.receipt(order).deliver_later
```

The views stand in `app/views/order_mailer/receipt.html.erb` and `.text.erb`. `deliver_later` sends it in a job. Links in mails need a full address, so set `config.action_mailer.default_url_options` and use `order_url`, not `order_path`. Previews in `test/mailers/previews` show a mail in the browser at `/rails/mailers`.

### Files with Active Storage

```ruby
class Book < ApplicationRecord
  has_one_attached :cover do |file|
    file.variant :thumb, resize_to_limit: [200, 300]
  end
  has_many_attached :samples
end

book.cover.attach(params[:cover])
# in a view: image_tag book.cover.variant(:thumb)
```

Active Storage keeps the file in a service, such as the local disk or S3, and its name, type and size in the database. Variants are made on first use by an image library on the server. With `direct_upload: true` on the file field, the browser sends large files straight to the storage service, so your web processes stay free. Loading a list with covers needs `Book.with_attached_cover`, or you have N+1 queries.

Check type and size of uploads in a validation of your own or with a gem. By default, the links to files are long and hard to guess, but anybody who has one can open the file. For private files, send them through a controller with a permission check.

### Exercise

A nightly job sends each customer a summary: `Customer.all.each { |c| SummaryMailer.daily(c).deliver_now }`. Name three problems and write a better version.

### Solution

All customers are loaded into memory. One failure stops the rest, and after a restart the first ones get the mail twice. The whole run is one long job.

```ruby
class DailySummariesJob < ApplicationJob
  def perform(day = Date.yesterday)
    Customer.active.find_each { |customer| SummaryJob.perform_later(customer, day) }
  end
end

class SummaryJob < ApplicationJob
  def perform(customer, day)
    SentSummary.create!(customer: customer, day: day)
    SummaryMailer.daily(customer, day).deliver_later
  rescue ActiveRecord::RecordNotUnique
    logger.info "Summary for #{customer.id} already sent"
  end
end
```

The table `sent_summaries` has a unique index on customer and day, so a repeated job sends nothing twice. If the process dies between the two lines, one mail is missing. For a summary that is better than a double one. For an invoice you would decide the other way.

### Key points

- Jobs get a reference to a record and load it when they run.
- Every job may run twice, so make it safe to repeat.
- One small job per item can be retried alone.
- Use full addresses with `_url` in mails, and separate queues for slow work.

### Questions

Question: Why must a background job be safe to run twice?
Answer: Queues promise that a job runs at least once. A worker can crash after the work but before it reports success, and then the job is given out again. A flag, a unique index or an idempotency key prevents double effects.

Question: What happens when you pass an Active Record object to perform_later?
Answer: Rails stores a reference with class and id, not the attributes. When the job runs, the record is loaded again, so it has current data. If it no longer exists, a DeserializationError is raised.

Question: What is the difference between deliver_now and deliver_later?
Answer: deliver_now sends the mail in the current process, and the caller waits. deliver_later puts it into the job queue. Inside a job, deliver_now is normal, because the work is already in the background.

## Live pages with Turbo and Stimulus
Visitors expect pages that react without a full reload. One way is a separate JavaScript application that talks to an API. Rails offers another way, called **Hotwire**: the server keeps sending HTML, and a small library puts it into the page. It has two parts, **Turbo** and **Stimulus**, and both are part of a new Rails application.

### Turbo Drive

Without any work from you, Turbo catches clicks on links and forms, loads the next page in the background and replaces the body. CSS and JavaScript stay loaded, so pages change quickly. Two rules follow:

- After a form, answer with a redirect on success and with status 422 on failure. With status 200, Turbo does not show the form with its errors.
- JavaScript that waits for `DOMContentLoaded` runs only once. Use the event `turbo:load`, or better, a Stimulus controller.

### Frames

A **frame** is a part of the page that changes alone:

```erb
<%# books/show.html.erb %>
<%= turbo_frame_tag dom_id(@book, :title) do %>
  <h1><%= @book.title %></h1>
  <%= link_to "Edit", edit_book_path(@book) %>
<% end %>

<%# books/edit.html.erb %>
<%= turbo_frame_tag dom_id(@book, :title) do %>
  <%= render "form", book: @book %>
<% end %>
```

A click on "Edit" loads the edit page, takes the frame with the same id out of it and puts it in place of the title. The rest of the page stays. No JavaScript was written, and the edit page also works alone. If the answer has no frame with this id, Turbo shows "Content missing". This is the most common mistake with frames.

`turbo_frame_tag "reviews", src: reviews_path, loading: :lazy` loads its content only when it becomes visible. That makes a slow part of a page independent from the rest. To leave the frame, give a link `data: { turbo_frame: "_top" }`.

### Streams

A frame changes one place. A **stream** can change several, with actions such as `append`, `prepend`, `replace`, `update` and `remove`:

```erb
<%# reviews/create.turbo_stream.erb %>
<%= turbo_stream.append "reviews", @review %>
<%= turbo_stream.update "review_count", @book.reviews.size %>
<%= turbo_stream.replace "new_review" do %>
  <%= render "reviews/form", review: Review.new %>
<% end %>
```

The controller answers with `format.turbo_stream` and keeps `format.html { redirect_to ... }` for the case without JavaScript.

Streams can also come over a **WebSocket**, so all visitors see a change at once:

```ruby
class Review < ApplicationRecord
  belongs_to :book
  broadcasts_to :book
end
```

With `<%= turbo_stream_from @book %>` in the page, new, changed and deleted reviews appear for everyone who looks at the book. Underneath works **Action Cable**, Rails' part for WebSockets. `broadcasts_refreshes` goes a simpler way: it only tells the pages to load themselves again, and Turbo changes the parts that differ. Remember that a broadcast is drawn once for all, without a current user. So do not put "Delete" links that depend on the visitor into it.

### Stimulus

Some behavior needs JavaScript: copy to the clipboard, count letters, open a menu. A Stimulus controller connects a small class with HTML through attributes:

```erb
<div data-controller="counter" data-counter-max-value="140">
  <textarea data-counter-target="input"
            data-action="input->counter#update"></textarea>
  <span data-counter-target="output"></span>
</div>
```

```javascript
// app/javascript/controllers/counter_controller.js
import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["input", "output"]
  static values = { max: Number }

  connect() {
    this.update()
  }

  update() {
    const left = this.maxValue - this.inputTarget.value.length
    this.outputTarget.textContent = `${left} left`
  }
}
```

`connect` runs whenever the element appears, also when Turbo inserts it. That is why Stimulus fits together with Turbo so well.

### Which tool

Use Drive for everything, a frame when one area changes alone, a stream when several places change or others should see it, and Stimulus for behavior in the browser. If a page is more like a drawing program or must work offline, a JavaScript framework with an API is the better choice.

### Exercise

In a list of tasks, each has a button "Done". After a click, the task should disappear and the number of open tasks in the element with the id `open_count` should change. Which pieces do you need?

### Solution

The button is `button_to "Done", task_path(task), method: :patch, params: { task: { done: true } }`. Each task stands in an element with `id="<%= dom_id(task) %>"`. The action `update` saves and answers with a stream:

```erb
<%# tasks/update.turbo_stream.erb %>
<%= turbo_stream.remove @task %>
<%= turbo_stream.update "open_count", @open_count %>
```

Two places change, so it is a stream and not a frame. `remove @task` uses `dom_id` to find the element. The controller also needs a redirect for `format.html`.

### Key points

- Turbo replaces parts of the page with HTML from the server.
- A frame changes one area, and its id must appear in the answer.
- Streams change several places, and with a broadcast, on all open pages.
- Answer a failed form with status 422, or Turbo does not show it.

### Questions

Question: What is the difference between a Turbo Frame and a Turbo Stream?
Answer: A frame is an area whose links and forms change only this area, with the matching frame from the answer. A stream is a list of changes, such as append or remove, for any elements on the page, and it can also be sent over a WebSocket.

Question: A form with errors is sent, and nothing happens on the page. What do you check?
Answer: The status of the answer. Turbo expects a redirect after success and an error status such as 422 when the form is rendered again. With 200, it does not show the page.

Question: Why must a broadcast partial not use the current user?
Answer: It is rendered once on the server, outside the request of the viewers, and sent to all of them. There is no current user, or it is the one who caused the change. Parts that depend on the viewer must be added in each page.

## Build a JSON API
Mobile apps and other services need data and not pages. Rails can add an API to an existing application or be created for this purpose alone with `rails new shop --api`, which leaves out views, cookies and sessions.

```ruby
# config/routes.rb
namespace :api do
  namespace :v1 do
    resources :orders, only: %i[index show create]
  end
end
```

```ruby
class Api::V1::BaseController < ActionController::API
  include ActionController::HttpAuthentication::Token::ControllerMethods

  before_action :authenticate
  rate_limit to: 100, within: 1.minute, by: -> { Current.token&.id || request.ip }

  rescue_from ActiveRecord::RecordNotFound do
    render json: { error: "not_found" }, status: :not_found
  end
  rescue_from ActiveRecord::RecordInvalid do |error|
    render json: { error: "invalid", details: error.record.errors.to_hash },
           status: :unprocessable_content
  end

  private

  def authenticate
    Current.token = authenticate_with_http_token do |token, _options|
      ApiToken.lookup(token)
    end
    return if Current.token

    render json: { error: "unauthorized" }, status: :unauthorized
  end
end

class Api::V1::OrdersController < Api::V1::BaseController
  def index
    orders = Current.token.user.orders.includes(:lines)
                    .order(id: :desc).limit(51)
    orders = orders.where(id: ...params[:before].to_i) if params[:before]
    rows = orders.to_a
    render json: {
      orders: rows.first(50).map { |order| OrderSerializer.new(order).as_json },
      next_before: rows.length > 50 ? rows[49].id : nil
    }
  end

  def create
    order = PlaceOrder.new.call(Current.token.user, order_params)
    render json: OrderSerializer.new(order).as_json, status: :created
  end

  private

  def order_params = params.expect(order: [lines: [[:product_id, :count]]])
end
```

- `ActionController::API` is a lighter base without cookies, forms and CSRF checks. API clients send a token in a header, which a hostile page cannot add.
- `Current` needs a second attribute, `token`, for this. `ApiToken.lookup` finds the token by its hash, as shown below. If a `before_action` renders an answer, the action does not run.
- `rescue_from` turns exceptions into answers in one place.
- The list uses the last id and not a page number. This is **cursor pagination**. It stays fast, and new orders do not shift the pages. One row more than needed is loaded, to see whether there is a next page.

### Tokens

Store only a **hash** of each token, so a stolen database does not open accounts. Because the token is long and random, a fast hash such as SHA-256 is right here, and you can search by it:

```ruby
require "digest"
require "securerandom"

token = "api_#{SecureRandom.hex(20)}"
stored = Digest::SHA256.hexdigest(token)

puts token.length, stored.length
puts Digest::SHA256.hexdigest(token) == stored
puts Digest::SHA256.hexdigest("api_wrong") == stored
```

Output:
```text
44
64
true
false
```

Show the token once, let users delete tokens, store the time of the last use and limit what each token may do.

### Choose what goes out

`render json: order` sends **every** column, also new ones that you add next year. Name the fields. A plain class is enough:

```ruby
class OrderSerializer
  def initialize(order) = @order = order

  def as_json(*)
    {
      id: @order.id,
      status: @order.status,
      total_cents: @order.total_cents,
      created_at: @order.created_at.utc.iso8601,
      lines: @order.lines.map { |l| { product_id: l.product_id, count: l.count } }
    }
  end
end
```

**Jbuilder** builds the same with view files, and gems such as Alba or Blueprinter offer classes. Whichever you take, preload the associations, or the serializer causes N+1 queries.

### Good behavior

- **Status codes** tell the client what to do: 201 created, 401 no valid token, 403 not allowed, 404 not found, 409 conflict, 422 wrong values, 429 too many requests.
- **Errors** always have the same form, with a fixed code for programs and a text for people.
- **Versions**: adding fields is safe. For changes that break clients, create `v2` and keep `v1` alive for a while.
- **CORS**: a browser on another domain needs permission, which the gem `rack-cors` adds. List the allowed domains, and never allow all of them together with cookies.
- **Caching**: `fresh_when etag: order` answers 304 without a body if nothing has changed.
- **Repeats**: accept an `Idempotency-Key` for requests that cost money, and store it with a unique index.

### Exercise

The answer of `GET /api/v1/users/5` contains `password_digest`. How did that happen, and what do you change so that it cannot happen again?

### Solution

The controller uses `render json: user`, which sends all columns. Hiding this one field with `except:` would only solve the case at hand, and the next secret column would leak again. Write a serializer that names the public fields. Then add a test that compares the exact list of keys in the answer. The test fails when somebody adds a field, and forces a decision.

### Key points

- Use `ActionController::API` and tokens in a header, and store only a hash of each token.
- Name every field that goes out.
- Turn exceptions into answers with `rescue_from` in a base controller.
- Prefer cursors to page numbers for long lists.

### Questions

Question: Why does an API controller usually not need CSRF protection?
Answer: CSRF works because the browser adds cookies on its own. An API client sends a token in a header, which another site cannot do for it. If the API accepts the session cookie, the protection is needed again.

Question: What is wrong with render json: @user?
Answer: It sends all columns, including internal ones and those that are added later. The table and the public format are tied together. A serializer with a list of fields prevents leaks and lets you rename columns.

Question: Why is cursor pagination better than page numbers for a long list?
Answer: With an offset, the database must read and skip all earlier rows, so later pages get slower, and new rows shift the pages. A cursor continues after the last id, which uses the index and gives stable results.

## Test a Rails application
Rails creates a test file with almost every generator, and the tools are ready. The question is which kind of test to write. Rails uses **Minitest** by default. Many companies use **RSpec** with `rspec-rails`. The kinds of tests are the same.

| Kind | Checks | Speed |
|---|---|---|
| model test | validations, scopes, methods | fast |
| request or integration test | a request through router, controller and database | fast enough |
| job and mailer test | one job or mail | fast |
| system test | a real browser that clicks | slow |

Write many of the first two, and a few system tests for the paths that earn money.

### Data

**Fixtures** are rows in YAML files, loaded once and very fast:

```yaml
# test/fixtures/users.yml
mina:
  email: mina@example.com
  password_digest: <%= BCrypt::Password.create("secret-pass", cost: 4) %>
```

`users(:mina)` returns the record. The other common way is **factories** with the gem `factory_bot`: `create(:user, admin: true)`. A factory shows in the test what matters, but creates rows each time, which can make a large suite slow. Each test runs in a transaction that is rolled back, so tests do not see each other's rows.

### Requests

```ruby
class InvoicesControllerTest < ActionDispatch::IntegrationTest
  setup { sign_in_as users(:mina) }

  test "shows only own invoices" do
    get invoices_path

    assert_response :success
    assert_select "li", text: /INV-100/
    assert_select "li", text: /INV-200/, count: 0
  end

  test "a foreign invoice is not found" do
    get invoice_path(invoices(:of_omar))

    assert_response :not_found
  end

  test "creates an invoice" do
    assert_difference "Invoice.count", 1 do
      post invoices_path, params: { invoice: { number: "INV-300", total: 50 } }
    end
    assert_redirected_to invoice_path(Invoice.last)
  end

  test "shows errors for a missing number" do
    assert_no_difference "Invoice.count" do
      post invoices_path, params: { invoice: { number: "" } }
    end
    assert_response :unprocessable_content
  end
end
```

`sign_in_as` is a small helper that logs in, for example with a POST to the login page. The most valuable test here is the second: it proves that strangers are refused.

### The same in RSpec

```ruby
RSpec.describe "Invoices", type: :request do
  let(:user) { create(:user) }

  before { sign_in_as(user) }

  it "hides invoices of others" do
    other = create(:invoice)

    get invoice_path(other)

    expect(response).to have_http_status(:not_found)
  end
end
```

Controller specs that check instance variables are an old style. Test the answer and the database instead.

### Jobs, mail and time

```ruby
class ReceiptJobTest < ActiveJob::TestCase
  include ActionMailer::TestHelper

  test "sends the receipt only once" do
    order = orders(:paid)

    assert_emails 1 do
      ReceiptJob.perform_now(order)
      ReceiptJob.perform_now(order.reload)
    end
  end
end

assert_enqueued_with(job: ReceiptJob) { post orders_path, params: valid_params }

travel_to Time.zone.local(2026, 3, 1, 9) do
  assert coupon.active?
end
```

`perform_enqueued_jobs { ... }` runs the jobs that the block has queued. `travel_to` changes `Time.current` and `Time.now`, but not the clock of the database.

For calls to other services, the gem **WebMock** answers instead and forbids real connections, and **VCR** records real answers once and plays them back.

### System tests

```ruby
class CheckoutTest < ApplicationSystemTestCase
  test "a visitor buys a book" do
    visit book_path(books(:sand))
    click_on "Add to cart"
    click_on "Check out"
    fill_in "Email", with: "omar@example.com"
    click_on "Pay"

    assert_text "Thank you"
  end
end
```

The library **Capybara** waits until a text or a button appears. So never write `sleep`. If a system test fails only sometimes, it usually checks something before the page is ready, for example the database directly after a click. Wait for a visible sign first.

### Speed

`bin/rails test` runs in several processes when the suite is large enough. `bin/rails test test/models/book_test.rb:12` runs one test by its line. In the pipeline, also run `bin/brakeman` for security holes, `bin/rubocop` for style and `bundle audit` for old gems.

### Exercise

Write tests for a scope `Coupon.active`, which returns coupons with no end date or an end date of today or later. Which cases do you need?

### Solution

```ruby
class CouponTest < ActiveSupport::TestCase
  test "active leaves out coupons that ended" do
    travel_to Date.new(2026, 5, 10) do
      open = Coupon.create!(code: "A", percent: 5)
      last_day = Coupon.create!(code: "B", percent: 5, ends_on: "2026-05-10")
      ended = Coupon.new(code: "C", percent: 5, ends_on: "2026-05-09")
      ended.save!(validate: false)

      assert_equal [open, last_day].sort_by(&:id), Coupon.active.order(:id).to_a
    end
  end
end
```

The interesting case is the border: today. The coupon that has ended skips the validation, because the model forbids creating it. The fixed date keeps the test true next year.

### Key points

- Prefer request tests, and use a few system tests for the main paths.
- Always test that the wrong user is refused.
- Fixtures are fast, and factories show their data in the test.
- Capybara waits, so `sleep` is never the answer.

### Questions

Question: What is the difference between fixtures and factories?
Answer: Fixtures are fixed rows from YAML files that are loaded once before the tests, so they are fast but far from the test. Factories build records in the test itself, which is clearer, but every created row costs time.

Question: A system test fails now and then. What are likely causes?
Answer: The test checks something before the page has finished, often the database directly after a click. Wait for a visible change with a Capybara assertion. Other causes are animations, a dependence on time and data shared between tests.

Question: How do you test that a job is safe to run twice?
Answer: Run it twice in one test with perform_now and check that the effect happened once, for example that one mail was sent or one row exists. Reload the record between the runs, as a real worker would.
