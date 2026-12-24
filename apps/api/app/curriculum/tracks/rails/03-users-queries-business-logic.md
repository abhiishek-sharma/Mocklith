---
title: Users, queries and business logic
level: intermediate
---

## Sessions, login and the current user
A visitor logs in once and stays logged in on every page. HTTP itself remembers nothing, so the browser must bring something that proves who it is. Rails offers cookies and sessions for this, and since version 8 it can write a complete login for you.

### Cookies and the session

```ruby
session[:cart_id] = cart.id
session.delete(:cart_id)
reset_session

cookies[:theme] = "dark"               # visitor can read and change it
cookies.signed[:visit_id] = visit.id   # can read it, cannot change it
cookies.encrypted[:hint] = "a"         # can do neither
cookies.signed.permanent[:session_id] = {
  value: record.id, httponly: true, same_site: :lax
}
```

By default, the whole session is stored in an encrypted cookie. So it is limited to about 4 KB, and the server cannot end it from its side. Store ids in it, not objects. If you must be able to log somebody out everywhere, keep a table of sessions and put only its id into the cookie.

### Passwords

```ruby
class User < ApplicationRecord
  has_secure_password
  normalizes :email, with: ->(email) { email.strip.downcase }
  has_many :sessions, dependent: :destroy
end

user = User.authenticate_by(email: params[:email], password: params[:password])
```

`has_secure_password` needs the gem `bcrypt` and a column `password_digest`. It stores a slow, salted hash, adds validations, and compares safely. `authenticate_by` takes about the same time whether the email exists or not, so attackers cannot find out which addresses have an account.

### The generator

`bin/rails generate authentication` creates the models `User` and `Session`, a controller for login, the password reset by mail and a **concern** named `Authentication` for the controllers. You own the code, so read it. Its core looks like this:

```ruby
module Authentication
  extend ActiveSupport::Concern

  included do
    before_action :require_authentication
  end

  class_methods do
    def allow_unauthenticated_access(**options)
      skip_before_action :require_authentication, **options
    end
  end

  private

  def require_authentication
    Current.session ||= Session.find_by(id: cookies.signed[:session_id])
    redirect_to new_session_path unless Current.session
  end
end

class Current < ActiveSupport::CurrentAttributes
  attribute :session
  delegate :user, to: :session, allow_nil: true
end
```

The check is on for **every** controller, and a public page must say so with `allow_unauthenticated_access`. This direction is important. If you had to switch the check on for each controller, one forgotten line would open a page.

`Current` holds values for one request, and Rails clears it afterwards. Use it for the user and the request id, and not as a general place for data. In jobs, `Current` is empty, so pass what the job needs.

The gem **Devise** is the older, large solution that you will meet in many projects. It offers confirmation, locking and more, and it takes some time to learn how to change it.

### Protect the login

```ruby
class SessionsController < ApplicationController
  allow_unauthenticated_access only: %i[new create]
  rate_limit to: 10, within: 3.minutes, only: :create,
             with: -> { redirect_to new_session_path, alert: "Try again later." }

  def create
    if (user = User.authenticate_by(params.permit(:email, :password)))
      start_new_session_for user
      redirect_to root_path
    else
      redirect_to new_session_path, alert: "Wrong email or password."
    end
  end
end
```

Give one message for both mistakes. Create a new session at login, and end all other sessions when the password changes.

### Concerns

A **concern** is a module with `ActiveSupport::Concern`. The block `included` runs in the class that includes it, and `class_methods` adds class methods. In plain Ruby you would write the hook `included` for that. Concerns are fine for one clear ability, such as authentication or "can be archived". They are bad as a place to cut a large model into pieces that all depend on each other.

### Exercise

The application needs "log out on all devices". The table `sessions` has `user_id`, and the cookie holds the id of the session. Write the controller action.

### Solution

```ruby
class DevicesController < ApplicationController
  def destroy
    Current.user.sessions.destroy_all
    cookies.delete(:session_id)
    redirect_to new_session_path, status: :see_other,
                                  notice: "Logged out everywhere"
  end
end
```

All devices still have their cookies, but the ids lead to no row any more, so the next request of each goes to the login page. With a session that lives only in the cookie, this would not be possible.

### Key points

- The default session is an encrypted cookie. A table of sessions lets the server end them.
- `has_secure_password` and `authenticate_by` handle passwords safely.
- Require the login everywhere and open single pages on purpose.
- `Current` is for data of one request, and it is empty in jobs.

### Questions

Question: Where does Rails keep the session by default, and what follows from that?
Answer: In an encrypted cookie in the browser. So it needs no storage on the server and works with many servers, but it holds only about 4 KB, and the server cannot end a single session unless it keeps its own list.

Question: Why require authentication in ApplicationController and not in each controller?
Answer: With the check on by default, a new controller is protected without any work, and public pages are listed on purpose. With the opposite, one forgotten line makes a page public, and nobody notices.

Question: What does CurrentAttributes do, and where does it not help?
Answer: It stores values for the current request, such as the user, reachable from anywhere, and clears them after the request. In jobs and console sessions nothing sets them, so pass the values as arguments there.

## Control what each user may do
A logged-in user opens `/invoices/17`, changes the number to 18 and sees the invoice of a stranger. No password was broken. The code simply never asked whether this user may see this row. This is one of the most common holes in web applications, and Rails does not close it for you.

### Start from the owner

The simplest protection is to load everything through the current user:

```ruby
class InvoicesController < ApplicationController
  def index
    @invoices = Current.user.invoices.order(created_at: :desc)
  end

  def show
    @invoice = Current.user.invoices.find(params[:id])
  end
end
```

For a foreign id, the query finds nothing, `find` raises `RecordNotFound`, and the visitor gets a 404. The page does not even reveal that the invoice exists. Search your project for `Model.find(params[:id])`. Each place is a question: may everybody see this?

### Policies

When rules get richer, for example "an editor may change it, but only the owner may delete it", put them into one place. A **policy** is a plain class. The gem **Pundit** gives it a standard form:

```ruby
class DocumentPolicy < ApplicationPolicy
  def update? = record.editors.include?(user) || owner?
  def destroy? = owner? && !record.locked?

  class Scope < ApplicationPolicy::Scope
    def resolve = scope.where(team_id: user.team_ids)
  end

  private

  def owner? = record.owner_id == user.id
end

class DocumentsController < ApplicationController
  include Pundit::Authorization
  after_action :verify_authorized, except: :index

  def index
    @documents = policy_scope(Document)
  end

  def update
    @document = Document.find(params[:id])
    authorize @document
    # ...
  end
end
```

`authorize` takes the policy that fits the class and the method that fits the action, and raises an error if the answer is no. `verify_authorized` raises in development and tests if an action forgot to ask. The `Scope` limits lists. In views, `policy(@document).destroy?` decides whether to show the button. The gem **CanCanCan** solves the same task with one central class of abilities.

The policy is plain Ruby, so you can test it without a request. The same idea works without any gem:

```ruby
User = Data.define(:id)
Document = Data.define(:owner_id, :editor_ids, :locked)

class DocumentPolicy
  def initialize(user, document) = (@user, @document = user, document)

  def update? = owner? || @document.editor_ids.include?(@user.id)
  def destroy? = owner? && !@document.locked

  private

  def owner? = @document.owner_id == @user.id
end

document = Document.new(owner_id: 1, editor_ids: [2], locked: false)
[1, 2, 3].each do |id|
  policy = DocumentPolicy.new(User.new(id), document)
  puts "user #{id}: update #{policy.update?}, destroy #{policy.destroy?}"
end
```

Output:
```text
user 1: update true, destroy true
user 2: update true, destroy false
user 3: update false, destroy false
```

### Where the checks are forgotten

- **Ids in the body.** `project_id` in a form can point to a foreign project. Load it through the user: `Current.user.projects.find(params[:project_id])`.
- **Nested resources.** For `/projects/3/tasks/9`, load the task through the project, `@project.tasks.find(params[:id])`.
- **Other doors.** Exports, downloads, live channels, API endpoints and admin pages need the same rules.
- **Fields.** A user may change the document, but not its owner. Limit the permitted parameters by role.

### Several companies in one application

If each company sees only its own data, every table has an `account_id`, and every query starts at `Current.account`. Do not solve this with `default_scope`. It is easy to switch off by accident and hard to notice in jobs. Put `account_id` into the unique indexes too, and write tests that try to cross the border.

### Exercise

Find the hole and fix it. `CommentsController#destroy` contains `Comment.find(params[:id]).destroy!`, and the view shows the delete link only to the author. Authors may delete their own comments, and the owner of the post may delete every comment on it.

### Solution

Anyone who is logged in can send the DELETE request for any id. Hiding the link protects nothing.

```ruby
def destroy
  comment = Comment.find(params[:id])
  allowed = [comment.user_id, comment.post.user_id].include?(Current.user.id)
  raise ActiveRecord::RecordNotFound unless allowed

  comment.destroy!
  redirect_to comment.post, status: :see_other
end
```

The rule now stands on the server. As soon as a second place needs it, move it into a policy.

### Key points

- Loading through the owner, `Current.user.invoices.find(id)`, is the simplest check.
- Policies keep rules in one place, and scopes limit lists.
- Hiding a button is comfort, not protection.
- Ids in the body and nested routes need checks too.

### Questions

Question: What is the difference between authentication and authorization?
Answer: Authentication finds out who the user is, for example with a password. Authorization decides what this user may do, for example whether this invoice is theirs. A login alone says nothing about rights on a single row.

Question: Why is Current.user.invoices.find(params[:id]) better than Invoice.find(params[:id])?
Answer: The first searches only among the invoices of the user, so a foreign id gives a 404. The second loads any invoice, and one forgotten check after it shows the data of others.

Question: How do you make sure that no action forgets its permission check?
Answer: Use an after_action such as verify_authorized, which raises an error when no check was made, and write tests with a user who must be refused. Loading records through the owner makes forgetting harder in the first place.

## Query related data without N+1
A page with 30 posts shows author and tags. In development it feels fast. In production it needs 61 queries and two seconds. This is the classic performance problem of Rails applications, and it is asked in nearly every interview.

### See the problem

```ruby
class Database
  @queries = 0
  class << self
    attr_accessor :queries

    def run(result)
      self.queries += 1
      result
    end
  end
end

posts = Database.run([[1, 7], [2, 8], [3, 7]])
names = { 7 => "Mina", 8 => "Omar" }

posts.each { |_id, author_id| Database.run(names[author_id]) }
puts "lazy: #{Database.queries} queries"

Database.queries = 0
posts = Database.run([[1, 7], [2, 8], [3, 7]])
authors = Database.run(names.slice(*posts.map(&:last).uniq))
puts posts.map { |_id, author_id| authors[author_id] }.inspect
puts "preloaded: #{Database.queries} queries"
```

Output:
```text
lazy: 4 queries
["Mina", "Omar", "Mina"]
preloaded: 2 queries
```

The first way asks once for the list and once for **each** row: N+1 queries. The second collects the ids and loads all authors in one query. With 30 rows the difference is 31 to 2.

### includes, preload, eager_load, joins

```ruby
posts = Post.includes(:author, :tags)
            .where(published: true)
            .order(created_at: :desc)
            .limit(30)
```

| Method | What it does | Use it when |
|---|---|---|
| `preload` | one extra query per association | you show the related data |
| `eager_load` | one query with LEFT OUTER JOIN | you show it and also filter by it |
| `includes` | chooses `preload`, or a join if the conditions need it | the usual choice |
| `joins` | INNER JOIN, loads **no** related objects | you only filter or sort by it |

`joins(:author)` and then `post.author.name` in a loop is N+1 again. The join was used only for the condition.

Nested data: `includes(comments: :author)`. Conditions on the included table need its name: `includes(:author).where(authors: { country: "NO" })`. If the condition is a text, add `.references(:authors)`.

### Ways to lose the preloaded data

- `post.comments.where(spam: false)` and `post.comments.order(...)` send a new query. Filter the loaded records in Ruby, or define an association with the condition: `has_many :visible_comments, -> { where(spam: false) }, class_name: "Comment"`.
- `post.comments.count` always asks the database. `size` uses loaded records.
- For "the last comment of each post", preloading loads **all** comments. Use a separate query, or store the id of the last comment on the post.

### Counts

A **counter cache** keeps the number in the parent: `belongs_to :post, counter_cache: true` and a column `comments_count`. Then `post.comments.size` needs no query. Methods that skip callbacks, such as `delete_all`, do not update it, and `Post.reset_counters(id, :comments)` repairs it.

### Let Rails complain

```ruby
# config/environments/development.rb and test.rb
config.active_record.strict_loading_by_default = true
config.active_record.strict_loading_mode = :n_plus_one_only
```

With **strict loading**, Rails raises an error when code loads an association lazily. The mode limits this to cases that look like N+1. For one query, write `Post.strict_loading`. The gem `bullet` warns about missing and about useless preloading. And read the log: twenty similar lines after one another are the sign.

### Indexes

One query can be slow too. `Post.where(published: true).order(:created_at).explain` shows how the database works. If it reads the whole table, an index on `[:published, :created_at]` helps. Every foreign key needs an index, which `t.references` adds for you.

### Exercise

A page lists 50 orders with the name of the customer and the number of lines. The code uses `Order.limit(50)`, `order.customer.name` and `order.lines.count`. How many queries run, and what do you change?

### Solution

One for the orders, 50 for customers and 50 for counts: 101. With `Order.includes(:customer).limit(50)` and a counter cache for the lines, used through `order.lines.size`, two remain. Without the extra column, get all counts with one more query:

```ruby
@orders = Order.includes(:customer).limit(50).load
@line_counts = Line.where(order_id: @orders.map(&:id)).group(:order_id).count
```

In the view, `@line_counts.fetch(order.id, 0)` gives the number. `fetch` with 0 is needed, because orders without lines do not appear in the hash.

### Key points

- N+1 means one query for the list and one more for every row.
- `includes` loads associations, and `joins` only filters.
- `where`, `order` and `count` on a loaded association send a new query.
- Strict loading turns lazy loading into an error, so tests find it.

### Questions

Question: You used joins to get the authors, but the log still shows one author query per post. Why?
Answer: joins adds the table to the SQL so you can filter by it, but it does not load the author objects. Use includes or preload to load them for all posts at once.

Question: What is the difference between preload and eager_load?
Answer: preload runs a separate query for each association, with the ids of the parents. eager_load builds one query with a LEFT OUTER JOIN, so you can use the joined table in conditions, but rows are repeated and wide results can be slow. includes chooses between them.

Question: You preload comments, but the page still runs a query per post for post.comments.where(spam: false).first. Why?
Answer: Calling where on an association builds a new query and ignores the loaded records. Filter in Ruby with find, or define a separate association with this condition and preload that one.

## Transactions, callbacks and service objects
Placing an order creates an order, writes its lines, lowers the stock, empties the cart and sends a mail. If the third step fails, the first two must not remain. And the code for all this must live somewhere. This lesson covers both questions.

### Transactions

```ruby
class PlaceOrder
  class OutOfStock < StandardError; end

  def call(cart)
    order = Order.transaction do
      order = Order.create!(user: cart.user, total_cents: cart.total_cents)
      cart.items.each do |item|
        changed = Product.where(id: item.product_id, stock: item.count..)
                         .update_all(["stock = stock - ?", item.count])
        raise OutOfStock, item.product.name if changed.zero?

        order.lines.create!(product: item.product, count: item.count)
      end
      cart.destroy!
      order
    end
    ReceiptJob.perform_later(order)
    order
  end
end
```

A **transaction** makes all writes count, or none. It rolls back when an **exception** leaves the block. So use `create!` and `save!` inside. Plain `save` only returns false, the block goes on, and half of the data is committed. `raise ActiveRecord::Rollback` rolls back without passing an error to the caller.

The condition `stock: item.count..` is part of the update. If you read the stock first and write it later, two customers can buy the last item.

### Locks

When you must read, decide in Ruby and then write, lock the row:

```ruby
account.with_lock do
  raise "Not enough money" if account.balance < 500

  account.update!(balance: account.balance - 500)
end
```

`with_lock` opens a transaction, reads the row again with `SELECT ... FOR UPDATE`, and makes others wait. This is **pessimistic locking**. **Optimistic locking** needs a column `lock_version`. Rails then notices at the save that somebody else has changed the row, and raises `StaleObjectError`. It fits forms that are open for minutes, because nobody has to wait.

### After the commit

A rollback cannot take back a mail or a job. And a worker can be so fast that it looks for the order before it is committed. So start such work after the block, as above, or in `after_commit`. Whether Rails itself delays jobs until the commit depends on the version and the settings, so check yours and do not assume it. For your own code, `ActiveRecord.after_all_transactions_commit { ... }` runs a block when no transaction is open any more.

### Callbacks

A model can react to its own changes: `before_validation`, `before_save`, `after_create`, `after_commit` and others.

```ruby
class Article < ApplicationRecord
  before_validation :set_slug, on: :create
  after_update_commit :clear_page_cache, if: :saved_change_to_title?

  private

  def set_slug = self.slug ||= title.to_s.parameterize
end
```

Callbacks suit changes to the **same record**, such as the slug here. They become a problem when they send mails or change other models. Then an import or a test that creates an article also sends mail, and nobody sees why. `throw :abort` in a `before_` callback stops the save. Remember that `update_all` and `insert_all` run no callbacks.

### Where to put business logic

| Place | What belongs there |
|---|---|
| controller | read the request, call one thing, answer |
| model | associations, validations, scopes, questions about itself |
| service object | a business step that touches several models |
| job | the same step, started later |

A **service object** is a plain Ruby class with one public method, such as `PlaceOrder` above. It can be called from a controller, a job and the console, and it is easy to test. Name it after the action. Do not create a service for a single `update`. And do not let every service return something different: agree on one way, for example return the record and raise a named error on failure.

### Exercise

Two administrators click "Approve" for the same refund at the same moment, and the money is sent twice. The code is `return if refund.approved?; refund.update!(approved: true); Bank.send_money(refund)`. Fix it.

### Solution

```ruby
class ApproveRefund
  def call(refund)
    changed = Refund.where(id: refund.id, approved: false)
                    .update_all(approved: true, approved_at: Time.current)
    return false if changed.zero?

    SendRefundJob.perform_later(refund)
    true
  end
end
```

The database changes the row only if it is not approved yet. So exactly one of the two requests gets 1 as the result, and only that one starts the payment. The job must also be safe to repeat, for example with the id of the refund as an idempotency key for the bank.

### Key points

- A transaction rolls back on exceptions, so use the methods with `!` inside.
- Put the condition into the update, or lock the row with `with_lock`.
- Start mails and jobs after the commit.
- Use callbacks for the record itself, and service objects for steps over several models.

### Questions

Question: Why should a job that uses a new record be started after the transaction commits?
Answer: A worker can start before the commit and fail to find the record, or the transaction can roll back while the job still runs. After the commit, the data is certain and visible.

Question: A save inside a transaction fails its validation, but the other changes are still stored. Why?
Answer: save returns false and raises nothing, and a transaction rolls back only when an exception leaves the block. Use save! or create!, or raise ActiveRecord::Rollback yourself.

Question: What is the difference between optimistic and pessimistic locking?
Answer: Pessimistic locking locks the row in the database, so others wait until the transaction ends. Optimistic locking does not block. It compares a version number when saving and raises an error if somebody else was faster. The second fits long edits by people.

Question: Why do many teams avoid callbacks that send mail?
Answer: The mail goes out on every save that fits, also in imports, tests and the console, and the reader of the calling code does not see it. A service object or an explicit job call shows the step and can be left out.
