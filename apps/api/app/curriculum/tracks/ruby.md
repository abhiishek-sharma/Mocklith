---
title: Ruby
group: languages
summary: Use objects, blocks and modules well, and know what happens behind Ruby's short syntax.
aliases: Ruby lang, CRuby, JRuby
---

# Basic

## Objects and truth
In Ruby every value is an object, including numbers and `nil`, so you call methods on all of them. A method returns the value of its last expression, so `return` is needed only to leave early. Conditions follow one short rule: only `nil` and `false` count as false. Zero, an empty string and an empty array all count as true. This catches people who come from other languages and write `if list` when they mean `unless list.empty?`. The safe navigation operator `&.` calls a method only when the object is not `nil`.

```ruby
puts 7.even?
puts 0 ? "zero is true" : "zero is false"
puts [] ? "an empty array is true" : "false"

name = nil
puts name&.upcase.inspect

def size_of(items)
  return "none" if items.empty?

  "#{items.length} items"
end
puts size_of([1, 2])
```

Output:
```text
false
zero is true
an empty array is true
nil
2 items
```

Question: Which values count as false in a Ruby condition, and why does this catch newcomers?
Answer: Only nil and false. In many other languages zero, empty strings or empty lists are false too, so code such as if list does not check for emptiness in Ruby. You must call empty? instead.

## Passing a block to a method
A block is a piece of code that you pass to a method between `do` and `end` or in braces. The method runs it with `yield` and can give it values. This is how Ruby loops, with `each` and `map`, and how it takes care of resources. `File.open` with a block closes the file for you when the block ends, even after an error. Your own methods can use the same pattern for work that must happen before and after. If the caller may leave the block out, check `block_given?` first, because `yield` without a block raises an error.

```ruby
def with_log(name)
  puts "start #{name}"
  result = yield 10
  puts "end #{name}"
  result
end

answer = with_log("sum") { |start| start + 5 }
puts answer
puts [1, 2, 3].map { |n| n * n }.inspect
```

Output:
```text
start sum
end sum
15
[1, 4, 9]
```

Question: Why is File.open with a block safer than opening a file and calling close yourself?
Answer: The method that receives the block closes the file when the block ends, even if the block raises an error. If you call close yourself, an error before that line leaves the file open.

## Symbols and strings
A symbol such as `:paid` is a name. The same symbol is always the same object, and it cannot be changed. A string is text that can usually be changed, and two strings with the same letters are normally two objects. Use symbols for fixed names in your code, such as hash keys and options, and strings for text that comes from users or files. The classic trap is a hash with string keys read with a symbol. `"id"` and `:id` are different keys, so you get `nil` and no error. Parsed JSON has string keys by default. Use `fetch` when a key must exist, because it raises an error if the key is missing.

```ruby
puts :paid.equal?(:paid)
puts "paid".dup.equal?("paid".dup)

user = { "id" => 7 }
puts user[:id].inspect
puts user["id"]

begin
  user.fetch(:id)
rescue KeyError => error
  puts error.message
end
```

Output:
```text
true
false
nil
7
key not found: :id
```

Question: You parse JSON and data[:name] is nil although the name is there. What is wrong?
Answer: Parsed JSON has string keys by default, and a symbol is a different key from a string with the same letters. Read data["name"], or ask the parser for symbol keys. Using fetch would have shown the mistake as an error.

# Intermediate

## Mixins and method lookup
A Ruby class has only one parent class, but it can include many modules. A module holds methods that several unrelated classes share. When you call a method, Ruby searches a list called the ancestors: first the class, then its included modules, then the parent class. The module you included last is searched first. `prepend` puts a module in front of the class, so it can wrap the class's own method and call `super` to reach it. Too many mixins make it hard to see where a method comes from. Ask `ancestors` when you are lost.

```ruby
module Loud
  def speak = super.upcase
end

module Named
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

Question: What is the difference between include and prepend?
Answer: Include puts the module after the class in the lookup order, so the class's own method wins. Prepend puts it before the class, so the module's method runs first and can call super to reach the original.

## Procs and lambdas
Both are blocks saved in an object that you can call later, but they differ in two ways. A lambda checks the number of arguments like a method does. A proc fills missing ones with `nil` and ignores extra ones. The second difference is `return`. In a lambda it leaves only the lambda. In a proc it returns from the method in which the proc was written, which is also how a plain block behaves. If that method has already finished, Ruby raises an error. Use a lambda when you want a small function to pass around, and `next` when you want to leave a block early with a value.

```ruby
def with_lambda
  check = -> { return 1 }
  check.call
  "after the lambda"
end

def with_proc
  check = proc { return 1 }
  check.call
  "never reached"
end

puts with_lambda
puts with_proc
puts proc { |a, b| [a, b].inspect }.call(1)
puts ->(a, b) { a + b }.lambda?
```

Output:
```text
after the lambda
1
[1, nil]
true
```

Question: A method with a return inside an each block stops the whole method. Why does that happen?
Answer: A return in a block or a proc returns from the method in which the block was written, not only from the block. To leave just the current step use next, or use a lambda, where return leaves only the lambda.

## Enumerable and lazy chains
`Enumerable` is a module with methods such as `map`, `select`, `sum` and `sort_by`. Your own class gets all of them if it defines `each` and includes the module. Each call in a chain normally builds a full new array before the next call starts. With a very long or endless source that wastes memory or never ends. `lazy` changes this so items pass through the chain one at a time, and the work stops when you have enough. For small arrays the plain version is usually faster, since lazy chains add work for every item.

```ruby
class Countdown
  include Enumerable

  def initialize(from) = @from = from

  def each
    return to_enum(:each) unless block_given?

    @from.downto(1) { |n| yield n }
  end
end

puts Countdown.new(4).select(&:even?).inspect
puts Countdown.new(4).sum

first = (1..Float::INFINITY).lazy.map { |n| n * n }.select(&:even?).first(3)
puts first.inspect
```

Output:
```text
[4, 2]
10
[4, 16, 36]
```

Question: When does adding lazy to a chain help, and when does it not?
Answer: It helps when the source is huge or endless, or when you need only the first few results, because items are processed one at a time. For small arrays it usually adds cost without any gain.

# Advanced

## Singleton classes hold class methods
Almost every Ruby object can have a hidden class of its own, called the singleton class, that is searched before its normal class. When you write `def self.build`, you add a method to the singleton class of that class object. That is all a class method is. It also explains `extend`, which adds a module's methods to one object: `include` gives them to the instances of a class, and `extend` on a class gives them to the class itself. A trap follows from this. `private` does not affect a method written as `def self.build`. Use `private_class_method`, or write the method inside `class << self`.

```ruby
module Findable
  def find(id) = "#{name} #{id}"
end

class Order
  extend Findable

  def self.build = new

  class << self
    private

    def secret = "hidden"
  end
end

puts Order.find(3)
puts Order.singleton_methods(false).inspect
puts Order.respond_to?(:secret)
puts Order.new.respond_to?(:find)
```

Output:
```text
Order 3
[:build]
false
false
```

Question: What is a class method in Ruby, seen from the inside?
Answer: It is a normal method that lives in the singleton class of the class object. Ruby looks there first when you call a method on the class, so class methods need no special kind of method.

## Metaprogramming with care
Ruby can create methods while the program runs. `define_method` adds a real method from a name and a block, which is a good way to avoid ten nearly identical methods. `method_missing` catches calls to methods that do not exist. It can feel clever, but it is slower, hides spelling mistakes and does not show up when you ask an object for its methods. If you must use it, call `super` for names you do not handle and define `respond_to_missing?`, so that `respond_to?` tells the truth. Prefer `define_method` when you know the names in advance. Never pass user input to `send`, because it can call any method, even a private one.

```ruby
class Settings
  %w[host port].each do |key|
    define_method(key) { @values[key] }
  end

  def initialize(values) = @values = values

  def method_missing(name, *args)
    key = name.to_s
    @values.key?(key) ? @values[key] : super
  end

  def respond_to_missing?(name, include_private = false)
    @values.key?(name.to_s) || super
  end
end

settings = Settings.new("host" => "example.com", "user" => "app")
puts settings.host
puts settings.user
puts settings.respond_to?(:user)
puts settings.respond_to?(:usr)
```

Output:
```text
example.com
app
true
false
```

Question: Why prefer define_method over method_missing when the names are known?
Answer: define_method creates real methods, so calls are faster, spelling mistakes raise an error and respond_to? works without extra code. method_missing hides these things unless you add respond_to_missing? and call super.

## Threads and the global lock
The standard Ruby, called CRuby, has a global lock that lets only one thread run Ruby code at a time. Threads still help when they wait for the network or a disk, because the lock is released during most blocking input and output. They do not make pure calculation faster. For that you use several processes, each with its own lock and memory. The lock does not make your code safe either. `count += 1` is a read and then a write, and another thread can run between them. Protect shared data with a `Mutex`, or give each thread its own data and combine the results at the end.

```ruby
count = 0
lock = Mutex.new

threads = 4.times.map do
  Thread.new do
    1000.times { lock.synchronize { count += 1 } }
  end
end
threads.each(&:join)
puts count

totals = 4.times.map { |n| Thread.new { (1..10).sum + n } }.map(&:value)
puts totals.inspect
```

Output:
```text
4000
[55, 56, 57, 58]
```

Question: CRuby runs one thread of Ruby code at a time. Why can shared data still get corrupted, and when do threads help?
Answer: A step such as count += 1 is a read and a write, and Ruby can switch threads between them, so you still need a Mutex. Threads help when the work waits for the network or a disk, because the lock is released while waiting.
