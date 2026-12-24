---
title: Closures, enumerators and lazy work
level: intermediate
---

## Blocks as objects: procs and lambdas
A block is not an object. It exists only during the call. But sometimes you want to keep a piece of code: a rule for later, a list of steps, an answer to an event. Ruby has the class `Proc` for that, in two versions: **procs** and **lambdas**. Their small differences are among the most common Ruby interview questions.

```ruby
double = ->(n) { n * 2 }
add = lambda { |a, b| a + b }
show = proc { |a, b| "#{a.inspect} #{b.inspect}" }

puts double.call(4), double.(5), double[6]
puts add.call(1, 2)
puts show.call(1), show.call(1, 2, 3), show.call([7, 8])
begin
  add.call(1)
rescue ArgumentError => error
  puts error.message
end
puts double.lambda?, show.lambda?
```

Output:
```text
8
10
12
3
1 nil
1 2
7 8
wrong number of arguments (given 1, expected 2)
true
false
```

`->(n) { ... }` is the usual way to write a lambda. `.call`, `.()` and `[]` all run it.

### Two differences

**Arguments.** A lambda checks their number, like a method. A proc fills missing ones with nil, ignores extra ones and takes a single array apart. Blocks behave like procs. That is why `hash.map { |key, value| ... }` works, although each item is one array.

**return.** In a lambda, `return` leaves only the lambda. In a proc or a block, it leaves the **method in which the block was written**:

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

def first_even(list)
  list.each { |n| return n if n.even? }
  nil
end

puts with_lambda
puts with_proc
puts first_even([3, 8, 10])
```

Output:
```text
after the lambda
1
8
```

`first_even` shows that this is useful in blocks. To leave only the current round of a block with a value, use `next`. If a proc with `return` runs after its method has already ended, Ruby raises a `LocalJumpError`.

| Point | Lambda | Proc and block |
|---|---|---|
| Number of arguments | checked | not checked |
| `return` | leaves the lambda | leaves the surrounding method |
| Written as | `->(x) { }`, `lambda { }` | `proc { }`, a block |

Use lambdas when you store code. They behave like small methods.

### From block to object and back

`&` converts in both directions:

```ruby
class Button
  def initialize = @handlers = []

  def on_click(&block)
    @handlers << block
  end

  def click(name) = @handlers.each { |handler| handler.call(name) }
end

button = Button.new
button.on_click { |name| puts "hello #{name}" }
shout = ->(name) { puts name.upcase }
button.on_click(&shout)
button.click("mina")

puts [1, 2].map(&20.method(:+)).inspect
```

Output:
```text
hello mina
MINA
[21, 22]
```

In a definition, `&block` turns the block into a `Proc` object, or nil if there is none. In a call, `&shout` turns the object into a block. `method(:name)` gives an existing method as an object. `yield` is a little faster than `&block`, so use `&block` only if you store the block or pass it on.

### Closures remember variables

```ruby
def counter
  count = 0
  increase = -> { count += 1 }
  read = -> { count }
  [increase, read]
end

increase, read = counter
3.times { increase.call }
puts read.call

prices = [100, 200]
rate = 2
convert = ->(price) { price * rate }
rate = 3
puts prices.map(&convert).inspect
```

Output:
```text
3
[300, 600]
```

The method `counter` has ended, but its variable lives on, because the two lambdas hold it. They share the **variable itself** and not a copy of its value. So the later change of `rate` is seen. A closure also keeps large objects alive that it can see, which is one way to waste memory in a long-running program.

### Small tools

`curry` fixes arguments step by step: `add.curry[10]` is a function that adds 10. `>>` and `<<` combine functions:

```ruby
clean = :strip.to_proc >> :downcase.to_proc >> ->(s) { s.tr(" ", "-") }
puts clean.call("  Green Tea ")
```

Output:
```text
green-tea
```

### Exercise

Write `memoize(function)`, which takes a lambda with one argument and returns a new lambda that remembers its results. Show with a `puts` that the original runs only once for the same argument.

### Solution

```ruby
def memoize(function)
  results = {}
  ->(n) { results.fetch(n) { results[n] = function.call(n) } }
end

square = memoize(->(n) { puts "working"; n * n })
puts square.call(4)
puts square.call(4)
```

Output:
```text
working
16
16
```

The hash lives in the closure. `fetch` with a block also handles results that are nil or false correctly, which `results[n] ||= ...` does not.

### Key points

- A lambda checks its arguments, and `return` leaves only the lambda.
- A proc or a block is loose with arguments, and `return` leaves the surrounding method.
- `&` turns a block into an object in a definition and an object into a block in a call.
- Closures share variables, not copies of values.

### Questions

Question: What are the differences between a proc and a lambda?
Answer: A lambda checks the number of arguments, and return leaves only the lambda. A proc ignores extra arguments, fills missing ones with nil, and its return leaves the method in which it was defined. Both are objects of the class Proc.

Question: A method with a return inside an each block stops the whole method. Why does that happen?
Answer: A return in a block or a proc returns from the method in which the block was written, not only from the block. To leave just the current step use next, or use a lambda, where return leaves only the lambda.

Question: A lambda uses a variable that is changed after the lambda was created. Which value does it see?
Answer: The new one. A Ruby closure holds the variable itself, not a copy of its value at the time of creation. In a language or a construct that copies values, the answer would be the old one.

## Enumerators and lazy chains
`map` and `select` build a complete new array at each step. For a list of a hundred items that is perfect. For a file with ten million lines it wastes memory, and for an endless sequence it never ends. Enumerators and `lazy` let you process items one at a time.

### Make your own class enumerable

Define `each`, include `Enumerable`, and your class has `map`, `select`, `sum`, `sort_by` and the others:

```ruby
class Countdown
  include Enumerable

  def initialize(from) = @from = from

  def each
    return to_enum(:each) { @from } unless block_given?

    @from.downto(1) { |n| yield n }
  end
end

count = Countdown.new(4)
puts count.select(&:even?).inspect
puts count.sum, count.include?(3), count.first(2).inspect
puts count.each.with_index(1).map { |n, i| n * i }.inspect
puts count.each.size
```

Output:
```text
[4, 2]
10
true
[4, 3]
[4, 6, 6, 4]
4
```

Without a block, `each` returns an **enumerator**: an object that knows how to loop but has not started. The block given to `to_enum` tells its size. This is the same convention as in Ruby's own classes.

### Step through by hand

An enumerator can be asked for the next value from outside:

```ruby
enum = [10, 20].each
puts enum.next, enum.peek, enum.next
begin
  enum.next
rescue StopIteration
  puts "finished"
end

fibonacci = Enumerator.new do |out|
  a, b = 0, 1
  loop do
    out << a
    a, b = b, a + b
  end
end
puts fibonacci.take(8).inspect
puts fibonacci.next, fibonacci.next, fibonacci.next
```

Output:
```text
10
20
20
finished
[0, 1, 1, 2, 3, 5, 8, 13]
0
1
1
```

The block of `Enumerator.new` contains an endless loop. That is fine, because it stops at each `out << a` until the next value is wanted. Inside, Ruby uses a fiber for this. `Enumerator.produce(1) { |n| n * 2 }` is a short way to write a sequence in which each value follows from the last.

### lazy

```ruby
first = (1..Float::INFINITY).lazy.map { |n| n * n }.select(&:even?).first(3)
puts first.inspect

log = []
[1, 2, 3, 4].lazy
            .map { |n| log << "map #{n}"; n * 10 }
            .select { |n| log << "select #{n}"; n > 10 }
            .first(1)
puts log.join(", ")
```

Output:
```text
[4, 16, 36]
map 1, select 10, map 2, select 20
```

The log shows the order of work. Without `lazy`, `map` would run for all four items before `select` starts. With `lazy`, each item goes through the whole chain, and the work stops as soon as `first(1)` is satisfied. Items 3 and 4 were never touched.

A lazy chain does nothing until you ask for results with `first(n)`, `to_a`, `force` or `each`. To write a large file in a memory-saving way, combine it with `File.foreach`:

```ruby
require "stringio"

input = StringIO.new("INFO a\nERROR b\nINFO c\nERROR d\nERROR e\n")
errors = input.each_line.lazy
              .select { |line| line.start_with?("ERROR") }
              .map { |line| line.split.last }
puts errors.first(2).inspect
puts input.lineno
```

Output:
```text
["b", "d"]
4
```

Only four lines were read, because two errors were found by then. With a real file you would write `File.foreach(path).lazy`.

### When not to use it

Each step of a lazy chain adds work per item. For small arrays, the plain version is clearly faster and easier to debug. Use `lazy` when the source is large or endless, or when you stop early. Methods that need all items, such as `sort`, `sum` and `group_by`, end the lazy world, because they must see everything.

### Process in groups

For databases and services, groups are often better than single items: `each_slice(500) { |rows| insert(rows) }`. It works on every enumerable and keeps only one group in memory.

### Exercise

Find the first three numbers above 100 that are divisible by 7 and whose digits add up to an even number.

### Solution

```ruby
result = (101..).lazy
                .select { |n| (n % 7).zero? }
                .select { |n| n.digits.sum.even? }
                .first(3)
puts result.inspect
```

Output:
```text
[105, 112, 147]
```

`(101..)` is a range without an end. Without `lazy`, the first `select` would never finish.

### Key points

- Define `each` and include `Enumerable` to get all its methods.
- An enumerator holds a loop that has not started. `next` asks for one value.
- `lazy` passes one item at a time through the chain and stops early.
- For small arrays, lazy chains are slower than plain ones.

### Questions

Question: When does adding lazy to a chain help, and when does it not?
Answer: It helps when the source is huge or endless, or when you need only the first few results, because items are processed one at a time. For small arrays it usually adds cost without any gain.

Question: What must your class do to get map, select and sort_by?
Answer: Define a method each that yields every item, and include Enumerable. For sorting without a block, min and max, the items must also support <=>.

Question: Why do methods such as each return an enumerator when they are called without a block?
Answer: So that the loop can be used later or combined, for example each.with_index(1) or each_slice(2).map. The enumerator stores the object and the method and runs the loop when values are needed.
