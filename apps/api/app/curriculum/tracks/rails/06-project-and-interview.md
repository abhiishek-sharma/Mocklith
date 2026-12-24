---
title: Project and interview preparation
level: advanced
---

## Project: a waiting list for events
You will build the core of an application for events with a limited number of seats. People sign up. When an event is full, they go on a waiting list. If somebody cancels, the first person on the list moves up and gets a mail. This small task contains a race, a transaction, a job and a permission check, and it is close to what companies give as homework.

### Step 1: tables

```ruby
class CreateEventsAndSignups < ActiveRecord::Migration[8.0]
  def change
    create_table :events do |t|
      t.references :organizer, null: false, foreign_key: { to_table: :users }
      t.string :title, null: false
      t.integer :seats, null: false
      t.datetime :starts_at, null: false
      t.timestamps
      t.check_constraint "seats > 0", name: "seats_positive"
    end

    create_table :signups do |t|
      t.references :event, null: false, foreign_key: true
      t.references :user, null: false, foreign_key: true
      t.integer :status, null: false, default: 0
      t.timestamps
      t.index [:event_id, :user_id], unique: true
    end
  end
end
```

The unique index makes a double sign-up impossible, also when somebody clicks twice.

### Step 2: models

```ruby
class Event < ApplicationRecord
  belongs_to :organizer, class_name: "User"
  has_many :signups, dependent: :destroy

  validates :title, presence: true
  validates :seats, numericality: { only_integer: true, greater_than: 0 }

  def free_seats = seats - signups.confirmed.count
end

class Signup < ApplicationRecord
  belongs_to :event
  belongs_to :user
  enum :status, { waiting: 0, confirmed: 1 }

  scope :in_order, -> { order(:created_at, :id) }
end
```

`in_order` uses the id as a second field, because two rows can have the same time.

### Step 3: sign up

The danger is the last seat. Two requests count at the same moment, both see one free seat, and both confirm. So lock the event while you decide:

```ruby
class JoinEvent
  def call(event, user)
    event.with_lock do
      signup = event.signups.find_or_initialize_by(user: user)
      return signup if signup.persisted?

      signup.status = event.free_seats.positive? ? :confirmed : :waiting
      signup.save!
      signup
    end
  end
end
```

`with_lock` opens a transaction and locks the row of the event. A second request for the same event waits. Other events are not affected. `return` inside the block leaves the method and commits the transaction in current Rails versions. Here nothing was written, so it does no harm, but remember that `return` is no rollback.

### Step 4: cancel and move up

```ruby
class LeaveEvent
  def call(signup)
    event = signup.event
    promoted = nil
    event.with_lock do
      signup.destroy!
      if event.free_seats.positive?
        promoted = event.signups.waiting.in_order.first
        promoted&.confirmed!
      end
    end
    PromotionMailer.moved_up(promoted).deliver_later if promoted
    promoted
  end
end
```

The mail is queued after the lock is released and the transaction is done. If the person who leaves was only waiting, there may be no free seat, and the check handles that.

You can try the rules in plain Ruby before you touch Rails:

```ruby
class SeatList
  attr_reader :confirmed, :waiting

  def initialize(seats) = (@seats, @confirmed, @waiting = seats, [], [])

  def join(name)
    return if (@confirmed + @waiting).include?(name)

    (@confirmed.length < @seats ? @confirmed : @waiting) << name
  end

  def leave(name)
    @waiting.delete(name)
    return unless @confirmed.delete(name) && @waiting.any?

    @waiting.shift.tap { |next_name| @confirmed << next_name }
  end
end

list = SeatList.new(2)
%w[Mina Omar Ben Asha Mina].each { |name| list.join(name) }
puts list.confirmed.inspect, list.waiting.inspect
puts "moved up: #{list.leave("Mina")}"
puts list.leave("Asha").inspect, list.confirmed.inspect
```

Output:
```text
["Mina", "Omar"]
["Ben", "Asha"]
moved up: Ben
nil
["Omar", "Ben"]
```

### Step 5: controller

```ruby
class SignupsController < ApplicationController
  def create
    event = Event.find(params[:event_id])
    signup = JoinEvent.new.call(event, Current.user)
    notice = signup.confirmed? ? "You have a seat." : "You are on the waiting list."
    redirect_to event, notice: notice
  end

  def destroy
    signup = Current.user.signups.find(params[:id])
    LeaveEvent.new.call(signup)
    redirect_to signup.event, status: :see_other, notice: "Cancelled"
  end
end
```

The signup is loaded through the current user, so nobody can cancel for others.

### Step 6: tests

```ruby
class LeaveEventTest < ActiveSupport::TestCase
  include ActionMailer::TestHelper

  test "the first in the waiting list moves up and gets a mail" do
    event = events(:small)   # one seat
    first, second, third = users(:mina, :omar, :ben)
    [first, second, third].each { |user| JoinEvent.new.call(event, user) }

    assert_enqueued_emails 1 do
      LeaveEvent.new.call(event.signups.find_by!(user: first))
    end

    assert event.signups.find_by!(user: second).confirmed?
    assert event.signups.find_by!(user: third).waiting?
  end
end
```

Add tests for a double sign-up, for leaving from the waiting list, and for a user who tries to cancel the sign-up of another.

### Exercise

The organizer raises the number of seats from 20 to 25. What must happen, and where do you put the code?

### Solution

```ruby
class ChangeSeats
  def call(event, seats)
    promoted = []
    event.with_lock do
      event.update!(seats: seats)
      free = [event.free_seats, 0].max
      promoted = event.signups.waiting.in_order.limit(free).to_a
      promoted.each(&:confirmed!)
    end
    promoted.each { |signup| PromotionMailer.moved_up(signup).deliver_later }
  end
end
```

It is a business step over several records, so it is a service object. It uses the same lock as the other two, so it cannot collide with them. If the number goes **down** below the confirmed people, `free` is 0 and nobody moves. Whether that should be allowed at all is a question for the customer, and asking it makes a good impression.

### Key points

- Put a unique index behind "only once".
- Lock the parent row when a decision depends on a count.
- Queue mails after the lock and the transaction.
- Load records through the current user.

### Questions

Question: Why is a check of free seats followed by a create not enough?
Answer: Two requests can count at the same time, both see the last seat, and both create a confirmed row. The check and the write must be one unit that others wait for, for example with a lock on the event.

Question: Why lock the event and not the signups?
Answer: The row that would cause the problem does not exist yet, so it cannot be locked. The event exists, and all requests that change its seats go through it, so they run one after another.

Question: What would you test in this project?
Answer: Full event leads to the waiting list, leaving moves up the right person and queues one mail, signing up twice gives one row, leaving from the waiting list moves nobody, and a user cannot cancel for somebody else.

## Rails interview questions and traps
Interviewers often show a few lines of Rails code and ask what is wrong. They want to hear the reason and the effect in production, not only the corrected line. Go through these examples as if you were in the room.

### What is wrong here?

```ruby
def index
  @posts = Post.all.select { |post| post.published }.first(10)
end
```

`select` with a block loads all posts and filters in Ruby. Correct: `Post.where(published: true).limit(10)`. Note the double meaning: `select(:id, :title)` without a block chooses columns in SQL.

```ruby
after_save :update_search

def update_search
  update(indexed_at: Time.current)
end
```

`update` saves again, which calls `after_save` again, without an end. Use `update_column`, set the value in `before_save`, or start a job in `after_commit`.

```ruby
Order.transaction do
  order.save
  Payment.create(order: order, amount: order.total)
end
```

Neither method raises, so if the payment is not valid, the order is stored without it. Use `save!` and `create!`.

```ruby
@user = User.find_by(email: params[:email])
redirect_to admin_path if @user.admin?
```

`find_by` can return nil, and then the page fails with "undefined method 'admin?' for nil". Decide what a missing user means.

### Dates and time zones

`Time.now` and `Date.today` use the zone of the **server**. `Time.current` and `Date.current` use the zone in `config.time_zone`. Rails stores times in UTC. A report for "today" that uses `Date.today` is wrong for some hours every day if the server runs in UTC and the users live elsewhere. Always use the `current` forms.

### blank, present and presence

This is what the helpers of Rails do, written in plain Ruby:

```ruby
def blank?(value)
  return value.match?(/\A\s*\z/) if value.is_a?(String)

  value.respond_to?(:empty?) ? value.empty? : !value
end

puts [nil, "", "  ", [], false, 0, "a"].map { |v| blank?(v) }.inspect
```

Output:
```text
[true, true, true, true, true, false, false]
```

`false.blank?` is **true**. So `validates :active, presence: true` refuses false. For a boolean, write `inclusion: { in: [true, false] }`. `value.presence` gives the value, or nil if it is blank, as in `params[:name].presence || "guest"`.

### Short questions

| Question | Short answer |
|---|---|
| `includes` or `joins`? | loads the related records, or only filters |
| `find_each` or `each`? | in batches of 1,000, or everything at once |
| `update_columns` or `update`? | skips validations and callbacks, or runs them |
| `redirect_to` or `render`? | a new request, or a page in this one |
| `resources` or `resource`? | many with ids, or a single one without |
| `_path` or `_url`? | without or with the host. Mails need `_url` |
| `after_save` or `after_commit`? | inside or after the transaction |
| `has_many through` or `has_and_belongs_to_many`? | with or without its own model |
| `delete` or `destroy`? | only SQL, or with callbacks and dependents |
| `Current` or `session`? | for this request, or for this visitor over many requests |
| `try` or `&.`? | also ignores missing methods, or only nil. Prefer `&.` |

### Questions about judgment

**"Fat models or service objects?"** A model with associations, validations and scopes is good. Steps that touch several models, send mail or call services belong in a class of their own. Do not promise that one pattern fits everything.

**"When is Rails the wrong choice?"** When a program is mostly calculation, when it holds very many open connections with little logic, or when the front end is the product and the server only passes data on. Most business applications are none of these.

**"One large application or many services?"** Start with one, cut into clear modules. Several services cost network errors, more deployments and data that is spread out. Split when teams block each other or when one part has very different needs.

### Exercise

Explain what is wrong with this scope and correct it: `scope :recent, -> { where("created_at > ?", 1.week.ago) if Setting.show_recent? }`. And what is wrong with `scope :new_ones, where("created_at > ?", 1.week.ago)`?

### Solution

If the condition is false, the lambda returns nil. A scope then returns **all** records and does not break the chain. So the first one shows everything when the setting is off, which may surprise you. Say it openly in the caller. The second has no lambda. In old versions, the time was calculated once when the class was loaded, so "one week ago" became older every day. Current versions refuse it with an error. A scope always needs a lambda.

### Key points

- Look for work that is done in Ruby although the database could do it.
- Methods without `!` in a transaction are a warning sign.
- `Time.current` and `Date.current` follow the application's time zone.
- `false.blank?` is true, so presence is wrong for booleans.

### Questions

Question: What is the difference between Date.today and Date.current in Rails?
Answer: Date.today uses the time zone of the server's system. Date.current uses the zone configured in Rails. If they differ, the two give different days for some hours, so use Date.current.

Question: Why does validates :active, presence: true not work for a boolean?
Answer: presence calls blank?, and false counts as blank, so the value false is refused. Use inclusion with true and false, together with null: false in the database.

Question: An after_save callback calls update on the same record. What happens?
Answer: update saves again and starts the callback again, which leads to an endless loop, unless a condition stops it. Set the value in before_save, or write it with update_column, which runs no callbacks.

## Rails interview scenarios
The last round is often a conversation about real situations. Nobody expects a perfect answer at once. They listen to how you order your thoughts. Use this path: understand the effect, name likely causes, check the cheapest first, repair, then prevent.

### The product page became slow

Ask first: since when, for all products or some, and what was released? Then open the monitoring and look at the parts of the time. If the database takes most of it, count the queries. Many similar ones mean N+1, perhaps from a new line in a partial. One slow query means a missing index or a table that has grown. If the views take the time, look at fragments that are no longer cached. If the time goes to an outside service, give it a timeout and move it out of the request.

Repair in the order of speed: roll back if a release is the cause, then fix it properly. To prevent it, switch on strict loading in tests, and add an alarm for the slowest five percent.

### Emails go out twice

A customer received two receipts. Possible reasons: the job ran twice, because a worker was stopped after sending and before finishing. Or the button was pressed twice and created two orders. Or a callback sends the mail at each save. Check the logs for the job id and the order id. If the job id is the same, it was a repeated run, so guard the job with a flag or a unique row. If there are two orders, add an idempotency key to the form or a unique index. If it is a callback, move the sending into the service object that places the order.

### Design: export of large reports

"Users want to export up to a million rows as CSV." Do not build it in the request. The click creates an `Export` with the status `pending` and starts a job. The job reads with `find_each`, writes to a temporary file, attaches it with Active Storage and sets `done`. The page shows the state, updated with a Turbo Stream, and the user gets a mail with a link to a page that checks the permission. Give the job its own queue, so that exports do not block mails. Delete old exports with a nightly task. Say which numbers would change the design: for a few hundred rows, a direct download is enough.

### Design: rights for teams

"Users belong to teams. Some may read projects, some may edit them." Put the role on `Membership`. Load projects through the teams of the user. Write a policy with `show?` and `update?` that looks at the role, and a scope for lists. Mention the tests: a member of another team, a reader who tries to edit, and somebody whose membership has ended. Mention that the check must also hold for exports, the API and live streams.

### A deployment broke the site

"Since the release, some requests fail with an unknown column." During a deployment, old and new processes run at the same time. If the migration removed a column, old processes still name it in their writes, because they read the list of columns at the start. At once: restart or replace all processes, also those for jobs. For the future: first ignore the column in one release, and drop it in the next. A linter for migrations can enforce that.

### Talk about your own project

Prepare a story of two minutes: the problem, your part, a decision with its alternatives, a difficulty and the result with a number. Interviewers often ask "what would you do differently?". Have an honest answer, such as "I would have put the rule into the database at the start, since we later had duplicates."

### Exercise

Answer aloud: "Our application has 200 models, and tests take 40 minutes. Developers are slow. Where do you start?"

### Solution

I would measure before I judge. Which tests take the longest, and what do developers wait for most? For the tests: run them on several machines in parallel, find the slowest twenty, replace system tests by request tests where no browser is needed, and make factories create fewer records. That often halves the time in a week or two. For the code: look at which files change together and which ones cause errors, and draw borders between modules there, step by step. I would not start with microservices or a rewrite. I would report the time of the test run every week, so everybody sees whether it helps.

### Key points

- Understand the effect first, then check the cheapest cause.
- Roll back first when a release caused the problem, and repair afterwards.
- Long work gets a record with a state, a job and a notification.
- Say which facts would change your answer.

### Questions

Question: How would you build an export of a million rows?
Answer: Create an export record and start a job. The job reads in batches, writes a file, attaches it to the record and informs the user. The download page checks the permission. The job has its own queue, and old files are deleted by a scheduled task.

Question: After a migration that drops a column, some requests fail. Why?
Answer: Processes with the old code still run and remember the column, so their queries name it. Ignore the column in one release and drop it in the next. For now, restart all web and job processes.

Question: How do you speed up a test suite that takes 40 minutes?
Answer: Measure the slowest tests, run in parallel on several machines, replace browser tests by request tests where possible, create fewer records per test, and use fixtures for common data. Keep a few browser tests for the main paths.
