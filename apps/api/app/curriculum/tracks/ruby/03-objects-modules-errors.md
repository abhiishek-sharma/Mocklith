---
title: Objects, modules and errors
level: intermediate
---

## Write classes that feel like Ruby
A class describes a kind of object: the data that it holds and the methods that work on it. Ruby's classes need little code. A few conventions make your objects behave like the built-in ones, so that `puts`, `==`, `sort` and `uniq` work with them.

```ruby
class Account
  attr_reader :owner, :balance

  def initialize(owner, balance = 0)
    @owner = owner
    @balance = balance
  end

  def deposit(amount)
    raise ArgumentError, "amount must be positive" unless amount.positive?

    @balance += amount
    self
  end

  def to_s = "#{owner}: #{balance}"
end

account = Account.new("Mina")
account.deposit(50).deposit(20)
puts account
puts account.balance
```

Output:
```text
Mina: 70
70
```

- `initialize` runs when you call `Account.new`.
- `@owner` is an **instance variable**. It belongs to one object and cannot be reached from outside. An instance variable that was never set is nil.
- `attr_reader` writes a method that returns the variable. `attr_writer` writes one that sets it, and `attr_accessor` does both. Offer only what others need.
- `deposit` returns `self`, the object itself, so calls can be chained.
- `puts` calls `to_s`, and `p` calls `inspect`.

### Setters and self

`def name=(value)` defines a setter, and `person.name = "Ben"` calls it. Inside the class there is a trap: `name = "Ben"` creates a **local variable**. You must write `self.name = "Ben"` to call the setter.

### Public, private and protected

```ruby
class Order
  def initialize(total) = @total = total

  def bigger_than?(other) = total > other.total

  def receipt = "Total #{formatted}"

  protected

  attr_reader :total

  private

  def formatted = format("%.2f", @total)
end

a = Order.new(20)
puts a.receipt, a.bigger_than?(Order.new(5))
begin
  a.total
rescue NoMethodError => error
  puts error.message[/protected method/]
end
```

Output:
```text
Total 20.00
true
protected method
```

`private` methods can be called only on the object itself, without another object in front. `protected` methods can also be called on other objects of the same class. That is what a comparison needs. Everything after the word `private` is private.

### Equality

By default, two objects are equal only if they are the same object. Define `==` when the content decides. If objects shall also work as hash keys and with `uniq`, define `eql?` and `hash` as well, because hashes use these two.

```ruby
class Point
  attr_reader :x, :y

  def initialize(x, y)
    @x = x
    @y = y
  end

  def ==(other) = other.is_a?(Point) && x == other.x && y == other.y
  alias eql? ==

  def hash = [x, y].hash
end

puts Point.new(1, 2) == Point.new(1, 2)
puts Point.new(1, 2).equal?(Point.new(1, 2))
puts [Point.new(1, 2), Point.new(1, 2)].uniq.length
```

Output:
```text
true
false
1
```

| Method | Asks |
|---|---|
| `==` | same value? You may define it |
| `equal?` | the same object? Never change it |
| `eql?` with `hash` | the same hash key? |
| `===` | does it fit in a `case`? |

### Order

Include `Comparable` and define `<=>`, and you get `<`, `>`, `between?` and `clamp`. `sort` and `max` work too:

```ruby
class Version
  include Comparable

  attr_reader :parts

  def initialize(text) = @parts = text.split(".").map(&:to_i)
  def <=>(other) = parts <=> other.parts
  def to_s = parts.join(".")
end

list = %w[1.10 1.9 1.2].map { |t| Version.new(t) }
puts list.max, list.sort.join(" ")
puts Version.new("2.0") > Version.new("1.99")
```

Output:
```text
1.10
1.2 1.9 1.10
true
```

Arrays compare item by item, so the numbers 10 and 9 are compared as numbers and not as text.

### Class methods

A method with `self.` in front belongs to the class: `def self.from_csv(line)`. Use it for other ways to build an object. Constants, such as `LIMIT = 5`, live in the class and are reached with `Account::LIMIT`. Avoid class variables with `@@`, since a class and all its children share them.

### Inheritance

`class SavingsAccount < Account` takes over all methods. `super` calls the parent's version of the same method. Plain `super` passes on all arguments, and `super()` passes none. Keep inheritance flat, and prefer modules or separate objects for shared behavior.

### Exercise

Write a class `Temperature` with `degrees`, comparable by degrees, and with `to_s` like `21C`. Print the largest of 18, 25 and 21, and whether 18 lies between 10 and 20.

### Solution

```ruby
class Temperature
  include Comparable

  attr_reader :degrees

  def initialize(degrees) = @degrees = degrees
  def <=>(other) = degrees <=> other.degrees
  def to_s = "#{degrees}C"
end

all = [18, 25, 21].map { |d| Temperature.new(d) }
puts all.max
puts all.first.between?(Temperature.new(10), Temperature.new(20))
```

Output:
```text
25C
true
```

One method, `<=>`, was enough for all comparisons.

### Key points

- Instance variables are hidden, and `attr_reader` opens them for reading.
- Inside a class, write `self.name = value` to call a setter.
- For hash keys and `uniq`, define `eql?` and `hash` together with `==`.
- `Comparable` needs only `<=>`.

### Questions

Question: What is the difference between private and protected in Ruby?
Answer: A private method can be called only on the current object, without naming another one. A protected method can also be called on another object from inside a method of the same class or its children, which is useful for comparisons.

Question: Inside a method you write name = "Ben", but the object's name does not change. Why?
Answer: Ruby reads this as a new local variable. To call the setter method, write self.name = "Ben", or set the instance variable directly with @name.

Question: You defined == for your class, but uniq still keeps duplicates. What is missing?
Answer: uniq and hashes compare objects with hash and eql?, not with ==. Define eql? with the same rule, and a hash method that gives equal numbers for equal objects.

## Modules, mixins and method lookup
Mail messages, orders and invoices all need a printable label and a log. They have no sensible common parent. Ruby lets a class have only one parent, but it can take in any number of **modules**. A module is a collection of methods and constants that you cannot create objects from.

### Two uses of a module

First, as a **namespace**, to keep names apart: `Billing::Invoice` and `Shipping::Invoice` can live side by side. Second, as a **mixin**, to add methods to classes:

```ruby
module Labeled
  def label = "#{self.class.name.downcase} ##{id}"
end

class Order
  include Labeled

  attr_reader :id

  def initialize(id) = @id = id
end

puts Order.new(7).label
puts Order.include?(Labeled), Order.new(7).is_a?(Labeled)
```

Output:
```text
order #7
true
true
```

The module uses `id`, although it does not define it. It relies on the class to have it. Write such expectations in a comment.

### Where Ruby looks for a method

When you call a method, Ruby walks through a list called the **ancestors** and takes the first match:

1. modules added with `prepend`, the last one first
2. the class itself
3. modules added with `include`, the last one first
4. the parent class, with its modules, and so on up to `Object`, `Kernel` and `BasicObject`

```ruby
module Loud
  def speak = super.upcase
end

module Named
  def speak = "from the module"
  def label = "I am #{name}"
end

class Person
  include Named
  prepend Loud

  attr_reader :name

  def initialize(name) = @name = name
  def speak = "hello"
end

person = Person.new("Asha")
puts person.speak
puts person.label
puts Person.ancestors.first(3).inspect
```

Output:
```text
HELLO
I am Asha
[Loud, Person, Named]
```

`Loud` stands in front of the class, so its `speak` runs first, and `super` calls the next one in the list, which is the method of the class. `Named` stands behind the class, so its `speak` is never reached. This is how `prepend` wraps an existing method, for example to measure or log it.

If no class in the list has the method, Ruby starts again and looks for `method_missing`. In `Object` this raises `NoMethodError`.

### include, extend and prepend

| Word | Effect |
|---|---|
| `include M` | the methods become instance methods, behind the class |
| `prepend M` | instance methods, in front of the class |
| `extend M` | the methods go to this one object. On a class they become class methods |

```ruby
module Findable
  def find(id) = "#{name} #{id}"
end

class Book
  extend Findable
end

puts Book.find(3)
puts Book.new.respond_to?(:find)
```

Output:
```text
Book 3
false
```

A module that wants to add both kinds uses the hook `included`:

```ruby
module Countable
  def self.included(base)
    base.extend(ClassMethods)
  end

  module ClassMethods
    def created = @created ||= []
  end

  def register
    self.class.created << self
    self
  end
end

class Ticket
  include Countable
end

2.times { Ticket.new.register }
puts Ticket.created.length
```

Output:
```text
2
```

You will meet this pattern in many gems. In Rails, `ActiveSupport::Concern` hides it.

### Modules as toolboxes

Functions that need no object can live in a module with `module_function` or `def self.name`: `Geometry.distance(a, b)`. Ruby's own `Math.sqrt` works this way.

### Mixin or object?

A mixin is convenient, but its methods land in the same space as those of the class. With eight mixins, nobody knows where a method comes from, and two modules may use the same name or instance variable. If the shared code has its own data, write a separate class and hold an object of it. Include modules for small abilities, such as `Comparable` and `Enumerable`, which need one method from you and give you many.

To find the origin of a method, ask `person.method(:label).owner`.

### Exercise

Write a module `Timed` that wraps the method `run` of a class and returns `"[ran] "` in front of the result, without changing the class body except for one line. A class `Import` has `def run = "42 rows"`.

### Solution

```ruby
module Timed
  def run = "[ran] #{super}"
end

class Import
  prepend Timed

  def run = "42 rows"
end

puts Import.new.run
puts Import.instance_method(:run).owner
```

Output:
```text
[ran] 42 rows
Timed
```

With `include`, the method of the class would come first, and the module's `run` would never be called.

### Key points

- A module is a namespace or a mixin, and it has no objects of its own.
- Lookup order: prepended modules, the class, included modules, then the parent.
- `super` calls the next method in that list, not only the parent class.
- `include` gives instance methods, and `extend` on a class gives class methods.

### Questions

Question: What is the difference between include and prepend?
Answer: Include puts the module after the class in the lookup order, so the class's own method wins. Prepend puts it before the class, so the module's method runs first and can call super to reach the original.

Question: What is the difference between include and extend?
Answer: include adds the methods of the module to the instances of the class. extend adds them to one object. If that object is a class, they become class methods.

Question: Two included modules define the same method. Which one runs?
Answer: The one that was included last, because it is placed directly behind the class in the ancestors. Its method can call super to reach the other. Class.ancestors shows the order.

## Handle errors with exceptions
A file is missing, a number is no number, a server does not answer. If a method hides such a problem and returns nil, the program goes on and breaks somewhere else. An **exception** stops the normal flow and jumps to the nearest code that says it can deal with it.

```ruby
def read_port(config)
  port = Integer(config.fetch(:port))
  raise RangeError, "bad port #{port}" unless port.between?(1, 65_535)

  port
rescue KeyError
  80
end

[{ port: "8080" }, {}, { port: "x" }, { port: 70_000 }].each do |config|
  puts read_port(config)
rescue ArgumentError, RangeError => error
  puts "#{error.class}: #{error.message}"
end
```

Output:
```text
8080
80
ArgumentError: invalid value for Integer(): "x"
RangeError: bad port 70000
```

`raise` creates the exception. `rescue` names the classes that it handles and gives the exception a name. A method body and a `do ... end` block can have `rescue` directly. In other places you write `begin ... rescue ... end`.

### The full form

```ruby
def load(path)
  puts "open #{path}"
  raise IOError, "disk error" if path == "bad"
rescue IOError => error
  puts "problem: #{error.message}"
  :failed
else
  puts "all fine"
  :loaded
ensure
  puts "close"
end

p load("good")
p load("bad")
```

Output:
```text
open good
all fine
close
:loaded
open bad
problem: disk error
close
:failed
```

`else` runs only if nothing was raised. `ensure` always runs, so it is the place to clean up. The value of `ensure` is not the result of the method. But an explicit `return` inside `ensure` replaces the result and swallows the exception, so never write one.

### What to rescue

| Class | Contains |
|---|---|
| `Exception` | everything, also `Interrupt` and `NoMemoryError` |
| `StandardError` | the errors that programs normally handle |
| `ArgumentError`, `TypeError`, `KeyError`, `NoMethodError`, `ZeroDivisionError`, `IOError` | children of `StandardError` |

`rescue` without a class catches `StandardError`. **Never write `rescue Exception`.** It also catches the signal that should stop your program, so you cannot end it with Ctrl+C. And a bare `rescue` around much code hides typing mistakes, because `NoMethodError` is a `StandardError` too. Name the class you expect, and put only the risky line inside.

The short form `value = risky rescue nil` hides every error. Avoid it.

### Your own errors

Libraries define one base class, so callers can catch everything from the library with one name:

```ruby
module Shop
  class Error < StandardError; end

  class OutOfStock < Error
    attr_reader :sku

    def initialize(sku)
      @sku = sku
      super("#{sku} is sold out")
    end
  end
end

begin
  begin
    raise KeyError, "no row"
  rescue KeyError
    raise Shop::OutOfStock.new("lamp")
  end
rescue Shop::Error => error
  puts error.message, error.sku
  puts error.cause.class
end
```

Output:
```text
lamp is sold out
lamp
KeyError
```

Inherit from `StandardError`, not from `Exception`. When you raise inside a `rescue`, Ruby remembers the first exception in `cause`, so the log shows both.

### Try again

`retry` runs the `begin` block from the start:

```ruby
attempts = 0
begin
  attempts += 1
  raise IOError, "busy" if attempts < 3

  puts "worked at attempt #{attempts}"
rescue IOError
  retry if attempts < 5
  raise
end
```

Output:
```text
worked at attempt 3
```

Always limit the attempts and wait longer each time, for example with `sleep(2**attempts)`. `raise` without arguments passes the current exception on. Retry only work that is safe to repeat.

### raise or nil?

Return nil or an empty list when "nothing" is a normal answer, such as a search. Raise when the method cannot do what its name promises. Many Ruby libraries offer both: `find_by` returns nil, and `find` raises. For leaving nested loops there is `catch` and `throw`, which have nothing to do with errors.

### Exercise

Write `parse_all(texts)`, which returns two arrays: the numbers, and the texts that are no whole numbers. Use exceptions from `Integer`. For `["3", "x", "10"]`, print both.

### Solution

```ruby
def parse_all(texts)
  bad = []
  numbers = texts.filter_map do |text|
    Integer(text, 10)
  rescue ArgumentError
    bad << text
    nil
  end
  [numbers, bad]
end

numbers, bad = parse_all(["3", "x", "10"])
puts numbers.inspect, bad.inspect
```

Output:
```text
[3, 10]
["x"]
```

The base 10 matters: without it, `Integer("010")` is read as an octal number and gives 8. The block ends with nil for bad texts, and `filter_map` drops it.

### Key points

- `rescue` without a class catches `StandardError`. Never rescue `Exception`.
- `ensure` always runs, and it must not contain `return`.
- Own errors inherit from `StandardError`, with one base class per library.
- Limit `retry`, and pass on what you cannot handle with `raise`.

### Questions

Question: Why should you not write rescue Exception?
Answer: It also catches signals and exits such as Interrupt and SystemExit, and serious problems such as running out of memory. The program may then be impossible to stop. Rescue StandardError or, better, the exact class that you expect.

Question: What is the difference between ensure and else in a begin block?
Answer: else runs only when no exception was raised. ensure runs in every case, with or without an exception and also after a return, so it is used for cleaning up.

Question: What does error.cause contain?
Answer: The exception that was being handled when the current one was raised. Ruby sets it by itself when you raise inside a rescue block, so you can wrap a low-level error without losing the original reason.

## Struct, Data and pattern matching
Often you need a small object that only holds a few values: a point, a line of an order, the result of a check. A hash can do it, but `row[:totl]` gives nil in silence. A full class needs many lines. `Struct` and `Data` stand between them, and pattern matching takes such data apart.

### Data for values that never change

```ruby
Money = Data.define(:cents, :currency) do
  def +(other)
    raise ArgumentError, "currencies differ" if currency != other.currency

    with(cents: cents + other.cents)
  end

  def to_s = format("%.2f %s", cents / 100.0, currency)
end

price = Money.new(cents: 500, currency: "EUR")
total = price + Money.new(250, "EUR")
puts total, price
puts total == Money.new(750, "EUR")
begin
  Money.new(500)
rescue ArgumentError => error
  puts error.message
end
puts price.respond_to?(:cents=)
```

Output:
```text
7.50 EUR
5.00 EUR
true
missing keyword: :currency
false
```

`Data.define` (Ruby 3.2) creates a class with readers, equality by content, `hash` and a readable `inspect`. All fields are required, and there are no setters. `with` returns a changed copy. Such an object is called a **value object**. You can pass it anywhere without fear that somebody changes it. As with `freeze`, only the outer object is protected: an array inside can still be changed.

### Struct for values that may change

`Struct.new(:name, :score)` creates a class too, but with setters. Missing values become nil, and the object can also be read like an array. `keyword_init: true` demands names. Use `Struct` in scripts and tests, and `Data` for values in an application. `OpenStruct` accepts any field, which is slow and hides typing mistakes, so avoid it.

### Pattern matching

`case ... in` compares the **shape** of data and puts the parts into variables:

```ruby
def handle(message)
  case message
  in { type: "order", id: Integer => id, lines: [] }
    "order #{id} is empty"
  in { type: "order", id:, lines: [first, *rest] }
    "order #{id}: #{first} and #{rest.length} more"
  in { type: "ping" } | { type: "pong" }
    "alive"
  in { type: String => other }
    "unknown type #{other}"
  end
end

puts handle({ type: "order", id: 7, lines: [] })
puts handle({ type: "order", id: 8, lines: ["tea", "milk", "bread"] })
puts handle({ type: "pong", at: 5 })
puts handle({ type: "bye" })
begin
  handle({ text: "hi" })
rescue NoMatchingPatternError => error
  puts error.class
end
```

Output:
```text
order 7 is empty
order 8: tea and 2 more
alive
unknown type bye
NoMatchingPatternError
```

- `id: Integer => id` checks the class and keeps the value in `id`. The short form `id:` only keeps it.
- `[first, *rest]` fits an array with at least one item.
- `|` means or.
- A hash pattern ignores further keys, so `at: 5` did no harm. An array pattern must fit the whole array.
- If nothing fits and there is no `else`, Ruby raises an error.

Compare with a variable that exists already by writing `^expected`. Add a condition with `if` after the pattern.

There are two forms for one line:

```ruby
config = { db: { host: "db1", port: 5432 }, debug: true }

config => { db: { host:, port: } }
puts "#{host}:#{port}"

puts "local" if config in { db: { host: "localhost" } }
puts "remote" if config in { db: { host: /\Adb\d+\z/ } }
```

Output:
```text
db1:5432
remote
```

`=>` takes the data apart and raises an error if it does not fit. `in` answers true or false. `Data` and `Struct` objects work in patterns too, for example `in Money[cents:, currency: "EUR"]`. Your own class takes part if it defines `deconstruct_keys`.

### When to use what

| Situation | Choice |
|---|---|
| data from outside with unknown keys | hash, checked with a pattern |
| a value with fixed fields | `Data` |
| quick helper in a script | `Struct` |
| rules and behavior matter | a full class |

Pattern matching is best for nested data such as JSON from a service. For a simple comparison, `if` and `case ... when` remain clearer.

### Exercise

A service returns `{ status: "ok", items: [{ name: "tea" }] }` or `{ status: "error", message: "busy" }`. Write `summary(response)`, which gives `1 item(s), first: tea`, `no items` or `failed: busy`.

### Solution

```ruby
def summary(response)
  case response
  in { status: "ok", items: [] }
    "no items"
  in { status: "ok", items: [{ name: }, *] => items }
    "#{items.length} item(s), first: #{name}"
  in { status: "error", message: }
    "failed: #{message}"
  end
end

puts summary({ status: "ok", items: [{ name: "tea" }] })
puts summary({ status: "ok", items: [] })
puts summary({ status: "error", message: "busy" })
```

Output:
```text
1 item(s), first: tea
no items
failed: busy
```

The pattern checks and names in one step. An answer with an unknown shape raises an error and is not treated as success.

### Key points

- `Data.define` makes small objects that never change, with equality by content.
- `with` returns a copy with some fields changed.
- `case ... in` checks the shape and extracts values, and it raises if nothing fits.
- Hash patterns ignore further keys, and array patterns must fit completely.

### Questions

Question: What is the difference between Struct and Data?
Answer: Objects made with Struct have setters, and missing values become nil. Objects made with Data cannot be changed, and all fields are required. Data is better for value objects, and with gives a changed copy.

Question: How does case ... in differ from case ... when?
Answer: when compares the whole value with ===. in matches the structure of arrays and hashes, checks parts of it and puts them into variables. If no in branch fits and there is no else, an error is raised, while when returns nil.

Question: Why are value objects that cannot change useful?
Answer: They can be shared between methods and threads without surprises, they stay valid after the check in the constructor, and they work safely as hash keys. A change is made by building a new object.
