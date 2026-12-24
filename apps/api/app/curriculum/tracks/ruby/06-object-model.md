---
title: The object model and metaprogramming
level: advanced
---

## Singleton classes and what self means
You already know that Ruby walks through the ancestors to find a method. One piece was missing: before the class, Ruby looks into a hidden class that belongs to the single object. If you understand this **singleton class**, then class methods, `extend` and `class << self` are no longer special rules. They are one idea.

### A method for one object

```ruby
order = "order 7"
other = "order 8"

def order.shout = "#{upcase}!"

puts order.shout
puts other.respond_to?(:shout)
puts order.singleton_methods.inspect
puts order.singleton_class.instance_methods(false).inspect
```

Output:
```text
ORDER 7!
false
[:shout]
[:shout]
```

`def order.shout` puts the method into the singleton class of that one object. The object still says that its class is `String`.

### Class methods are singleton methods

A class is an object too, an instance of the class `Class`. So it can have a singleton class. When you write `def self.build`, you add a method to the singleton class of the class object. That is all a class method is.

```ruby
module Findable
  def find(id) = "#{name} #{id}"
end

class Order
  extend Findable

  def self.build = new

  class << self
    def today = "orders of today"

    private

    def secret = "hidden"
  end
end

class SpecialOrder < Order; end

puts Order.find(3), Order.today
puts Order.singleton_methods(false).sort.inspect
puts Order.respond_to?(:secret)
puts SpecialOrder.build.class
puts Order.class, Class.superclass, Order.singleton_class.include?(Findable)
```

Output:
```text
Order 3
orders of today
[:build, :today]
false
SpecialOrder
Class
Module
true
```

- `extend` includes a module in the singleton class.
- `class << self` opens the singleton class, so several class methods can be written together, and `private` works there. `private` has **no effect** on a method written as `def self.build`. For that form, use `private_class_method :build`.
- Class methods are inherited, because the singleton class of the child has the singleton class of the parent as its parent.

### What self is

`self` is the object that receives calls without a name in front. It depends on where you are:

| Place | self |
|---|---|
| top of a file | an object called `main` |
| in `class Order ... end` | the class `Order` |
| in an instance method | the object the method was called on |
| in `def self.build` | the class |
| in a block | the same as outside the block, unless the method changes it |

```ruby
class Demo
  puts self
  @setting = "belongs to the class"

  def self.setting = @setting
  def setting = @setting.inspect

  def blocks = [1].map { self.class }
end

puts Demo.setting, Demo.new.setting
puts Demo.new.blocks.inspect
```

Output:
```text
Demo
belongs to the class
nil
[Demo]
```

The body of a class is normal code that runs from top to bottom, with `self` as the class. That is why `attr_reader :name` works: it is a call of a method on the class. It also explains the two variables called `@setting`. One belongs to the class object and the other, which was never set, to the instance. Instance variables on the class are a good place for settings of a class. They are not shared with child classes, in contrast to `@@variables`.

### Classes stay open

You can open any class again and add methods, also `String`:

```ruby
class String
  def words = split.length
end
puts "to be or not".words

module Shouting
  refine String do
    def shout = "#{upcase}!"
  end
end

using Shouting
puts "hey".shout
```

Output:
```text
4
HEY!
```

Changing classes of others is called **monkey patching**. It affects the whole program, and two libraries can overwrite each other's methods without any message. A **refinement** limits the change to files that say `using`. In application code, a plain method that takes the string is nearly always better. If you must patch a library, put all patches into one place, and write down for which version they are.

### How constants are found

For a constant such as `Limit`, Ruby looks first in the surrounding `module` and `class` bodies as they are written, then in the ancestors, then in `Object`. So `module Shop; class Order` sees constants of `Shop`, but `class Shop::Order` does not. This difference surprises people who shorten their code.

### Exercise

Give one object `settings`, a plain `Object.new`, two methods: `theme`, which returns `"dark"`, and `theme=`, which changes it. Other objects must not have them.

### Solution

```ruby
settings = Object.new
class << settings
  attr_writer :theme

  def theme = @theme || "dark"
end

puts settings.theme
settings.theme = "light"
puts settings.theme
puts Object.new.respond_to?(:theme)
```

Output:
```text
dark
light
false
```

`class << settings` opens the singleton class of the object, and `attr_writer` works there as in any class.

### Key points

- Each object can have a singleton class, which is searched before its class.
- A class method is a method in the singleton class of the class object.
- `private` does not affect `def self.x`. Use `private_class_method` or `class << self`.
- The body of a class is running code, with `self` as the class.

### Questions

Question: What is a class method in Ruby, seen from the inside?
Answer: It is a normal method that lives in the singleton class of the class object. Ruby looks there first when you call a method on the class. extend does the same with the methods of a module.

Question: You wrote private above def self.build, but build can still be called from outside. Why?
Answer: private changes the visibility of instance methods that are defined after it. def self.build goes into the singleton class, which is not affected. Use private_class_method or define it inside class << self.

Question: What is the difference between @count in a class body and @@count?
Answer: @count in the class body is an instance variable of the class object itself, and child classes have their own. @@count is shared by the class, its children and all their instances, so a child can change it for everyone.

Question: What is monkey patching, and what are its risks?
Answer: It means opening an existing class, often from Ruby or a gem, and changing or adding methods. The change is global, can conflict with other libraries and can break with the next version. Refinements limit it, and a separate method avoids it.

## Metaprogramming with care
In Ruby, code can write code. That is how `attr_reader`, the columns of a Rails model and the words of RSpec come to be. You should be able to read such code, to write small pieces of it, and to know when a normal method is better.

### Call methods by name

```ruby
Report = Struct.new(:title, :pages)
report = Report.new("Sales", 12)

%i[title pages].each { |field| puts "#{field}: #{report.public_send(field)}" }
puts report.respond_to?(:price)
```

Output:
```text
title: Sales
pages: 12
false
```

`public_send` calls a method whose name is a value. `send` also reaches private methods, so prefer the first. If the name comes from a user, compare it with a list first. Otherwise a visitor could call `destroy` or worse.

### Define methods

```ruby
class Settings
  def self.option(name, default:)
    define_method(name) { @values.fetch(name, default) }
    define_method("#{name}=") { |value| @values[name] = value }
    options << name
  end

  def self.options = @options ||= []

  option :theme, default: "dark"
  option :size, default: 12

  def initialize = @values = {}
end

settings = Settings.new
settings.size = 14
puts settings.theme, settings.size
puts Settings.options.inspect
```

Output:
```text
dark
14
[:theme, :size]
```

`option` is a class method that runs while the class body is read. `define_method` creates a method from a block. The block is a closure, so it remembers `name` and `default`. A method like `option` is often called a **class macro**. `has_many` and `validates` in Rails are the same thing.

### method_missing

If no method is found, Ruby calls `method_missing` with the name and the arguments:

```ruby
class Config
  def initialize(data) = @data = data

  def method_missing(name, *args)
    return super unless @data.key?(name) && args.empty?

    @data[name]
  end

  def respond_to_missing?(name, include_private = false)
    @data.key?(name) || super
  end
end

config = Config.new({ host: "db1" })
puts config.host, config.respond_to?(:host)
begin
  config.hots
rescue NoMethodError => error
  puts error.name
end
```

Output:
```text
db1
true
hots
```

Three rules: always call `super` for names you do not know, or typing mistakes vanish. Always define `respond_to_missing?` too, so that `respond_to?` and `method` tell the truth. And prefer `define_method` when the names are known in advance, because real methods are faster, appear in lists and are easier to find.

### Change self for a block

`instance_eval` runs a block with another `self`. Small languages, called **DSLs**, are built this way:

```ruby
class Menu
  attr_reader :lines

  def self.build(&block)
    menu = new
    menu.instance_eval(&block)
    menu
  end

  def initialize = @lines = []
  def dish(name, price:) = @lines << "#{name} #{price}"
end

menu = Menu.build do
  dish "Soup", price: 6
  dish "Fish", price: 14
end
puts menu.lines
```

Output:
```text
Soup 6
Fish 14
```

In the block, `dish` has no object in front, but `self` is the menu. The price of this comfort: instance variables of the caller are not visible in the block, since `@x` now means the menu's. A friendlier way is to pass the object to the block, `Menu.build { |m| m.dish ... }`.

### Hooks

Ruby calls certain methods on events: `inherited` when a class gets a child, `included` and `extended` for modules, `method_added` for new methods. Frameworks use `inherited` to register plug-ins:

```ruby
class Exporter
  def self.registry = @@registry ||= {}

  def self.inherited(child)
    super
    registry[child.name.downcase] = child
  end
end

class Csv < Exporter; end
class Pdf < Exporter; end
puts Exporter.registry.keys.inspect
```

Output:
```text
["csv", "pdf"]
```

### eval

`eval("...")` runs text as Ruby code. With text from outside, this gives an attacker the whole machine. There is almost always another way: `public_send`, `define_method`, `const_get` with a checked name, or a hash.

### When not to do it

Ask three questions. Can a new colleague find the method with a text search? Is the message clear when something goes wrong? Is the saving real? Three similar methods are often better than one clever macro. Metaprogramming pays off in libraries, where many users profit from it, and rarely in application code.

### Exercise

Write a class macro `counted :name` that wraps an existing method, so each call is counted, and `calls(:name)` on the object returns the number. Use `prepend` with a module that is made on the fly.

### Solution

```ruby
module CallCounter
  def counted(name)
    wrapper = Module.new do
      define_method(name) do |*args, **options, &block|
        call_counts[name] += 1
        super(*args, **options, &block)
      end
    end
    prepend wrapper
  end
end

class Search
  extend CallCounter

  def call_counts = @call_counts ||= Hash.new(0)
  def calls(name) = call_counts[name]

  def run(term) = "results for #{term}"
  counted :run
end

search = Search.new
search.run("tea")
puts search.run("milk"), search.calls(:run)
```

Output:
```text
results for milk
2
```

The module stands in front of the class, so its method runs first, and `super` calls the original with the same arguments.

### Key points

- `public_send` calls a method by name and respects visibility.
- `define_method` with a closure is the basis of class macros.
- With `method_missing`, call `super` for unknown names and define `respond_to_missing?`.
- Never run `eval` on text from outside, and prefer plain methods in applications.

### Questions

Question: Why must you define respond_to_missing? together with method_missing?
Answer: Otherwise the object answers calls that respond_to? denies. Code that asks first, and the method called method, would then treat the object wrongly. Both should follow the same rule.

Question: What is the difference between send and public_send?
Answer: send can call private and protected methods, and public_send only public ones. Use public_send, unless you break the visibility on purpose, for example in a test.

Question: What are the disadvantages of metaprogramming?
Answer: Methods cannot be found with a text search, backtraces and error messages become harder to read, editors and type checkers know less, and mistakes appear only at run time. It should save much more than it costs.

Question: What does instance_eval change for the block?
Answer: It changes self, so method calls without a receiver and instance variables refer to the given object. Local variables from outside are still visible, but the caller's instance variables are not.
