---
title: Going further
level: intermediate
---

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

### Key points

- Include puts the module after the class in the lookup order, so the class's own method wins.

### Questions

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

### Key points

- A return in a block or a proc returns from the method in which the block was written, not only from the block.

### Questions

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

### Key points

- It helps when the source is huge or endless, or when you need only the first few results, because items are processed one at a time.

### Questions

Question: When does adding lazy to a chain help, and when does it not?
Answer: It helps when the source is huge or endless, or when you need only the first few results, because items are processed one at a time. For small arrays it usually adds cost without any gain.
