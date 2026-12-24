---
title: Project and interview preparation
level: advanced
---

## Project part 1: a tiny web framework with a routing DSL
You will build a small web framework in fewer than a hundred lines. It uses almost everything from this course: blocks, closures, modules, metaprogramming and tests. Afterwards you will also understand what Rails and Sinatra do underneath.

### The agreement called Rack

Ruby web servers and Ruby frameworks do not know each other. They agree on one simple rule, named **Rack**: an application is any object with a method `call`. It receives a hash that describes the request, and returns an array with three parts: the status, a hash of headers and a body that can be looped over with `each`.

```ruby
app = lambda do |env|
  text = "You asked for #{env["PATH_INFO"]}"
  [200, { "content-type" => "text/plain" }, [text]]
end

status, headers, body = app.call({ "PATH_INFO" => "/tea" })
puts status, headers["content-type"]
body.each { |part| puts part }
```

Output:
```text
200
text/plain
You asked for /tea
```

A lambda is a complete web application. You can test it by calling it with a hash, and no server is needed. Everything else is comfort on top of this rule.

### What we want to write

```ruby
class Shop < TinyWeb
  get("/") { "Welcome" }

  get("/products/:id") do
    "Product #{params[:id]}"
  end
end
```

So `get` must be a class method that takes a path and a block and stores both. When a request comes, the framework finds the route whose pattern fits and runs its block. In the block, `params` must be available, although it has no object in front. That means that the block has to run with another `self`.

### The code

```ruby
class TinyWeb
  Route = Data.define(:verb, :pattern, :action)

  class << self
    def routes = @routes ||= []

    %w[GET POST DELETE].each do |verb|
      define_method(verb.downcase) do |path, &action|
        source = path.gsub(/:(\w+)/, '(?<\1>[^/]+)')
        routes << Route.new(verb, /\A#{source}\z/, action)
      end
    end

    def call(env) = new(env).respond
  end

  attr_reader :params

  def initialize(env)
    @env = env
    @params = {}
    @status = 200
  end

  def status(code) = @status = code

  def respond
    self.class.routes.each do |route|
      next unless route.verb == @env["REQUEST_METHOD"]
      next unless (match = route.pattern.match(@env["PATH_INFO"]))

      @params = match.named_captures.transform_keys(&:to_sym)
      body = instance_exec(&route.action)
      return [@status, { "content-type" => "text/plain" }, [body]]
    end
    [404, { "content-type" => "text/plain" }, ["Not found"]]
  end
end

class Shop < TinyWeb
  get("/") { "Welcome" }
  get("/products/:id") { "Product #{params[:id]}" }
  post("/products") do
    status 201
    "Created"
  end
end

requests = [%w[GET /], %w[GET /products/7], %w[POST /products], %w[GET /nope]]
requests.each do |verb, path|
  code, _, body = Shop.call({ "REQUEST_METHOD" => verb, "PATH_INFO" => path })
  puts "#{verb} #{path} -> #{code} #{body.first}"
end
```

Output:
```text
GET / -> 200 Welcome
GET /products/7 -> 200 Product 7
POST /products -> 201 Created
GET /nope -> 404 Not found
```

Go through the interesting parts.

- `class << self` holds the class methods. A loop defines `get`, `post` and `delete` with `define_method`, because they differ only in the verb.
- `routes` uses an instance variable of the class. So each application has its own list. With `@@routes`, two applications in one program would share their routes.
- `/products/:id` becomes a regular expression with a **named group**: `(?<id>[^/]+)`. `\A` and `\z` make sure that the whole path fits.
- `call` creates a **new object for each request**. This matters. Servers use threads, and if one object served all requests, `@params` of one visitor would overwrite those of another.
- `instance_exec` runs the block with `self` set to this object. So `params` and `status` work in the block.

Look at one danger: `source` is put into a regular expression, so characters such as `.` in a path have a special meaning. A finished version would treat the fixed parts with `Regexp.escape`.

### Exercise

`get("/files/:name")` should also deliver a query parameter: for `/files/a?size=5`, the server passes `QUERY_STRING` as `"size=5"`. Write a method `query` that turns the string into a hash with symbol keys. Use `URI.decode_www_form` from the standard library.

### Solution

```ruby
require "uri"

def query(text)
  URI.decode_www_form(text).to_h.transform_keys(&:to_sym)
end

puts query("size=5&name=green+tea").values_at(:size, :name).inspect
puts query("").empty?
```

Output:
```text
["5", "green tea"]
true
```

In `respond` you would write `@params = query(@env["QUERY_STRING"].to_s).merge(captures)`. The values from the path come last, so a visitor cannot replace the id with a query parameter. Note that turning any input into symbols is acceptable in modern Ruby, because such symbols can be collected again.

### Key points

- A Rack application is any object with `call(env)` that returns status, headers and body.
- Class macros store blocks, and `instance_exec` runs them with the request object as `self`.
- Create a new object for each request, so threads do not share data.
- Settings on the class belong in instance variables of the class, not in `@@`.

### Questions

Question: What is Rack, and what does a Rack application look like?
Answer: It is the agreement between Ruby web servers and frameworks. An application responds to call, takes a hash with the request and returns an array of status, headers and a body. Any server that follows it can run any framework that follows it.

Question: Why does the framework create a new object for each request?
Answer: The object keeps data of the request in instance variables. Servers handle several requests in threads at the same time, so a shared object would mix the data of different visitors.

Question: How can the block of a route call params without an object?
Answer: The framework runs the block with instance_exec, which sets self to the request object. A method call without a receiver goes to self, so params finds the method of that object.

## Project part 2: middleware, JSON and tests
The framework answers requests. Now it gets what real applications need: layers around the application, JSON, error handling, a place for data that is safe with threads, and tests.

### Middleware

Because an application is only an object with `call`, you can wrap one in another. The outer one looks at the request, passes it on and looks at the answer. This is **middleware**, and `super` in a module works by the same idea.

```ruby
class Logger
  def initialize(app, out:)
    @app = app
    @out = out
  end

  def call(env)
    status, headers, body = @app.call(env)
    @out << "#{env["REQUEST_METHOD"]} #{env["PATH_INFO"]} #{status}"
    [status, headers, body]
  end
end

class Rescue
  def initialize(app) = @app = app

  def call(env)
    @app.call(env)
  rescue StandardError => error
    warn "#{error.class}: #{error.message}" if ENV["DEBUG"]
    [500, { "content-type" => "text/plain" }, ["Something went wrong"]]
  end
end

class Builder
  def self.app(&) = new.tap { |b| b.instance_eval(&) }.to_app

  def initialize = @layers = []
  def use(layer, **options) = @layers << [layer, options]
  def run(app) = @app = app

  def to_app
    @layers.reverse.reduce(@app) do |app, (layer, options)|
      layer.new(app, **options)
    end
  end
end

lines = []
broken = ->(env) { env["PATH_INFO"] == "/bad" ? raise("oops") : [200, {}, ["ok"]] }
app = Builder.app do
  use Logger, out: lines
  use Rescue
  run broken
end

app.call({ "REQUEST_METHOD" => "GET", "PATH_INFO" => "/good" })
app.call({ "REQUEST_METHOD" => "GET", "PATH_INFO" => "/bad" })
puts lines
```

Output:
```text
GET /good 200
GET /bad 500
```

The layers are wrapped from the inside out, so the first `use` ends up outside. The logger stands outside of `Rescue`, and therefore it sees the status 500 and not an exception. In the other order, the failed request would be missing in the log. `(layer, options)` in the block takes each pair apart.

This is how a file `config.ru` works, with which every Ruby web server starts an application. The visitor sees a plain message, and the details go to the log.

### Data shared by threads

A real application uses a database. For now, a store in memory is enough, and it must be safe with threads:

```ruby
require "json"

class ProductStore
  def initialize
    @lock = Mutex.new
    @products = {}
  end

  def add(name)
    @lock.synchronize do
      id = @products.length + 1
      @products[id] = { id:, name: }.freeze
    end
  end

  def all = @lock.synchronize { @products.values }
end

store = ProductStore.new
20.times.map { |n| Thread.new { store.add("p#{n}") } }.each(&:join)
puts store.all.length, store.all.map { |p| p[:id] }.uniq.length
puts JSON.generate(store.add("tea"))
```

Output:
```text
20
20
{"id":21,"name":"tea"}
```

`length + 1` and the write must happen as one step. Without the mutex, two threads could get the same id. `{ id:, name: }` is short for `{ id: id, name: name }`. The rows are frozen, so nobody outside changes them.

### JSON in and out

Add two methods to the framework: one parses the body, and one writes JSON.

```ruby
def json_body
  JSON.parse(@env["rack.input"].read, symbolize_names: true)
rescue JSON::ParserError
  halt 400, "The body is not valid JSON"
end

def halt(code, message)
  throw :halt, [code, { "content-type" => "text/plain" }, [message]]
end
```

`throw` leaves all inner calls at once and goes to the matching `catch(:halt) { ... }`, which you put around the body of `respond`. `throw` and `catch` are made for such a planned early exit, and exceptions are made for errors.

### Test it

```ruby
require "minitest/autorun"
require "stringio"

class ShopTest < Minitest::Test
  def request(verb, path, body: "")
    Shop.call({
      "REQUEST_METHOD" => verb, "PATH_INFO" => path,
      "rack.input" => StringIO.new(body)
    })
  end

  def test_shows_a_product
    status, _, body = request("GET", "/products/7")

    assert_equal 200, status
    assert_equal "Product 7", body.first
  end

  def test_an_unknown_path_is_not_found
    assert_equal 404, request("GET", "/nope").first
  end

  def test_a_path_must_fit_completely
    assert_equal 404, request("GET", "/products/7/extra").first
  end
end
```

`StringIO` behaves like a file in memory. No server, no network, and the whole suite takes milliseconds. In real projects, the gem `rack-test` offers the same with nicer methods.

### Run it

Put `run Shop` into `config.ru`, add the gems `rack` and `puma`, and start `bundle exec puma`. Puma uses several threads, and that is why the new object per request and the mutex matter.

### Exercise

Write a middleware `Auth` that lets a request pass only if `HTTP_AUTHORIZATION` is `Bearer s3cret-example`, and otherwise returns 401. The token comes in as an option. Where in the list of layers does it belong?

### Solution

```ruby
require "openssl"

class Auth
  def initialize(app, token:)
    @app = app
    @expected = "Bearer #{token}"
  end

  def call(env)
    given = env["HTTP_AUTHORIZATION"].to_s
    if OpenSSL.secure_compare(given, @expected)
      @app.call(env)
    else
      [401, {}, ["Login needed"]]
    end
  end
end

app = Auth.new(->(_env) { [200, {}, ["ok"]] }, token: "s3cret-example")
puts app.call({}).first
puts app.call({ "HTTP_AUTHORIZATION" => "Bearer s3cret-example" }).first
```

Output:
```text
401
200
```

It belongs inside the logger and the error handler, so refused requests are logged, and before everything that does work. `secure_compare` takes the same time for every wrong token.

### Key points

- Middleware is an object that wraps another object with `call`.
- The first layer in the list is the outermost.
- Protect shared data with a mutex, and make rows unchangeable.
- With Rack, the whole application can be tested by calling a method.

### Questions

Question: In which order do Rack middlewares run?
Answer: The first one in the list is the outermost. It sees the request first and the response last. So a logger placed first can also record answers that an inner error handler has made.

Question: When would you use throw and catch in Ruby?
Answer: For a planned early exit through several levels of calls, such as stopping a request with a certain answer. They are not for errors. Exceptions carry a class, a message and a backtrace, and are made for that.

Question: Why are tests of a Rack application so simple?
Answer: The application is an object with one method. A test calls it with a hash and checks the returned array, so no server, port or network is needed.

## Tricky Ruby questions
Many interviews contain small programs with the question "what is printed, and why?". Decide on your answer before you read on. The reason matters more than the result.

### Objects and changes

```ruby
def change(text, list)
  text << "!"
  text = "new"
  list += [3]
  list << 4
end

word = +"hi"
numbers = [1, 2]
change(word, numbers)
puts word, numbers.inspect

grid = Array.new(2, [])
grid[0] << 1
puts grid.inspect
puts Array.new(2) { [] }.tap { |g| g[0] << 1 }.inspect
```

Output:
```text
hi!
[1, 2]
[[1], [1]]
[[1], []]
```

Ruby passes a reference to the object **by value**. `text << "!"` changes the shared object. `text = "new"` only moves the local name. `list += [3]` creates a new array first, so the later `<<` touches only the copy. `Array.new(2, [])` puts the same array in twice, and the form with a block makes two.

### Truth and nil

```ruby
puts nil.to_a.inspect, nil.to_s.empty?, nil.to_i
a = false
a ||= "default"
puts a
hash = { on: false }
puts hash[:on] || "missing"
puts hash.fetch(:on, "missing")
x = 5 if false
puts x.inspect
```

Output:
```text
[]
true
0
default
missing
false
nil
```

`||` treats false like nil. For settings that may be false, use `fetch` or `key?`. In the last case, `x` exists and is nil, because Ruby's parser saw the assignment, although it never ran.

### Blocks and precedence

```ruby
def show(value = nil)
  block_given? ? "block" : value.inspect
end

puts show([1, 2].map { |n| n * 2 })
puts [1, 2, 3].each_slice(2).to_a.inspect
result = [3, 1].sort.reverse.map do |n|
  n + 1
end
puts result.inspect
puts [1, 2, 3].inject { |a, b| a * b }

flag = true and false
puts flag
puts (not true).inspect
```

Output:
```text
[2, 4]
[[1, 2], [3]]
[4, 2]
6
true
false
```

`puts [1, 2].map do |n| ... end` is a well-known trap: the block with `do` belongs to `puts` and not to `map`, so an enumerator is printed. Braces bind to the nearest call. `and` binds more weakly than `=`, so `flag` is true.

### Classes

```ruby
class Parent
  @@count = 0
  LIMIT = 1
  def self.count = @@count
  def limit = LIMIT
  def self_limit = self.class::LIMIT
end

class Child < Parent
  @@count = 5
  LIMIT = 2
end

puts Parent.count
puts Child.new.limit, Child.new.self_limit
puts Child.superclass.superclass, Child.instance_methods(false).inspect
puts 5.frozen?, :a.frozen?, "a".dup.frozen?, nil.frozen?
```

Output:
```text
5
1
2
Object
[]
true
true
false
true
```

The class variable is shared, so the child changed the value of the parent. A constant is looked up where the method is **written**, so `limit` gives 1. `self.class::LIMIT` starts at the class of the object and gives 2.

### Questions with short answers

| Question | Short answer |
|---|---|
| `include` or `extend`? | instance methods, or methods of this one object |
| `nil?`, `empty?`, `blank?` | is nil, has no items, Rails only: nil, empty or only spaces |
| `map!`? | changes the array itself |
| `dup` or `clone`? | `clone` also copies the frozen state and singleton methods |
| `load` or `require`? | every time, or once |
| `Set` or `Array`? | no duplicates and fast lookup, or order and position |
| `==` or `equal?` | same value, or same object |
| `yield` or `block.call`? | same effect, and `yield` needs no object |
| `attr_accessor`? | defines a reader and a writer |
| duck typing? | what counts is which methods an object has, not its class |

### Exercise

What does this print? `a = [1, 2, 3]; a.each { |n| a.delete(n) }; puts a.inspect`

### Solution

```ruby
a = [1, 2, 3]
a.each { |n| a.delete(n) }
puts a.inspect
```

Output:
```text
[2]
```

`each` counts positions. After 1 is deleted, 2 moves to position 0, but the loop goes on with position 1, which is now 3. Never change an array while you loop over it. `a.reject! { ... }` or `a.clear` is right.

### Key points

- Ruby passes references by value: changing the object is seen, a new assignment is not.
- `||` cannot tell false from nil, and `fetch` can.
- `do ... end` binds to the first call in the line, and braces to the nearest.
- Constants are looked up where the method is written, and class variables are shared with child classes.

### Questions

Question: Is Ruby pass by value or pass by reference?
Answer: A method receives a copy of the reference to the object. It can change the object, and the caller sees that. Assigning a new object to the parameter changes only the local name. Many people call this passing references by value.

Question: What is the difference between dup and clone?
Answer: Both make a shallow copy. clone also keeps the frozen state and the singleton methods of the object, and dup does not. Objects inside are shared in both cases.

Question: What does puts [1, 2].map do |n| n * 2 end print?
Answer: It prints an enumerator, not the doubled numbers. A do block binds to the first method in the line, which is puts, so map is called without a block. Use braces, or store the result in a variable first.

## Ruby interview scenarios
Later interview rounds ask how you would solve a problem. Good answers have the same form: ask one or two questions, name the options, choose one with a reason, and say how you would test it. Here are typical cases with full answers.

### Write a rate limiter

"Allow each user five calls per minute." First ask: one process or many servers? Is it bad if a few calls more slip through? Then write the simple version:

```ruby
class RateLimiter
  NOW = -> { Process.clock_gettime(Process::CLOCK_MONOTONIC) }

  def initialize(limit:, seconds:, clock: NOW)
    @limit = limit
    @seconds = seconds
    @clock = clock
    @calls = Hash.new { |hash, key| hash[key] = [] }
    @lock = Mutex.new
  end

  def allow?(user)
    @lock.synchronize do
      now = @clock.call
      times = @calls[user]
      times.shift while times.any? && times.first <= now - @seconds
      next false if times.length >= @limit

      times << now
      true
    end
  end
end

time = 0
limiter = RateLimiter.new(limit: 2, seconds: 60, clock: -> { time })
puts [0, 10, 20, 61].map { |t| time = t; limiter.allow?("mina") }.inspect
puts limiter.allow?("omar")
```

Output:
```text
[true, true, false, true]
true
```

Explain the choices. It keeps the times of the last calls, so it is exact at every moment, which a counter per calendar minute is not. The clock is passed in, so the test needs no waiting. The mutex makes it safe with threads. Then name the limits: users who never return stay in the hash, so old entries must be removed, and with several servers the data must move to Redis, for example with a sorted set per user.

### Clean up a method with ten conditions

You are shown a method that calculates shipping with nested `if` for each country and customer type. Say what you would do, in this order:

1. Write tests that fix the present behavior, also the strange parts.
2. Turn the special cases at the top into early returns.
3. Move data into data: a frozen hash from country to price replaces a chain of `when`.
4. If the **behavior** differs per type, make small classes with one method, chosen from a hash.
5. Stop when the next change would be easy. Do not build a system for cases that nobody asked for.

### A worker uses more and more memory

First, is it a leak or a high level that stays? Look at the curve over a day. Then compare the number of objects after some hundred jobs with `ObjectSpace.count_objects`, or take two heap dumps and see which class grows and which line created the objects. Usual finds are a constant that collects data, a cache without a limit or a large file that is read at once. Until it is fixed, restart workers after a number of jobs. Say clearly that this only hides the cause.

### Threads or processes for this job?

"We import 10,000 pictures: download, make small, upload." The two transfers are waiting, and making small is calculation. So use a pool of threads for the transfers. If the resizing runs in a C library that gives the lock back, or in a separate program, the same threads will do. Otherwise start several processes. Measure with a hundred pictures before you decide the numbers, and make each step repeatable, so a crash does not start everything again.

### Would you use Ruby here?

Ruby is strong when the business logic changes often, when a small team must deliver quickly, and for web applications, automation and tools. It is weaker for heavy calculation, for services in which every megabyte counts, and where a compiler must prove types in a very large code base. A calm answer with both sides makes a better impression than praise.

### Talk about your own code

Prepare two stories. One is about a hard bug: how it showed, how you narrowed it down, what the cause was and what now prevents it. The other is about a decision that you would make differently today. Use concrete facts, such as the number of requests or the time saved, and say "I" for what you did yourself.

### Exercise

You review this code. Name four problems: `def self.find_all(names) = names.map { |n| eval("User.find_by_name('#{n}')") rescue nil }`

### Solution

- `eval` with a name from outside lets an attacker run any code. Call the method normally, `find_by(name: n)`.
- `rescue nil` hides every error, also a failed database, and the caller sees only nil.
- One query per name is an N+1 problem. Use `where(name: names)`.
- The result contains nil for missing users, and the name `find_all` does not say that. Return only what was found, or raise an error with the missing names.

### Key points

- Ask about scale and failure before you write code.
- Pass in the clock and protect shared state, and say where the simple version ends.
- Refactor only with tests that fix the present behavior.
- Weigh Ruby's strengths and limits honestly.

### Questions

Question: How would you test a rate limiter without waiting a minute?
Answer: Pass the clock in as an argument. The test uses a lambda that returns a variable, sets the time to any value and checks the result. The production code passes a monotonic clock.

Question: How do you refactor a long method that has no tests?
Answer: First write tests that record what it does now, including odd cases. Then change it in small steps: early returns, named helper methods, data in a hash. Run the tests after each step, and keep changes of behavior in separate commits.

Question: Your in-memory rate limiter works on one server. What changes with four servers?
Answer: Each server would count for itself, so a user gets up to four times the limit. The counts must live in a shared store such as Redis, and check and update must happen in one atomic step there, for example with a script.
