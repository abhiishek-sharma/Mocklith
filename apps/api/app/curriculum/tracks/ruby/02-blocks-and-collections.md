---
title: Blocks and collections
level: basic
---

## Pass a block to a method
You want to do something with every item of a list, or run some code between opening and closing a file. The surrounding steps are always the same, and only the middle differs. Ruby has a special tool for exactly this: a **block**, a piece of code that you hand to a method.

```ruby
[1, 2, 3].each do |n|
  puts n * 10
end

puts [1, 2, 3].map { |n| n * n }.inspect
```

Output:
```text
10
20
30
[1, 4, 9]
```

A block stands after the call, between `do` and `end` or between braces. The names between the bars are its parameters. By habit, braces are for one line and `do ... end` for several. The method decides when to run the block, how often and with which values.

### Write a method that takes a block

`yield` runs the block. It passes values in and gives back the value of the block.

```ruby
def with_log(name)
  puts "start #{name}"
  result = yield 10
  puts "end #{name}"
  result
end

answer = with_log("sum") { |start| start + 5 }
puts answer

def repeat(times)
  return to_enum(:repeat, times) unless block_given?

  i = 0
  while i < times
    yield i
    i += 1
  end
end

repeat(2) { |i| puts "round #{i}" }
puts repeat(3).map { |i| i * 2 }.inspect
```

Output:
```text
start sum
end sum
15
round 0
round 1
[0, 2, 4]
```

`yield` without a block raises a `LocalJumpError`, so check `block_given?` if the block is optional. `to_enum` returns an **enumerator**, an object that can run the loop later. That is why Ruby's own methods, such as `each`, can be called without a block and chained: `each.with_index(1)`.

### Blocks and resources

This pattern guarantees that something is cleaned up:

```ruby
def open_door
  puts "open"
  yield
ensure
  puts "close"
end

begin
  open_door { raise "tripped" }
rescue RuntimeError => error
  puts error.message
end
```

Output:
```text
open
close
tripped
```

`ensure` runs in every case, also after an error. `File.open("x.txt") { |file| ... }` works like this and closes the file when the block ends. Database transactions and locks use the same form.

### A block sees the variables around it

```ruby
total = 0
[5, 7].each { |n| total += n }
puts total

x = 1
[9].each { |n; x| x = n }
puts x

[1].each { inside = "only here" }
puts defined?(inside).inspect
```

Output:
```text
12
1
nil
```

A block can read and change variables from outside. This is called a **closure**. New variables in the block do not exist after it. `|n; x|` declares `x` as local to the block, which is rarely needed.

A method started with `def` is different. It does **not** see the local variables around it.

### Short forms

- `names.map(&:upcase)` means `names.map { |name| name.upcase }`. The `&` turns the symbol into a block that calls the method of that name.
- `[1, 2].map { _1 * 2 }` uses `_1` for the first parameter. Since Ruby 3.4 you can also write `it`, as in `map { it * 2 }`. Use these only in very short blocks.
- `list.each(&method(:puts))` passes an existing method as the block.

A method can also take the block as an object with a parameter `&block`, to store it or to pass it on. A later lesson covers this.

### Exercise

Write `measure(label, clock)` that runs a block and prints `label: 3` with the time it took, then returns the value of the block. `clock` is an object with `call` that gives the current time as a number. Test it with a false clock that returns 10 and then 13.

### Solution

```ruby
def measure(label, clock)
  start = clock.call
  result = yield
  puts "#{label}: #{clock.call - start}"
  result
end

times = [10, 13]
clock = -> { times.shift }
puts measure("work", clock) { "done" }
```

Output:
```text
work: 3
done
```

`-> { ... }` makes a small function object. In production you would pass a clock that calls `Process.clock_gettime(Process::CLOCK_MONOTONIC)`, which, unlike `Time.now`, never jumps backward.

### Key points

- A block is code that a method runs with `yield`.
- The block's last value is the result of `yield`.
- With `ensure`, a method can clean up after the block, also when it fails.
- A block sees outside variables, and a method does not.

### Questions

Question: Why is File.open with a block safer than opening a file and calling close yourself?
Answer: The method that receives the block closes the file when the block ends, even if the block raises an error. If you call close yourself, an error before that line leaves the file open.

Question: What does &:upcase mean in names.map(&:upcase)?
Answer: The ampersand turns the symbol into a block by calling to_proc on it. The resulting block calls the method upcase on each item, so it is the same as map { |name| name.upcase }.

Question: Can a method started with def use a local variable defined just above it?
Answer: No. def opens a new scope and sees only its parameters, its own variables, instance variables and constants. A block, in contrast, is a closure and sees the variables around it.

## Transform, choose and combine with Enumerable
A page needs the names of the paid orders, grouped by city and sorted by total. With loops you would write twenty lines and three helper variables. Ruby has the module **Enumerable**, a collection of some sixty methods for everything you can loop over: arrays, hashes, ranges, files and your own classes.

### The everyday methods

```ruby
Order = Struct.new(:id, :city, :total, :paid)
orders = [
  Order.new(1, "Oslo", 40, true),
  Order.new(2, "Rome", 25, false),
  Order.new(3, "Oslo", 90, true)
]

puts orders.select(&:paid).map(&:id).inspect
puts orders.reject(&:paid).length
puts orders.sum(&:total)
puts orders.find { |o| o.total > 50 }.id
puts orders.max_by(&:total).id
puts orders.group_by(&:city).transform_values(&:count).to_a.inspect
puts orders.sort_by { |o| [-o.total, o.city] }.map(&:id).inspect
puts orders.partition(&:paid).map(&:length).inspect
puts orders.any? { |o| o.total > 80 }, orders.all?(&:paid)
```

Output:
```text
[1, 3]
1
155
3
3
[["Oslo", 2], ["Rome", 1]]
[3, 1, 2]
[2, 1]
true
false
```

`Struct.new` makes a small class with named fields. A later lesson says more about it.

| You want | Use |
|---|---|
| a new list with changed items | `map`, `flat_map`, `filter_map` |
| some of the items | `select`, `reject`, `take_while`, `first(3)` |
| one item | `find`, `min_by`, `max_by` |
| one value from all | `sum`, `count`, `reduce` |
| a yes or no | `any?`, `all?`, `none?`, `include?` |
| groups | `group_by`, `partition`, `tally`, `chunk_while` |
| pieces | `each_slice(100)`, `each_cons(2)`, `zip` |
| a hash | `to_h`, `each_with_object`, `index_by` in Rails |
| order | `sort_by`, `sort`, `minmax`, `uniq` |

Some of these save a step: `filter_map` maps and drops nil and false, `tally` counts equal items, and `flat_map` maps and joins the resulting lists.

```ruby
puts %w[7 x 12].filter_map { |t| Integer(t, exception: false) }.inspect
puts %w[a b a].tally.to_a.inspect
puts [[1, 2], [3]].flat_map { |list| list.map { |n| n * 2 } }.inspect
puts [3, 5, 9].each_cons(2).map { |a, b| b - a }.inspect
puts %w[id name].zip([7, "Mina"]).to_h.length
```

Output:
```text
[7, 12]
[["a", 2], ["b", 1]]
[2, 4, 6]
[2, 4]
2
```

### reduce and each_with_object

`reduce` carries a value from item to item. The value of the block becomes the next one. `each_with_object` hands the **same** object to every round, which is better for filling a hash:

```ruby
puts [2, 3, 4].reduce(1) { |product, n| product * n }
puts [2, 3, 4].reduce(:+)

lengths = %w[tea milk].each_with_object({}) do |word, result|
  result[word] = word.length
end
puts lengths["milk"]
```

Output:
```text
24
9
4
```

With `reduce` and a hash you must return the hash at the end of the block, and people forget that. For sums, `sum` is clearer than `reduce`.

### Sort

`sort_by` takes a block that gives the value to compare. An array as this value sorts by several fields. For numbers, a minus sign turns the order around. For text, use `sort_by(...).reverse`, or `sort { |a, b| b.name <=> a.name }`. The operator `<=>` returns -1, 0 or 1. It returns nil when two values cannot be compared, and then `sort` raises an error, for example with nil in the list. Ruby's sort is not guaranteed to keep the order of equal items, so add a second field, such as the id, when it matters.

### Hashes

Hashes are enumerable too. The block receives key and value. `select`, `reject`, `min_by`, `sum` and `sort_by` work, and `transform_values`, `transform_keys` and `filter_map` are common. `map` on a hash returns an **array**, so add `to_h` when you want a hash again.

### Do not change what you loop over

Deleting items from an array inside its own `each` skips items. Use `reject` for a new list or `delete_if` to change the list itself.

### Exercise

For the text `"the cat and the dog and the bird"`, find the two most frequent words with their counts, the most frequent first. Print `the 3` and `and 2`.

### Solution

```ruby
text = "the cat and the dog and the bird"
top = text.split.tally.sort_by { |word, count| [-count, word] }.first(2)
top.each { |word, count| puts "#{word} #{count}" }
```

Output:
```text
the 3
and 2
```

`tally` gives a hash, and `sort_by` turns it into an array of pairs. The word is the second value, so that equal counts have a fixed order. `max_by(2) { |_, count| count }` is shorter when that does not matter.

### Key points

- Say what you want with `map`, `select`, `find`, `sum` and `group_by`, not how to loop.
- `filter_map`, `tally` and `flat_map` replace common two-step chains.
- `each_with_object` fills a hash without returning it each time.
- `map` on a hash gives an array.

### Questions

Question: What is the difference between map and each?
Answer: each runs the block for its effect and returns the original collection. map returns a new array with the values of the block. Using map only for its effect wastes an array and confuses the reader.

Question: What is the difference between select, find and detect?
Answer: select returns all items for which the block is true, as a new array. find returns the first such item and stops there, or nil if there is none. detect is another name for find.

Question: reduce fails with an undefined method for nil while you build a hash. What is the likely mistake?
Answer: The block did not return the hash. In reduce, the value of the block becomes the next accumulator, and an if without a match gives nil. Return the hash in the last line, or use each_with_object, which does not need it.

## Read and write files, text formats and time
Scripts are one of the best uses of Ruby: read a file, change something, write a report. The tools are part of the language or of the **standard library**, which you load with `require`.

### Files

```ruby
require "tempfile"

file = Tempfile.new("demo")
path = file.path

File.write(path, "first\nsecond\n")
File.open(path, "a") { |f| f.puts "third" }

puts File.read(path).length
puts File.readlines(path, chomp: true).inspect
File.foreach(path).with_index(1) do |line, number|
  puts "#{number}: #{line}" if line.include?("i")
end
puts File.exist?(path), File.extname("report.csv")
file.close!
puts File.exist?(path)
```

Output:
```text
19
["first", "second", "third"]
1: first
3: third
true
.csv
false
```

`File.read` and `File.readlines` load the whole file. `File.foreach` reads line by line, so a file of many gigabytes is no problem. `"a"` means append, `"w"` means write from the start and deletes the old content, and `"r"`, the default, means read.

`File.join("data", "in.csv")` builds a path, and `__dir__` is the folder of the current file. `Dir.glob("logs/**/*.log").sort` lists files by pattern. The order of `glob` is worth sorting when your output must be the same everywhere. `FileUtils`, after `require "fileutils"`, copies, moves and creates folders.

### CSV, JSON and YAML

```ruby
require "csv"
require "json"

text = <<~CSV
  name,amount
  Mina,30
  "Vries, Omar",12
CSV

rows = CSV.parse(text, headers: true, converters: :numeric)
puts rows.sum { |row| row["amount"] }
puts rows[1]["name"]

out = CSV.generate do |csv|
  csv << ["note", 5]
  csv << ['says "hi"', 7]
end
puts out

puts JSON.generate(rows.map(&:to_h))
```

Output:
```text
42
Vries, Omar
note,5
"says ""hi""",7
[{"name":"Mina","amount":30},{"name":"Vries, Omar","amount":12}]
```

Never split CSV with `split(",")`, because fields in quotes may contain commas. For large files use `CSV.foreach(path, headers: true)`. In recent Ruby versions, `csv` is a gem that you list in the project's `Gemfile`.

YAML is common for settings. Read it with `YAML.safe_load_file(path)`, which allows only simple types. A YAML or `Marshal` file from an unknown source can otherwise create objects of any class, and that can lead to running code.

### Regular expressions

```ruby
line = "2026-03-01 ERROR disk full code=28"

if (match = line.match(/(?<level>[A-Z]+) (?<text>.+) code=(?<code>\d+)/))
  puts match[:level], match[:text], match[:code].to_i
end
puts line =~ /ERROR/, line.match?(/warn/i)
puts line[/\d{4}/]
puts "a1b22".scan(/\d+/).inspect
puts "John Smith".sub(/(\w+) (\w+)/, '\2, \1')
```

Output:
```text
ERROR
disk full
28
11
false
2026
["1", "22"]
Smith, John
```

`match` returns an object with named groups, or nil. `match?` only answers yes or no and is the fastest. `scan` finds all matches. In Ruby, `^` and `$` mean the start and end of a **line**. To check a whole text, use `\A` and `\z`. A check of user input with `^` and `$` can be passed with a line break, which is a known security mistake.

### Time

```ruby
require "date"
require "time"

start = Time.utc(2026, 1, 31, 10, 0)
puts start.strftime("%d.%m.%Y %H:%M")
puts (start + 86_400).iso8601
puts Date.new(2026, 1, 31).next_month
puts (Date.new(2026, 3, 1) - Date.new(2026, 1, 31)).to_i
puts Time.iso8601("2026-01-31T12:00:00+02:00") == start
puts Date.parse("2026-02-01").sunday?
```

Output:
```text
31.01.2026 10:00
2026-02-01T10:00:00Z
2026-02-28
29
true
true
```

`Time` is a moment with a clock, and `Date` is a day. Adding a number to a `Time` adds seconds, and adding one to a `Date` adds days. Store moments in UTC, and exchange them in the ISO 8601 form.

### Scripts

`ARGV` holds the arguments of the command line, `ENV.fetch("API_URL")` reads an environment variable, `warn "text"` writes to the error stream, and `exit 1` tells the caller that something failed. `OptionParser` from the standard library handles options such as `--verbose`. To run another program, use `system("tar", "-xf", path)` with separate arguments. A single string goes through the shell, and a file name such as `x; rm -rf .` would then run as a command.

### Exercise

Lines of a log look like `GET /home 200 12ms`. From the text below, print the average time of the requests with status 200 as a whole number: `GET /home 200 12ms`, `GET /x 404 3ms`, `POST /buy 200 48ms`.

### Solution

```ruby
log = <<~LOG
  GET /home 200 12ms
  GET /x 404 3ms
  POST /buy 200 48ms
LOG

times = log.lines.filter_map { |line| line[/ 200 (\d+)ms/, 1]&.to_i }
puts times.sum / times.length
```

Output:
```text
30
```

`line[/pattern/, 1]` gives the first group or nil. `&.to_i` skips the nil, and `filter_map` drops it. With no matching line, the division would fail, so a real script checks `times.empty?`.

### Key points

- `File.foreach` reads line by line, and `File.read` loads everything.
- Use the CSV library, not `split`, and `YAML.safe_load_file` for YAML.
- `\A` and `\z` mark the whole text, and `^` and `$` mark lines.
- Give `system` separate arguments, so no shell reads them.

### Questions

Question: How do you process a very large file in Ruby?
Answer: Read it line by line with File.foreach, or CSV.foreach for CSV, and handle each line at once. File.read and readlines load the whole file into memory. The lines can be combined with lazy, so a chain also works one line at a time.

Question: Why is /^\d+$/ a bad check for user input?
Answer: In Ruby, ^ and $ match at line breaks, so a text with a valid first line and hostile text after it passes. Use \A and \z, which mean the start and the end of the whole string.

Question: Why is system("rm #{name}") dangerous?
Answer: The single string is run by a shell, so a name with a semicolon or other special characters can start further commands. Pass the arguments separately, as in system("rm", name), so they are never read by a shell.
