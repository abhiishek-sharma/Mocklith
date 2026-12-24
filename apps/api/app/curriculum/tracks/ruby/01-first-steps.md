---
title: First steps
level: basic
---

## Run Ruby and meet its objects
Ruby is a language that puts the reader first. Code should say what it does with as little noise as possible. It is used for web applications, mostly with Rails, and for scripts, tools and automation. This lesson shows how to run it and the one idea that explains most of the language: everything is an object.

### Install and run

Use a version manager such as `rbenv`, `mise` or `asdf`, because projects need different Ruby versions, and the Ruby of your system belongs to the system.

```bash
ruby --version
ruby hello.rb
ruby -e 'puts 2 + 3'
irb
```

`ruby hello.rb` runs a file, `-e` runs a piece of code, and `irb` opens a prompt where you type code and see each result at once. Keep `irb` open while you learn.

```ruby
# hello.rb
name = "Asha"
visits = 3

puts "Hello, #{name}"
puts "Next visit: #{visits + 1}"
print "no line break "
print "here\n"
p name
```

Output:
```text
Hello, Asha
Next visit: 4
no line break here
"Asha"
```

- `#` starts a comment.
- A variable needs no declaration. Its name is written in `snake_case`.
- `#{...}` inside double quotes puts in the result of any expression. Single quotes keep the text as it is.
- `puts` prints with a line break, and `print` prints without one. `p` prints the value as you would write it in code, with quotes. Use `p` to look for mistakes, because `puts` shows `nil` and an empty string alike.
- Lines need no semicolon.

### Everything is an object

A number, a text, even "nothing" is an object, and you work with it by calling **methods**.

```ruby
puts 7.even?
puts "tea".upcase
puts(-5.abs)
puts 3.7.round
puts nil.to_a.length
puts 7.class
puts 7.respond_to?(:upcase)
puts 5.+(3)
```

Output:
```text
false
TEA
5
4
0
Integer
false
8
```

Even `5 + 3` is a method call: the object 5 receives the message `+` with the argument 3. The short form is only nicer to read. This means that your own classes can define `+` or `==` too.

Three habits of names tell you what a method does:

- A name that ends in `?` answers a question, normally with true or false.
- A name that ends in `!` is the more dangerous form. `sort` returns a new array, and `sort!` changes the array itself.
- A name that ends in `=` sets a value.

Parentheses around arguments are optional. `puts "x"` and `puts("x")` are the same. Leave them out for `puts` and similar commands, and write them when a line could be misread.

### What counts as true

Only `nil` and `false` count as false. **Everything else is true**, also `0`, `""` and `[]`. This catches everybody who comes from another language.

```ruby
puts 0 ? "zero is true" : "zero is false"
text = ""
puts text ? "empty text is true" : "false"
name = nil
puts name&.upcase.inspect
puts name || "guest"
name ||= "Ben"
puts name
```

Output:
```text
zero is true
empty text is true
nil
guest
Ben
```

- `&.` is safe navigation: it calls the method only if the object is not nil, and otherwise gives nil.
- `a || b` gives `a` if it counts as true, and otherwise `b`.
- `name ||= "Ben"` assigns only if the variable is nil or false.

So to test for an empty list, write `if list.empty?` and not `if !list`.

### Find help

`7.methods.sort` lists the methods of an object, and `ri String#sub` shows the documentation in the terminal. `object.method(:name).source_location` tells you in which file a method is defined. That is helpful in large projects.

### Exercise

The variable `email` holds `"  Mina@Example.com "`. Print it without spaces and in lower case. Then print the length of the result.

### Solution

```ruby
email = "  Mina@Example.com "
clean = email.strip.downcase
puts clean
puts clean.length
```

Output:
```text
mina@example.com
16
```

Methods can be chained, because each one returns a new object. `email` itself is unchanged.

### Key points

- Every value is an object, and operators are methods too.
- Only `nil` and `false` count as false. `0`, `""` and `[]` are true.
- `?` marks a question and `!` the more dangerous form of a method.
- Use `p` for looking at values, since it shows nil and quotes.

### Questions

Question: Which values count as false in a Ruby condition, and why does this catch newcomers?
Answer: Only nil and false. In many other languages zero, empty strings or empty lists are false too, so code such as if list does not check for emptiness in Ruby. You must call empty? instead.

Question: What is the difference between puts, print and p?
Answer: puts calls to_s and adds a line break, print adds none, and p shows the inspect form with quotes and returns the value. p is best for debugging, because nil and an empty string look different.

Question: What does the exclamation mark in a method name mean?
Answer: It is a convention that marks the more dangerous of two versions, often the one that changes the object itself, such as sort! next to sort. The language does not enforce it.

## Strings, symbols and numbers
Programs mostly move text around: names, messages, files. Ruby's strings have a method for almost everything. Next to them stands a second kind of name, the symbol, and knowing when to use which is one of the first interview questions.

### Work with strings

```ruby
line = "sku-7; Desk lamp ;40"
sku, title, price = line.split(";").map(&:strip)

puts sku.upcase
puts title.sub("Desk", "Floor")
puts title[0, 4], title[-1]
puts price.to_i + 2
puts format("%-10s|%6.2f", title, price.to_f)
puts title.include?("lamp") && sku.start_with?("sku-")
puts "=" * 10
```

Output:
```text
SKU-7
Floor lamp
Desk
p
42
Desk lamp | 40.00
true
==========
```

`map(&:strip)` calls `strip` on every part. You will learn this form soon. `title[0, 4]` takes 4 characters from position 0, and `-1` means the last one. `format` builds text from a pattern: `%-10s` fills to 10 characters, and `%6.2f` gives two decimals.

| Method | Does |
|---|---|
| `strip`, `chomp` | remove spaces at the ends, or one line break |
| `sub`, `gsub` | replace the first match, or all |
| `split`, `lines`, `chars` | cut into an array |
| `tr("a-z", "b-z")` | replace character by character |
| `center(20)`, `ljust(20)`, `rjust(20)` | fill to a width |
| `length`, `bytesize` | characters, bytes |
| `squeeze(" ")` | make repeated spaces one |

Strings can hold several lines. A **heredoc** with `<<~` removes the common spaces at the start:

```ruby
name = "Omar"
text = <<~TEXT
  Dear #{name},
    your order is ready.
TEXT
puts text
```

Output:
```text
Dear Omar,
  your order is ready.
```

### Strings can change

A string is a mutable object. `<<` adds to the object itself, and `+` makes a new one.

```ruby
a = "tea"
b = a
b << " cup"
puts a

c = a + "!"
puts a.equal?(b), a.equal?(c)

SIZE = "large".freeze
begin
  SIZE << "r"
rescue FrozenError => error
  puts error.class
end
```

Output:
```text
tea cup
true
false
FrozenError
```

Both names pointed at one object, so `a` changed too. `freeze` forbids changes. Many files start with the comment `# frozen_string_literal: true`, which freezes all string literals of the file. That avoids accidental changes and saves memory. To get a string that you can change, write `+"text"`, `String.new` or `"text".dup`.

### Symbols

A **symbol**, such as `:paid`, is a name. It cannot change, and the same symbol is always the same object. Two strings with the same letters are normally two objects.

```ruby
puts :paid.equal?(:paid)
puts "paid".dup.equal?("paid".dup)
puts "paid".to_sym == :paid, :paid.to_s
puts "paid" == :paid
```

Output:
```text
true
false
true
paid
false
```

Use symbols for fixed names in your code: keys, options, states, names of methods. Use strings for text that people write or read. A symbol and a string are never equal, and this causes the classic mistake with hashes in the next lesson.

### Numbers

```ruby
puts 7 / 2, -7 / 2, 7 % 3
puts 7.fdiv(2), 7 / 2.0
puts 2**100
puts 0.1 + 0.2 == 0.3
puts 1_000_000.digits.length
puts "12abc".to_i, "abc".to_i
begin
  Integer("12abc")
rescue ArgumentError => error
  puts error.message
end
puts 10.clamp(1, 5), 3.between?(1, 5)
```

Output:
```text
3
-4
1
3.5
3.5
1267650600228229401496703205376
false
7
12
0
invalid value for Integer(): "12abc"
5
true
```

- Dividing two integers gives an integer, rounded **down**, so `-7 / 2` is -4. Use `fdiv` or a float for the exact result.
- Integers grow as large as needed.
- Floats are not exact. For money, use whole cents or `BigDecimal`.
- `to_i` never fails and may give 0 for nonsense. `Integer(...)` raises an error. For input, prefer the strict form, or `Integer(text, exception: false)`, which gives nil.

### Exercise

Write a method `initials(name)` that returns the first letters in upper case. `initials("mina  de vries")` returns `"M.D.V."`.

### Solution

```ruby
def initials(name)
  name.split.map { |part| "#{part[0].upcase}." }.join
end

puts initials("mina  de vries")
```

Output:
```text
M.D.V.
```

`split` without an argument cuts at any amount of white space, so the double space does no harm.

### Key points

- `<<` changes a string, and `+` makes a new one.
- A symbol is an unchangeable name, always the same object. A string is text.
- A string and a symbol with the same letters are not equal.
- Integer division rounds down, and `Integer(...)` is strict where `to_i` is forgiving.

### Questions

Question: What is the difference between a string and a symbol?
Answer: A string is text that can usually change, and two equal strings are normally two objects. A symbol is a fixed name that cannot change, and each symbol exists once. Use symbols for keys and options and strings for text from people or files.

Question: What does the comment # frozen_string_literal: true do?
Answer: It freezes all string literals in the file, so changing one raises a FrozenError. The same literal can then share one object, which saves memory. Use dup or a unary plus for a string that you want to change.

Question: Why prefer Integer(text) over text.to_i for input from users?
Answer: to_i silently returns 0 for text without a number and reads only the start of "12abc". Integer raises an ArgumentError, or returns nil with exception: false, so wrong input is noticed.

## Arrays and hashes
Almost every program holds lists and lookups. Ruby has an array for the first and a hash for the second. Both come with a rich set of methods, so you rarely write a counting loop by hand.

### Arrays

```ruby
colors = ["red", "green"]
colors << "blue"
colors.unshift("black")
puts colors[0], colors[-1], colors.length
puts colors[1..2].inspect, colors.first(2).inspect
puts colors[10].inspect

words = %w[tea coffee water]
first, *rest = words
puts first, rest.inspect
puts ([1, 2] + [2, 3]).inspect, ([1, 2] | [2, 3]).inspect
puts ([1, 2] & [2, 3]).inspect, ([1, 2] - [2, 3]).inspect
puts words.join(", "), words.index("water")
```

Output:
```text
black
blue
4
["red", "green"]
["black", "red"]
nil
tea
["coffee", "water"]
[1, 2, 2, 3]
[1, 2, 3]
[2]
[1]
tea, coffee, water
2
```

- `<<` or `push` adds at the end, `pop` removes there, and `unshift` and `shift` work at the start.
- `1..2` is a **range** with both ends, and `1...3` leaves out the last number.
- Reading past the end gives `nil`, not an error. `fetch(10)` raises an error, and `fetch(10, "none")` gives a default.
- `%w[...]` is a short way to write a list of words. `%i[...]` makes symbols.
- `first, *rest = words` takes the array apart. The star collects the remainder.
- `|` joins without duplicates, `&` keeps the common items, and `-` removes.

### Hashes

A **hash** maps keys to values and remembers the order in which you added them.

```ruby
user = { name: "Mina", age: 31 }
user[:city] = "Oslo"
puts user[:name], user[:phone].inspect
puts user.fetch(:phone, "none")
puts user.key?(:age), user.length
puts user.keys.inspect

user.each do |key, value|
  puts "#{key}: #{value}"
end

stock = { "tea" => 4, "coffee" => 0 }
puts stock["tea"]
stock.delete("coffee")
puts stock.to_a.inspect
```

Output:
```text
Mina
nil
none
true
3
[:name, :age, :city]
name: Mina
age: 31
city: Oslo
4
[["tea", 4]]
```

`name: "Mina"` is a short way to write `:name => "Mina"`. The key is the **symbol** `:name`. With `=>` you can use any object as a key.

The most common mistake with hashes is the wrong kind of key:

```ruby
require "json"

data = JSON.parse('{"id": 7}')
puts data[:id].inspect
puts data["id"]
puts JSON.parse('{"id": 7}', symbolize_names: true)[:id]

begin
  data.fetch(:id)
rescue KeyError => error
  puts error.message
end
```

Output:
```text
nil
7
7
key not found: :id
```

Parsed JSON has string keys. `data[:id]` finds nothing and returns nil without any warning. `fetch` raises an error, so use it whenever a key **must** be there. For nested data, `data.dig("user", "address", "city")` gives nil if any step is missing.

### Default values

```ruby
counts = Hash.new(0)
"to be or not to be".split.each { |word| counts[word] += 1 }
puts counts["be"], counts["never"]

groups = Hash.new { |hash, key| hash[key] = [] }
[["Oslo", 1], ["Rome", 2], ["Oslo", 3]].each { |city, n| groups[city] << n }
puts groups["Oslo"].inspect

wrong = Hash.new([])
wrong["a"] << 1
puts wrong["b"].inspect, wrong.length
```

Output:
```text
2
0
[1, 3]
[1]
0
```

`Hash.new(0)` returns 0 for missing keys, which is ideal for counting. For lists you need the form with a block, which makes a **new** array for each key. `Hash.new([])` uses one shared array for all keys and never stores it, so the item for "a" shows up under "b". This is a famous trap.

### Copies

Assigning an array or a hash does not copy it. `dup` makes a new one, but the items inside are shared. Methods without `!`, such as `sort` or `merge`, return new objects. `merge` lets the second hash win: `defaults.merge(options)`.

### Exercise

Write `invert_index(books)`, which takes `{ "Dune" => ["sand", "worm"], "Emma" => ["love"], "Mars" => ["sand"] }` and returns a hash from each word to the list of titles. Print the titles for "sand".

### Solution

```ruby
def invert_index(books)
  index = Hash.new { |hash, key| hash[key] = [] }
  books.each do |title, words|
    words.each { |word| index[word] << title }
  end
  index
end

books = { "Dune" => ["sand", "worm"], "Emma" => ["love"], "Mars" => ["sand"] }
puts invert_index(books)["sand"].inspect
```

Output:
```text
["Dune", "Mars"]
```

The default block creates the list on first use, so the loop needs no `if`.

### Key points

- Reading a missing index or key gives nil. `fetch` raises an error or gives your default.
- `:id` and `"id"` are different keys, and parsed JSON has string keys.
- `Hash.new(0)` is for counting, and `Hash.new { |h, k| h[k] = [] }` is for lists.
- `dup` copies one level only.

### Questions

Question: You parse JSON and data[:name] is nil although the name is there. What is wrong?
Answer: Parsed JSON has string keys by default, and a symbol is a different key from a string with the same letters. Read data["name"], or ask the parser for symbol keys. Using fetch would have shown the mistake as an error.

Question: What is wrong with Hash.new([])?
Answer: All missing keys return the same array object, and it is never stored in the hash. Appending to one key therefore shows up for every missing key. Use the block form, which creates and stores a new array for each key.

Question: When do you use fetch instead of square brackets?
Answer: When the key must exist. fetch raises a KeyError that names the key, while square brackets return nil, and the program fails later in another place. fetch can also take a default value.

## Conditions, loops and methods
Ruby reads almost like English: `return if order.nil?`, `puts name unless name.empty?`. This lesson covers the control flow and the ways to define a method, including named arguments, which you will use every day.

### Conditions

```ruby
total = 80
member = true

shipping = if total >= 100
             0
           elsif member && total >= 50
             3
           else
             6
           end
puts shipping

puts "free" if shipping.zero?
puts "not free" unless shipping.zero?
```

Output:
```text
3
not free
```

`if` is an expression: it has a value, which you can assign. The form at the end of a line suits one short statement. `unless` means "if not". Do not combine it with `else`, since nobody reads that well.

Use `&&`, `||` and `!`. The words `and`, `or` and `not` bind more weakly than `=`, which leads to surprises.

### case

```ruby
def describe(value)
  case value
  when nil then "nothing"
  when 0 then "zero"
  when 1..9 then "small"
  when Integer then "number"
  when /\A\d+\z/ then "digits as text"
  when "yes", "y" then "agreed"
  else "other"
  end
end

puts [nil, 0, 5, 500, "42", "y", 1.5].map { |v| describe(v) }.join(", ")
```

Output:
```text
nothing, zero, small, number, digits as text, agreed, small
```

`case` compares with the method `===`, which each class defines in its own way. A range asks "is it inside?", a class asks "is it one of mine?", and a regular expression asks "does it match?". The first branch that fits wins.

### Loops

Rubyists loop over things with `each` and `times` and use `while` rarely.

```ruby
3.times { |i| print i, " " }
puts
1.step(10, 3) { |n| print n, " " }
puts
%w[a b].each_with_index { |letter, i| print i, letter, " " }
puts

n = 100
n /= 3 while n > 10
puts n

result = [4, 8, 15].each do |x|
  next if x == 4
  break x * 10 if x > 5
end
puts result
```

Output:
```text
0 1 2 
1 4 7 10 
0a 1b 
3
80
```

`next` goes on with the next round, and `break` leaves the loop. `break` can carry a value, which becomes the result of the call. `loop do ... end` runs until a `break`.

### Define methods

```ruby
def price(net, rate = 0.25, *extras, currency: "EUR", round: true)
  total = net * (1 + rate) + extras.sum
  total = total.round if round
  "#{total} #{currency}"
end

puts price(100)
puts price(100, 0.1, 5, 6)
puts price(99.5, currency: "NOK", round: false)

def area(width:, height:) = width * height
puts area(height: 2, width: 5)

begin
  area(width: 5)
rescue ArgumentError => error
  puts error.message
end
```

Output:
```text
125 EUR
121 EUR
124.375 NOK
10
missing keyword: :height
```

- The value of the last expression is returned. `return` is needed only to leave early.
- `rate = 0.25` is a default value.
- `*extras` collects any further arguments into an array.
- `currency:` is a **keyword argument** with a default. `width:` without a value is required.
- `def area(...) = ...` is the short form for one expression.
- `**options` would collect further keywords into a hash, and `&block` a block.

Use keyword arguments as soon as a method has more than two parameters, or when the call would not explain itself. `transfer(5, 7)` tells you nothing. `transfer(from: 5, to: 7)` does.

In a call, `*list` spreads an array into arguments, and `**hash` spreads a hash into keywords. Since Ruby 3, a hash at the end is no longer turned into keywords on its own, so `area({ width: 1, height: 2 })` fails and `area(**size)` works.

### Several values

`return low, high` gives back an array, and `low, high = range(list)` takes it apart. For more than two values, return an object with names.

### Exercise

Write `ticket_price(age:, student: false)`. Children under 6 pay 0, people under 18 and students pay 5, and all others pay 10. Use early returns.

### Solution

```ruby
def ticket_price(age:, student: false)
  return 0 if age < 6
  return 5 if age < 18 || student

  10
end

puts ticket_price(age: 4)
puts ticket_price(age: 30, student: true)
puts ticket_price(age: 30)
```

Output:
```text
0
5
10
```

Each special case leaves at once, so the normal price stands alone at the end.

### Key points

- `if` and `case` are expressions with a value.
- `case` uses `===`, so ranges, classes and patterns all work in `when`.
- A method returns its last expression.
- Prefer keyword arguments when a call would not explain itself.

### Questions

Question: What does the operator === do in Ruby?
Answer: It asks whether a value fits a pattern, and each class defines what that means. A class checks whether the value is an instance, a range whether it lies inside, and a regular expression whether it matches. case uses it for every when.

Question: What is the difference between positional and keyword arguments?
Answer: Positional arguments are matched by their order, and keyword arguments by their name, so their order is free and the call explains itself. A keyword without a default is required, and leaving it out raises an ArgumentError.

Question: What does a Ruby method return if it has no return statement?
Answer: The value of the last expression that was run. So a method that ends with puts returns nil, and that sometimes causes a nil where the caller expected a value.
