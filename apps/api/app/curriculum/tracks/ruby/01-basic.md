---
title: The basics
level: basic
---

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

### Key points

- Only nil and false.

### Questions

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

### Key points

- The method that receives the block closes the file when the block ends, even if the block raises an error.

### Questions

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

### Key points

- Parsed JSON has string keys by default, and a symbol is a different key from a string with the same letters.

### Questions

Question: You parse JSON and data[:name] is nil although the name is there. What is wrong?
Answer: Parsed JSON has string keys by default, and a symbol is a different key from a string with the same letters. Read data["name"], or ask the parser for symbol keys. Using fetch would have shown the mistake as an error.
