---
title: In depth
level: advanced
---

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

### Key points

- It is a normal method that lives in the singleton class of the class object.

### Questions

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

### Key points

- define_method creates real methods, so calls are faster, spelling mistakes raise an error and respond_to?

### Questions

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

### Key points

- A step such as count += 1 is a read and a write, and Ruby can switch threads between them, so you still need a Mutex.

### Questions

Question: CRuby runs one thread of Ruby code at a time. Why can shared data still get corrupted, and when do threads help?
Answer: A step such as count += 1 is a read and a write, and Ruby can switch threads between them, so you still need a Mutex. Threads help when the work waits for the network or a disk, because the lock is released while waiting.
