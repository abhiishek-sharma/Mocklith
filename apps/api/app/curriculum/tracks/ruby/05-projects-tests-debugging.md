---
title: Projects, tests and debugging
level: intermediate
---

## Gems, Bundler and the layout of a project
A script in one file is easy to share. A project has many files, uses code from other people and must run on every colleague's machine in the same way. This lesson shows how Ruby finds files and how packages, called **gems**, are managed.

### Load your own files

```text
price_watch/
  Gemfile
  Gemfile.lock
  bin/price_watch
  lib/price_watch.rb
  lib/price_watch/parser.rb
  lib/price_watch/report.rb
  test/parser_test.rb
```

```ruby
# lib/price_watch.rb
require "json"
require_relative "price_watch/parser"
require_relative "price_watch/report"

module PriceWatch
  VERSION = "0.1.0"
end
```

- `require "json"` looks in the **load path**, the list of folders in `$LOAD_PATH`. It finds the standard library and gems.
- `require_relative` starts at the folder of the current file.
- Both load a file only once and return true or false. `load` runs a file again each time.

By convention, `PriceWatch::Parser` lives in `lib/price_watch/parser.rb`: folders follow modules, and `CamelCase` becomes `snake_case`. The gem **Zeitwerk** uses this rule to load classes when they are first needed, so no `require` lines are necessary. Rails works like that.

### Bundler

**Bundler** makes sure that everybody uses the same versions. You list what you need in the `Gemfile`:

```ruby
# Gemfile
source "https://rubygems.org"

ruby "~> 3.4"

gem "csv"
gem "faraday", "~> 2.9"

group :development, :test do
  gem "rspec"
  gem "rubocop", require: false
end
```

| Command | Does |
|---|---|
| `bundle init` | make a Gemfile |
| `bundle add faraday` | add a gem and install it |
| `bundle install` | install what `Gemfile.lock` says, and add what is new in the Gemfile |
| `bundle update faraday` | find a newer version of this gem |
| `bundle exec rspec` | run a program with exactly these versions |
| `bundle outdated` | list gems with newer versions |
| `bundle config set --local without development:test` | leave groups out, for production |

`Gemfile.lock` records the exact version of every gem, also of those that your gems need. Commit it for an application. Then all machines run the same code. `~> 2.9` allows 2.9 and higher, but not 3.0. `~> 2.9.1` allows only 2.9.x from 2.9.1 on.

Without `bundle exec`, Ruby may take a newer version of a tool that is installed on your machine, and you get an error such as "You have already activated ... but your Gemfile requires ...".

### The standard library and gems

Some libraries come with Ruby. Over the years, several of them have become separate gems that are installed with Ruby but must be listed in the Gemfile, such as `csv`, `bigdecimal` and `base64` since Ruby 3.4. If an upgrade suddenly reports "cannot load such file -- csv", add the gem.

### Build your own gem

`bundle gem price_watch` creates the skeleton. The file `price_watch.gemspec` holds the name, the version, the files and the dependencies. `rake build` makes the package, and `gem push` publishes it. Think about security before you add gems of others: look at who maintains a gem, and run `bundle audit` to find versions with known holes.

**Rake** is Ruby's tool for project tasks. A `Rakefile` holds named tasks, and `rake -T` lists them:

```ruby
# Rakefile
desc "Remove old reports"
task :clean do
  rm_rf Dir["reports/*.csv"]
end

task report: :clean do
  ruby "bin/price_watch"
end

task default: :report
```

`task report: :clean` means that `clean` runs first.

### Exercise

Your program works with `ruby bin/app`, but a colleague gets "cannot load such file -- faraday". Name two possible reasons and the fix for each.

### Solution

- The gems are not installed on that machine. Run `bundle install`, which reads the lock file.
- The gems are installed for another Ruby version, or the program runs outside Bundler. Check `ruby --version` against the project's version, and run `bundle exec ruby bin/app`, or put `require "bundler/setup"` at the top of the program.

### Key points

- `require` uses the load path, and `require_relative` starts at the current file.
- File names follow module and class names.
- Commit `Gemfile.lock`, and run tools with `bundle exec`.
- `~>` allows the last given number to grow.

### Questions

Question: What is the difference between Gemfile and Gemfile.lock?
Answer: The Gemfile states which gems you want and which ranges of versions you accept. The lock file records the exact versions that were chosen, including indirect dependencies, so every machine installs the same set.

Question: What does the version limit ~> 2.9.1 mean?
Answer: At least 2.9.1 and below 2.10. Only the last given part may grow. With ~> 2.9, everything from 2.9 up to but not including 3.0 is allowed.

Question: Why do you run bundle exec rspec and not only rspec?
Answer: bundle exec sets up the exact gem versions of the project before the program starts. Without it, Ruby may load another installed version, which can behave differently or conflict with the lock file.

## Test with Minitest and RSpec
You change the rounding of a price and want to know at once whether an old case broke. Ruby has a strong testing culture and two main tools. **Minitest** is small and uses plain Ruby. **RSpec** has its own language for describing behavior. Learn to read both.

Here is the class for the examples:

```ruby
class Cart
  Line = Data.define(:sku, :cents, :count)

  def initialize(rates) = (@rates, @lines = rates, [])

  def add(sku, cents, count: 1)
    raise ArgumentError, "count must be positive" unless count.positive?

    @lines << Line.new(sku, cents, count)
    self
  end

  def total(country)
    net = @lines.sum { |line| line.cents * line.count }
    (net * (1 + @rates.for(country))).round
  end
end

FixedRates = Struct.new(:rate) { def for(_country) = rate }
puts Cart.new(FixedRates.new(0.25)).add("a", 1000, count: 2).total("NO")
```

Output:
```text
2500
```

### Minitest

```ruby
require "minitest/autorun"

class CartTest < Minitest::Test
  def setup
    @cart = Cart.new(FixedRates.new(0.25))
  end

  def test_adds_tax_to_all_lines
    @cart.add("a", 1000, count: 2).add("b", 500)

    assert_equal 3125, @cart.total("NO")
  end

  def test_refuses_a_count_of_zero
    error = assert_raises(ArgumentError) { @cart.add("a", 100, count: 0) }

    assert_match(/positive/, error.message)
  end
end
```

Each method that starts with `test_` is one test. `setup` runs before every test, so tests do not influence each other. `assert_equal` takes the expected value first. Tests run in random order, and the seed is printed. If a test fails only sometimes, run it with the same seed to repeat the order.

### RSpec

```ruby
RSpec.describe Cart do
  subject(:cart) { described_class.new(rates) }

  let(:rates) { instance_double(TaxRates, for: 0.25) }

  describe "#total" do
    it "adds tax to all lines" do
      cart.add("a", 1000, count: 2)

      expect(cart.total("NO")).to eq(2500)
    end

    context "when the cart is empty" do
      it "is zero" do
        expect(cart.total("NO")).to eq(0)
      end
    end
  end

  it "refuses a count of zero" do
    expect { cart.add("a", 100, count: 0) }
      .to raise_error(ArgumentError, /positive/)
  end
end
```

- `describe` and `context` form groups, and `it` is one example. Read aloud, they make a sentence.
- `let` defines a value that is created when it is first used, once per example. `let!` creates it before each example.
- `expect(x).to eq(y)` compares values. `be(y)` asks for the same object. Others are `include`, `match`, `be_empty`, `change { ... }.by(1)`.
- `before` runs code before each example.

Do not overuse `let` and shared examples. If a reader must scroll through three files to understand one test, write the data into the test.

### Doubles

A **double** replaces another object:

```ruby
mailer = instance_double(Mailer)
allow(mailer).to receive(:deliver).and_return(true)
expect(mailer).to receive(:deliver).with("mina@example.com")

service = Signup.new(mailer: mailer)
service.call("mina@example.com")
```

`allow` gives an answer, and `expect(...).to receive` also demands the call. `instance_double(Mailer)` checks that the real class has this method with these arguments. A plain `double` does not, so the test stays green after somebody renames the method. Replace the borders of your system, such as mail and payment, and not every small object.

As in the class `Cart`, pass collaborators in from outside. In Ruby, any object with the right methods will do. This is called **duck typing**, and it makes simple fakes such as `FixedRates` possible.

### Time and randomness

Pass a clock or a random generator as a default argument: `def initialize(clock: -> { Time.now })`. Tests pass a fixed one. `Random.new(42)` gives the same sequence each time.

### Coverage

The gem SimpleCov shows which lines the tests ran. High coverage does not prove good tests, since a line can run without any check of its result. Low coverage in important code is a clear warning.

### Exercise

Write Minitest tests for `leap?(year)`: 2024 is a leap year, 2023 is not, 1900 is not, 2000 is. Put them into one table.

### Solution

```ruby
require "minitest/autorun"

def leap?(year) = (year % 4).zero? && (year % 100 != 0 || (year % 400).zero?)

class LeapTest < Minitest::Test
  YEARS = { 2024 => true, 2023 => false, 1900 => false, 2000 => true }.freeze

  YEARS.each do |year, expected|
    define_method("test_#{year}") do
      assert_equal expected, leap?(year)
    end
  end
end
```

`define_method` creates one test per row, so a failure names the year. A loop inside one test would stop at the first failure.

### Key points

- Minitest is plain Ruby, and RSpec describes behavior in its own language.
- `let` is lazy and lives for one example.
- `instance_double` checks the real class, and `double` does not.
- Pass in clocks, random numbers and services, so that tests can control them.

### Questions

Question: What is the difference between let and let! in RSpec?
Answer: let creates its value when an example uses it for the first time, and remembers it for that example. let! creates it before each example, even if nobody uses it. That matters when creating it has an effect, such as a database row.

Question: Why is instance_double better than double?
Answer: It checks calls against the real class. If the method does not exist or takes other arguments, the test fails. A plain double accepts whatever you told it, so tests can pass while the real code is broken.

Question: A test fails only sometimes. How do you look for the reason?
Answer: Run it with the printed seed to get the same order, then search for shared state between tests, dependence on time or time zone, random data and unsorted results. RSpec's bisect option can find the smallest group of tests that fails together.

## Debugging, style and types
Your method returns nil, and you do not know why. Ruby has excellent tools for looking into a running program. And some mistakes never happen if a tool reads your code before you run it.

### Read the message

An uncaught exception prints the file, the line, the message and the **backtrace**. The first line is where it happened, and below it are the callers. Look for the first line in your own code. Recent versions mark the exact part of the line and suggest similar names:

```text
report.rb:4: undefined method 'amout' for an instance of Line (NoMethodError)

    lines.sum { |line| line.amout }
                           ^^^^^^
Did you mean?  amount
```

"undefined method ... for nil" is the most common error in Ruby. The question is never "why does nil not have this method?" but "who gave me nil?". Usually it is a missing hash key, a search without a result or an instance variable with a typing mistake.

### Look inside

`p value` is the quickest tool. It returns its argument, so you can put it into the middle of a chain: `p(orders.map(&:total)).sum`. For chains there is `tap`:

```ruby
result = [3, 1, 2]
         .map { |n| n * 10 }
         .tap { |list| puts "after map: #{list.inspect}" }
         .select { |n| n > 10 }
puts result.inspect
```

Output:
```text
after map: [30, 10, 20]
[30, 20]
```

For more, use the gem `debug`, which comes with Ruby. Write `require "debug"` and then `binding.break` at the line you want to inspect. The program stops there. Useful commands are `info` for the variables, `n` for the next line, `s` to step into a method, `c` to continue, `bt` for the backtrace and any Ruby expression. The command `catch NoMethodError` stops at the place where such an error is raised. `binding.irb` opens an `irb` at that place without any gem.

Ask objects about themselves:

```ruby
class Report
  def initialize = @rows = [1]
  def total = @rows.sum
end

report = Report.new
puts report.class, report.instance_variables.inspect
puts report.method(:total).owner
puts Report.instance_methods(false).inspect
puts report.method(:total).source_location.last
puts (report.methods - Object.instance_methods).inspect
```

Output:
```text
Report
[:@rows]
Report
[:total]
3
[:total]
```

`source_location` gives the file and the line, which is a quick way to find out where a method in a large application comes from.

### Style

The community agrees on two spaces, `snake_case` for methods and `CamelCase` for classes. **RuboCop** checks this and many possible mistakes. `rubocop -a` fixes what can be fixed safely. `standard` is a version with fixed rules, so teams need not discuss them. In an old project, `rubocop --auto-gen-config` writes the existing problems to a file, so only new code must follow the rules.

Run `ruby -w file.rb` to see warnings, for example about unused variables.

### Types

Ruby checks types only when a method is called. For large code bases there are two ways to describe types and check them before running.

**RBS** is part of Ruby. Types stand in separate `.rbs` files, and the tool Steep checks the code against them:

```text
class Cart
  def add: (String sku, Integer cents, ?count: Integer) -> self
  def total: (String country) -> Integer
end
```

**Sorbet** writes the types into the code as `sig { params(cents: Integer).returns(Integer) }` and can also check them at run time. Both find calls to missing methods and forgotten nil values. They cost work, because every library needs type descriptions. Small projects usually do well with tests alone.

### Exercise

This method sometimes raises "undefined method 'upcase' for nil". Find the reason and fix it so that the mistake is reported clearly: `def label(user) = user[:name].upcase`.

### Solution

```ruby
def label(user) = user.fetch(:name).upcase

puts label({ name: "mina" })
begin
  label({ "name" => "ben" })
rescue KeyError => error
  puts error.message
end
```

Output:
```text
MINA
key not found: :name
```

Some callers pass a hash with string keys, or without a name, so `user[:name]` is nil. `fetch` raises at the real cause and names the key. If a missing name is allowed, use `user.fetch(:name, "guest")`.

### Key points

- With "undefined method for nil", search for the place where the nil came from.
- `binding.break` and `binding.irb` stop the program and let you look around.
- `method(:x).source_location` shows where a method is defined.
- RuboCop checks style, and RBS or Sorbet check types.

### Questions

Question: How do you find where a method comes from in a large Ruby application?
Answer: Call object.method(:name).source_location for the file and line, and .owner for the class or module. For methods made by method_missing, look at the ancestors, since no real method exists.

Question: What does tap do, and when is it useful?
Answer: tap passes the object to a block and returns the same object, whatever the block returns. It lets you look at a value in the middle of a chain, or set up a new object in one expression.

Question: Does Ruby have static types?
Answer: Not in the language itself, where types are checked when a method is called. RBS files with a checker such as Steep, or Sorbet with signatures in the code, add checks before running. They are optional.
