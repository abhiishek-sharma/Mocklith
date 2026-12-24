---
title: Active Record basics
level: basic
---

## Migrations describe the tables
A new feature needs a new column. Your colleague needs it too, and so do the test database and the server. If each person changes the table by hand, the databases soon differ. A **migration** is a small Ruby file with one change. It is committed with the code and runs once on every database.

```bash
bin/rails generate migration CreateBooks title:string author:references
bin/rails db:migrate
```

```ruby
class CreateBooks < ActiveRecord::Migration[8.0]
  def change
    create_table :books do |t|
      t.string :title, null: false
      t.string :isbn, null: false
      t.integer :pages, null: false, default: 0
      t.references :author, null: false, foreign_key: true
      t.datetime :published_at
      t.timestamps
    end
    add_index :books, :isbn, unique: true
  end
end
```

- The number in brackets is the Rails version for which the file was written. It keeps old migrations working after an upgrade.
- `create_table` adds the primary key `id` on its own.
- `t.references :author` adds the column `author_id` with an index. `foreign_key: true` lets the database refuse an id that does not exist.
- `null: false` forbids empty values, and `unique: true` forbids duplicates.
- `t.timestamps` adds `created_at` and `updated_at`, which Rails fills.

Rails keeps the numbers of all migrations that have run in the table `schema_migrations`. After each run it writes the present state to `db/schema.rb`. Commit this file. A new database is built from it with `bin/rails db:prepare`, which is faster than running every old migration.

### Going back

The method `change` can be undone automatically for most commands: `bin/rails db:rollback` reverses the last migration. For something that Rails cannot reverse, write `up` and `down`, or use `reversible`. `remove_column` can be reversed only if you also give the type.

| Command | Does |
|---|---|
| `db:migrate` | run what is new |
| `db:migrate:status` | list what has run |
| `db:rollback STEP=2` | undo the last two |
| `db:prepare` | create the database if needed, then load or migrate |
| `db:seed` | run `db/seeds.rb` |
| `db:reset` | delete, create, load the schema and seed. Development only |

### Rules for a team

**Do not edit a migration that has run anywhere else.** Other databases have marked it as done and will not run it again. Write a new one.

**Do not use your models inside a migration.** The class `Book` will change, and next year the old migration would fail or do something else. For a data change, use SQL with `execute`, or a small task that you run once.

**Think about the running application.** During a deployment, old code runs with the new table. So add a column in one release and use it in the next. To remove a column, first tell the model to ignore it, `self.ignored_columns += ["pages"]`, deploy, and then drop it. The reason is that running processes remember the list of columns and would try to write the missing one.

**Large tables need care.** On PostgreSQL, a normal index blocks writes while it is built. Build it without the lock:

```ruby
class AddIndexToBooksPublishedAt < ActiveRecord::Migration[8.0]
  disable_ddl_transaction!

  def change
    add_index :books, :published_at, algorithm: :concurrently
  end
end
```

Such an index cannot be built inside a transaction, so the migration switches off the transaction that Rails normally puts around it. The gem `strong_migrations` warns about dangerous changes in development.

### Seeds

`db/seeds.rb` fills the database with data for a start. Make it safe to run again:

```ruby
["Fiction", "Science"].each do |name|
  Genre.find_or_create_by!(name: name)
end
```

### Exercise

Write a migration that adds a price in cents to `books`. It must not be empty, existing books get 0, and the database must refuse negative values.

### Solution

```ruby
class AddPriceCentsToBooks < ActiveRecord::Migration[8.0]
  def change
    add_column :books, :price_cents, :integer, null: false, default: 0
    add_check_constraint :books, "price_cents >= 0", name: "price_not_negative"
  end
end
```

The default fills the existing rows, so `null: false` is possible at once. The check constraint holds for every program that writes to the table, also for a console session.

### Key points

- Commit migrations and `db/schema.rb`, and never edit a migration that others have run.
- Put rules into the database: `null: false`, unique indexes, foreign keys, checks.
- Do not use application models in migrations.
- Change tables in steps that both old and new code can live with.

### Questions

Question: What is db/schema.rb for?
Answer: It describes the present state of the whole database and is written by Rails after migrations. New databases, such as those for tests, are loaded from it. It must be committed, and it is not edited by hand.

Question: Why should a migration not call Book.update_all or other model code?
Answer: The model changes over time, and its name, validations or defaults may differ when the migration runs on a new database later. Plain SQL or a separate one-time task does not depend on the later code.

Question: How do you remove a column without errors during the deployment?
Answer: First deploy a version that ignores the column with ignored_columns and no longer uses it. Then run the migration that drops it. Running processes keep a list of the columns, so dropping it first would make their writes fail.

## Read and write with Active Record
**Active Record** connects a class with a table. `Book` stands for the table `books`, one object for one row, and each column becomes a method. You write almost no code for that:

```ruby
class Book < ApplicationRecord
end

book = Book.new(title: "Sand", isbn: "111", author_id: 1)
book.persisted?          # false
book.save                # true, or false if it is not valid
Book.create!(title: "Rain", isbn: "112", author_id: 1)
book.update(pages: 200)
book.destroy
```

Methods with `!` raise an exception on failure. The forms without it return false. Use `save` when you handle the failure at once, as in a controller. Use `save!` everywhere else, or a failure passes unnoticed.

### Ask for rows

```ruby
Book.find(7)                              # raises RecordNotFound
Book.find_by(isbn: "111")                 # the first or nil
Book.where(author_id: 1).order(title: :desc).limit(10)
Book.where(pages: 100..300)
Book.where(author_id: [1, 2]).where.not(published_at: nil)
Book.where("pages > ?", 500)
Book.where(author_id: 1).or(Book.where(pages: 0))
Book.pluck(:id, :title)                   # arrays, no objects
Book.group(:author_id).count              # a hash
Book.where(pages: 0).exists?
```

Never put input into the text of a condition. `where("title = '#{params[:q]}'")` opens the door to SQL injection. Use the hash form or a `?`, and Rails passes the value safely. For `LIKE`, escape the special characters too: `where("title LIKE ?", "%#{Book.sanitize_sql_like(q)}%")`.

### Relations are lazy

`where` does not run a query. It returns a **relation**, an object that describes one. The query runs when you use the rows, for example with `each`, `to_a` or `first`. That is why you can chain conditions and build a query step by step:

```ruby
books = Book.order(:title)
books = books.where(author_id: params[:author_id]) if params[:author_id].present?
books = books.where(pages: ..200) if params[:short]
@books = books.limit(50)
```

This small class shows the idea in plain Ruby:

```ruby
class Relation
  include Enumerable

  def initialize(parts = []) = @parts = parts
  def where(text) = Relation.new(@parts + [text])
  def to_sql = "SELECT * FROM books WHERE #{@parts.join(" AND ")}"

  def each(&block)
    @rows ||= load_rows
    @rows.each(&block)
  end

  private

  def load_rows
    puts "running: #{to_sql}"
    ["Sand", "Rain"]
  end
end

books = Relation.new.where("pages > 100")
books = books.where("author_id = 1")
puts "nothing has run yet"
puts books.map(&:upcase).inspect
puts books.first
```

Output:
```text
nothing has run yet
running: SELECT * FROM books WHERE pages > 100 AND author_id = 1
["SAND", "RAIN"]
Sand
```

Every `where` returns a **new** relation, so the old one is not changed. The rows are remembered after the first use, so the second use sends no query. In the console, results appear at once, because the console prints them, and this uses the rows.

### count, size and length

| Method | Does |
|---|---|
| `count` | always asks the database with `COUNT(*)` |
| `length` | loads all rows and counts them in Ruby |
| `size` | counts loaded rows if they are there, otherwise asks the database |

Use `size` in most places. For a yes or no, `exists?` or `any?` is cheapest, since the database can stop at the first row.

### Scopes

A **scope** is a condition with a name:

```ruby
class Book < ApplicationRecord
  scope :published, -> { where(published_at: ..Time.current) }
  scope :longer_than, ->(pages) { where("pages > ?", pages) }
end

Book.published.longer_than(300).order(:title)
```

A scope always returns a relation, so chains never break. Avoid `default_scope`. It changes every query silently, also when you create records, and removing it later is painful.

### Many rows

`Book.all.each` loads the whole table. For scripts, use `Book.find_each { |book| ... }`, which loads 1,000 rows at a time by id. To change many rows with one statement, use `update_all`, `delete_all` or `insert_all`. They are fast because they **skip validations and callbacks**. Know that before you use them.

### Exercise

Write one query that returns the titles, as strings, of the ten longest books published in 2025.

### Solution

```ruby
Book.where(published_at: Time.zone.local(2025).all_year)
    .order(pages: :desc)
    .limit(10)
    .pluck(:title)
```

`all_year` gives a range of times in the time zone of the application. `pluck` asks only for the column `title` and builds no `Book` objects.

### Key points

- `save` returns false, and `save!` raises. Choose on purpose.
- A relation runs its query only when the rows are needed.
- Pass values with a hash or `?`, never inside the text.
- `update_all` and `insert_all` skip validations and callbacks.

### Questions

Question: What is the difference between find, find_by and where?
Answer: find takes an id and raises RecordNotFound if there is no row. find_by takes conditions and returns the first match or nil. where returns a relation, which may hold many rows or none and can be chained.

Question: When does Book.where(pages: 100) send its query?
Answer: Not at the call. It returns a relation, and the query runs when the rows are used, for example by each, to_a, first or in a view. So conditions can be added before without extra queries.

Question: What is the difference between count, length and size?
Answer: count always runs a COUNT query. length loads all records and counts them in memory. size uses the loaded records if there are any and otherwise runs a COUNT, so it is usually the best choice.

## Associations between models
An author has many books, a book has many reviews, and a book has many genres, while a genre has many books. An **association** describes such a connection once. After that, Ruby code reads like the sentence: `author.books`, `book.reviews.create(...)`.

```ruby
class Author < ApplicationRecord
  has_many :books, dependent: :restrict_with_error
end

class Book < ApplicationRecord
  belongs_to :author
  has_many :reviews, dependent: :destroy
  has_many :book_genres, dependent: :destroy
  has_many :genres, through: :book_genres
  has_one :cover
end

class BookGenre < ApplicationRecord
  belongs_to :book
  belongs_to :genre
end
```

**The model whose table holds the foreign key gets `belongs_to`.** Here `books` has the column `author_id`, so a book belongs to an author. The other side gets `has_many` or `has_one`.

`belongs_to` demands that the other record exists. A book without an author is not valid. If it may be missing, write `belongs_to :author, optional: true`.

### What you get

```ruby
author.books                          # a relation, loaded on first use
author.books.where(pages: 300..)      # a new query
author.books.create!(title: "Snow", isbn: "113")   # sets author_id
author.books << book                  # saves the change at once
book.author.name
book.author_id                        # no query needed
book.genre_ids = [1, 4]               # fits check boxes in a form
```

### What happens on deletion

| `dependent:` | When the parent is destroyed |
|---|---|
| `:destroy` | loads each child and destroys it, with callbacks |
| `:delete_all` | one DELETE without callbacks, fast |
| `:nullify` | sets the foreign key to null |
| `:restrict_with_error` | refuses while children exist |

Without the option, the children stay, and the foreign key in the database raises an error. That is better than lost rows. `destroy` runs callbacks and `dependent` rules, and `delete` runs neither.

### Many to many

For books and genres you need a table between them, with `book_id` and `genre_id`. `has_many :through` uses a full model for it, so you can add columns later, such as a position. `has_and_belongs_to_many` needs no model and allows no extra data. Most teams choose `through` from the start. Put a unique index on both columns together, or the same pair can be saved twice.

### Names that differ

```ruby
class Loan < ApplicationRecord
  belongs_to :borrower, class_name: "User"
  belongs_to :lender, class_name: "User"
end

class User < ApplicationRecord
  has_many :loans, foreign_key: :borrower_id, inverse_of: :borrower
end
```

Rails guesses the class from the name. If the name says a role, give the class. Without `foreign_key`, `User` would look for `user_id`. `inverse_of` tells Rails that both sides are the same connection, so the objects are shared and not loaded twice.

### Polymorphic associations

A comment may belong to a book or to an author. `belongs_to :commentable, polymorphic: true` stores the type and the id. The other side says `has_many :comments, as: :commentable`. It is flexible, but the database cannot check it with a foreign key, and joins are awkward. If there are only two kinds, two nullable foreign keys with a check constraint are often better.

### Joins and conditions

```ruby
Book.joins(:author).where(authors: { country: "NO" })
Book.where.missing(:reviews)                 # without any review
Book.left_joins(:reviews).group(:id).select("books.*, COUNT(reviews.id) AS total")
Book.joins(:reviews).distinct                # each book once
```

In `where`, use the **table** name, `authors`. In `joins`, use the name of the **association**, `:author`. A join with `has_many` returns a book once per review, so add `distinct`.

### Exercise

Members take part in projects and have a role in each. Write the models `Member`, `Project` and the one between them, and the code that adds member `m` to project `p` as "lead", but not twice.

### Solution

```ruby
class Membership < ApplicationRecord
  belongs_to :member
  belongs_to :project
  validates :member_id, uniqueness: { scope: :project_id }
end

class Member < ApplicationRecord
  has_many :memberships, dependent: :destroy
  has_many :projects, through: :memberships
end

class Project < ApplicationRecord
  has_many :memberships, dependent: :destroy
  has_many :members, through: :memberships
end

p.memberships.create_with(role: "lead").find_or_create_by!(member: m)
```

The role belongs to the connection, so it needs the model between them. A unique index on `[:member_id, :project_id]` gives the real safety, as the next lesson explains.

### Key points

- `belongs_to` stands on the side with the foreign key, and the other record is required by default.
- Prefer `has_many :through` to `has_and_belongs_to_many`.
- Choose `dependent` on purpose, and know that `delete` skips it.
- `joins` takes the association's name, and `where` takes the table's name.

### Questions

Question: How do you know which of two related models gets belongs_to?
Answer: The model whose table holds the foreign key gets belongs_to. If books has the column author_id, Book belongs to an author and Author has many books.

Question: What is the difference between destroy and delete?
Answer: destroy runs the callbacks and the dependent rules of the associations and then deletes the row. delete sends only the DELETE statement. It is faster but can leave related data behind, unless the database takes care of it.

Question: When do you use has_many :through instead of has_and_belongs_to_many?
Answer: Whenever the connection has its own data or rules, such as a role, a date or a validation, because through has a model for the table between. Since such needs often come later, many teams always use it.

## Validations and database constraints
Users leave fields empty, type twenty characters where thirteen are right, and choose names that are taken. **Validations** in the model check a record before it is saved and produce messages for the form.

```ruby
class Book < ApplicationRecord
  belongs_to :author

  normalizes :isbn, with: ->(isbn) { isbn.delete("- ") }

  enum :status, { draft: 0, listed: 1, sold_out: 2 }, default: :draft

  validates :title, presence: true, length: { maximum: 200 }
  validates :isbn, uniqueness: true, format: { with: /\A\d{13}\z/ }
  validates :pages, numericality: { only_integer: true, greater_than: 0 }
  validates :published_at, presence: true, if: :listed?
  validate :author_is_active, on: :create

  private

  def author_is_active
    errors.add(:author, "is no longer active") if author && !author.active?
  end
end
```

- `normalizes` cleans the value when it is set and also in `find_by`.
- `enum` stores a number and gives you methods: `book.listed?`, `book.listed!` and the scope `Book.listed`. Write the numbers yourself, as here. With a plain list, inserting a value in the middle changes the meaning of old rows.
- `validates` takes built-in rules, and `validate` calls your own method. `if` and `on` limit when a rule applies.
- `/\A...\z/` checks the whole text. Rails refuses `^` and `$` here, because they match at each line.

### Using them

`save`, `create` and `update` run the validations and return false when one fails. Then `book.errors` holds the messages: `errors.full_messages` for a list, `errors[:title]` for one field. `valid?` runs the checks without saving.

These methods **skip** validations: `update_column`, `update_columns`, `update_all`, `insert_all`, `upsert_all`, `increment!`, `touch` and `save(validate: false)`.

### Why validations are not enough

`uniqueness: true` first asks the database whether the value exists and then inserts. Two requests at the same moment can both get the answer "no" and both insert. This happens in real life, for example when a visitor clicks twice.

Only the database can prevent it, with a unique index. Use both: the validation for the friendly message and the index for the safety. Then handle the rare case:

```ruby
def create
  @user = User.new(user_params)
  if @user.save
    redirect_to @user
  else
    render :new, status: :unprocessable_content
  end
rescue ActiveRecord::RecordNotUnique
  @user.errors.add(:email, :taken)
  render :new, status: :unprocessable_content
end
```

The same thinking holds for the other rules:

| Validation | Constraint behind it |
|---|---|
| `presence: true` | `null: false` |
| `uniqueness: true` | unique index |
| `belongs_to` | foreign key |
| `numericality` with a limit | check constraint |

For `uniqueness` with upper and lower case, the validation and the index must agree. The easiest way is to store the value in one form with `normalizes`.

### Rules for some situations only

A form with several steps, or an import with different rules, tempts people to add many `if:` conditions. Two better ways exist. A **context**, `validates :terms, acceptance: true, on: :signup`, runs only with `save(context: :signup)`. A **form object** is a plain class with `ActiveModel::Model` and its own validations, for a form that does not fit one table:

```ruby
class Signup
  include ActiveModel::Model
  include ActiveModel::Attributes

  attribute :company, :string
  attribute :email, :string
  validates :company, :email, presence: true

  def save
    return false unless valid?

    ActiveRecord::Base.transaction do
      account = Account.create!(name: company)
      account.users.create!(email: email, role: :owner)
    end
    true
  end
end
```

`form_with model: Signup.new, url: signups_path` works with it like with any model.

### Exercise

A coupon has a code, a percent and an optional end date. The code must be unique, without regard to upper and lower case. The percent is a whole number from 1 to 100. The end date may not be in the past when the coupon is created. Write the model and name the constraints.

### Solution

```ruby
class Coupon < ApplicationRecord
  normalizes :code, with: ->(code) { code.strip.upcase }

  validates :code, presence: true, uniqueness: true
  validates :percent, numericality: { only_integer: true, in: 1..100 }
  validates :ends_on, on: :create, allow_nil: true, comparison: {
    greater_than_or_equal_to: ->(_coupon) { Date.current }
  }
end
```

In the database: `null: false` for `code` and `percent`, a unique index on `code`, and the check `percent BETWEEN 1 AND 100`. The rule about the date stays in the model, because it depends on today. Without `on: :create`, nobody could edit an old coupon any more.

### Key points

- Validations give messages, and constraints give safety. Use both.
- The uniqueness validation has a gap between its check and the insert.
- Several fast methods skip validations.
- Use a form object when a form does not fit one table.

### Questions

Question: Your model validates that emails are unique, yet the table has two rows with the same email. How is that possible?
Answer: Two requests can check at the same time, both find no match, and both insert. Some methods also skip validations. A unique index in the database is the only safe protection.

Question: Which Active Record methods skip validations?
Answer: Among others update_column, update_columns, update_all, insert_all, upsert_all, touch and save(validate: false). They write directly to the table, so only constraints in the database still protect the data.

Question: What is a form object, and when do you use it?
Answer: It is a plain class with ActiveModel that has attributes, validations and a save method, but no table. Use it when one form creates several records or needs rules that do not belong to a single model.
