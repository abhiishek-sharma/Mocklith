---
title: Projects, checks, web services and a stock keeper
level: advanced
---

## Projects, tests and the daily workflow
A project needs a list of its libraries, a folder for the code and one for the tests. The command-line tools read all of this from a file named `deps.edn`.

### The project file

```clojure
{:paths ["src" "resources"]
 :deps {org.clojure/clojure {:mvn/version "1.12.0"}
        metosin/malli {:mvn/version "0.16.4"}}
 :aliases
 {:test {:extra-paths ["test"]
         :extra-deps {lambdaisland/kaocha {:mvn/version "1.91.1392"}}
         :main-opts ["-m" "kaocha.runner"]}
  :run {:main-opts ["-m" "shop.main"]}}}
```

The file is **EDN**, plain Clojure data. Libraries come from Maven Central and Clojars, and from Git repositories if you name a commit. An **alias** adds paths, libraries or a start command when you ask for it:

| Command | Effect |
|---|---|
| `clj -A:test` | a REPL that also has the test code |
| `clojure -M:run` | start `-main` in `shop.main` |
| `clojure -M:test` | run the tests |
| `clojure -X:build uber` | call a function by name |
| `clojure -X:deps tree` | show which library needs which |

The older tool **Leiningen**, with a `project.clj`, is still common. The ideas are the same. To ship a program, `tools.build` makes an **uberjar**, one file with your code and all libraries, that runs with `java -jar`.

### Tests

`clojure.test` is part of the language. `deftest` defines a test, `is` checks one expression, and `testing` adds a description.

```clojure
(require '[clojure.test :refer [deftest is testing run-tests]])

(defn fee [weight]
  (if (<= weight 5) 40 (+ 40 (* 8 (- weight 5)))))

(deftest fee-test
  (testing "small parcels cost the same"
    (is (= 40 (fee 1)))
    (is (= 40 (fee 5))))
  (testing "each extra kilogram costs 8"
    (is (= 64 (fee 8)))))

(println "checking the fee")
(run-tests)
```

Output:
```text
checking the fee

Testing user

Ran 1 tests containing 3 assertions.
0 failures, 0 errors.
```

The expected value comes first by habit. When `(= a b)` fails, the report shows both values. `(is (thrown? Exception (f)))` checks for an error. `are` checks many inputs with one template. In a project, the tests of `shop.fee` are in `test/shop/fee_test.clj`, in the namespace `shop.fee-test`. `use-fixtures` runs set-up code around tests.

Tests of pure functions need no set-up. For functions with effects, pass the effect as an argument. A function that takes `now` and `send!` as parameters is tested with a fixed date and a function that only collects its calls. `with-redefs` can replace a function for the time of a test, but it changes it for all threads, so it is a last resort.

The library `test.check` adds **property tests**: you state a rule, and it tries many random inputs and shrinks a failing one to a small case.

### Working with a running system

A larger program has parts with a life: a database pool, a web server, a scheduler. If you create them with `def`, loading a file opens connections, and you cannot restart them. Put them in a map that one function starts and another stops:

```clojure
(defn start [config]
  (let [db (connect (:db config))
        server (serve (make-handler db) (:port config))]
    {:db db :server server}))

(defn stop [{:keys [db server]}]
  (.stop server)
  (.close db))
```

Now you can restart everything from the REPL in a second. The libraries Integrant, Component and Mount do this for large systems and find the order by themselves.

### Tools

- **clj-kondo** checks code without running it: a wrong number of arguments, unused names, missing namespaces.
- **cljfmt** formats code.
- **CIDER** (Emacs), **Calva** (VS Code) and **Cursive** (IntelliJ) connect the editor to the REPL.
- `tap>` sends a value to a viewer such as Portal, which is better than `println` for large data.
- **Babashka** is a fast Clojure for scripts. It starts in a few milliseconds and has no need for the JVM.

### Common mistakes in the REPL

The REPL remembers what you deleted from the file. A function that you renamed still exists there under its old name, so the code works for you and fails for others. Run the tests in a fresh process before you commit. And if you evaluate a file from the middle, its new functions may be missing.

### Key points

- `deps.edn` lists paths, libraries and aliases.
- `deftest` and `is` are enough for most tests.
- Start and stop the running parts from one place, and not with `def`.
- Run tests in a fresh process, because the REPL keeps old definitions.

### Questions

Question: Your code works in the REPL but fails after a restart. What are likely reasons?
Answer: The REPL still has a definition that is no longer in the file, or a file was loaded in an order that a fresh start does not have. Often a require is missing, because the namespace happened to be loaded already. Restart often and run the tests in a new process.

Question: How do you test a function that sends an email and depends on the current time?
Answer: Split it. A pure function gets the data and the time and returns the mail as a map or nil. That is tested with plain values. The thin outer part gets the send function as an argument, and a test passes one that stores what it received.

Question: Why should a database connection not be created with def at the top of a file?
Answer: It opens when the file is loaded, also in tests and during a build, and it cannot be configured or closed cleanly. Create it in a start function, pass it to those who need it, and close it in a stop function.

## Describe and check your data
Plain maps are flexible, and nobody tells you when a key is wrong. The answer is not to give up maps. You write down the shape once and check it where data enters your program.

### clojure.spec

`clojure.spec` comes with the language. A **spec** is a rule for a value. It has a qualified name, and any function that answers yes or no can be a rule.

```clojure
(require '[clojure.spec.alpha :as s]
         '[clojure.string :as str])

(s/def ::email (s/and string? #(str/includes? % "@")))
(s/def ::age (s/int-in 18 120))
(s/def ::user (s/keys :req-un [::email] :opt-un [::age]))

(println (s/valid? ::user {:email "a@example.com"}))
(println (s/valid? ::user {:email "a@example.com" :age 7}))

(def problems
  (::s/problems (s/explain-data ::user {:email "x" :age 7})))
(println (map :in problems))
(println (s/conform (s/or :id int? :name string?) "li"))
```

Output:
```text
true
false
([:email] [:age])
[:name li]
```

- `::email` is short for `:user/email` here, a keyword with the current namespace.
- `s/keys` describes a map: `:req-un` lists required keys, and `:opt-un` optional ones. `un` means that the map uses the short keys, `:email` and not `:user/email`.
- `s/explain-data` returns the problems as data. `s/explain` prints them as text.
- `s/conform` also tells which alternative fitted.
- A map with extra keys is valid. This is on purpose, so that old code survives new fields.

`s/fdef` describes the arguments and the result of a function. With `instrument` from `clojure.spec.test.alpha`, wrong calls raise an error during development. From a spec, the library can also create examples with `gen` and use them for property tests.

### Malli

Many teams use the library **Malli** today. Its rules are plain data:

```clojure
(require '[malli.core :as m]
         '[malli.error :as me])

(def User
  [:map
   [:email [:re #".+@.+"]]
   [:age {:optional true} [:int {:min 18 :max 120}]]])

(m/validate User {:email "a@example.com" :age 30})
(me/humanize (m/explain User {:email "x"}))
```

`humanize` turns the problems into messages for people, one per key. Since a schema is data, you can build it with code, store it, or turn it into a JSON Schema. It also converts values, for example the text `"30"` from a form into a number.

### Where to check

1. **At the edge.** Check every request, every message and every file as it comes in, and return clear errors. Inside, trust the data.
2. **At important borders** between parts of a large program, in development and in tests.
3. **Not everywhere.** Checking inside each small function costs time and hides the logic.

A check answers "is this data acceptable?". It is good to convert at the same time: turn texts into dates and numbers once, and work with those. If the inside of your program still has `"30"` and 30 in the same field, you will meet strange bugs.

### Compared with static types

| Point | Static types | Specs and schemas |
|---|---|---|
| When checked | while compiling, everywhere | at run time, where you ask |
| What they can say | the kind of a value | also ranges, formats, relations |
| Cost | annotations, less freedom with data | time at run time, gaps if you forget |
| Help in the editor | strong | weaker |

Clojure people accept the risk in return for general functions and short code. Honest teams make up for it with checks at the edges, tests and work in the REPL.

### Rules between fields

Some rules concern more than one field, for example "the end is after the start". In spec you join them with `s/and`: first the `s/keys`, then a function that gets the whole map. In Malli it is `[:and [:map ...] [:fn ...]]`. Put such rules in the same place as the shape, so that a reader finds everything that must be true about an order in one spot.

### Exercise

Write a spec `::order` for maps with the required key `:items`, a collection of texts with at least one item, and the optional key `:note`, a text. Check `{:items ["pen"]}`, `{:items []}` and `{:note "x"}`. Hint: `s/coll-of` takes `:min-count`.

### Solution

```clojure
(require '[clojure.spec.alpha :as s])

(s/def ::items (s/coll-of string? :min-count 1))
(s/def ::note string?)
(s/def ::order (s/keys :req-un [::items] :opt-un [::note]))

(println (map #(s/valid? ::order %)
              [{:items ["pen"]} {:items []} {:note "x"}]))
```

Output:
```text
(true false false)
```

The second fails because the collection is empty, and the third because the required key is missing.

### Key points

- A spec or schema writes down the shape that a plain map does not show.
- Check and convert data at the edge, and trust it inside.
- `explain-data` and `humanize` tell what is wrong and where.
- Extra keys are allowed by default.

### Questions

Question: How do you live without static types in a large Clojure program?
Answer: Check data with spec or Malli where it enters and between large parts. Keep functions small and pure, test them, and use clj-kondo for wrong calls. The REPL shows real data at any point, which prevents many wrong guesses.

Question: Why does spec accept a map with unknown keys?
Answer: So that data can grow. A service can add a field, and older code that does not know it still works. If you must refuse unknown keys, for example in a public form, you check for them yourself, or use a closed map in Malli.

Question: Where would you put validation in a web service?
Answer: In one step right after the request is read, before the business code. It converts texts into numbers and dates, and answers with status 400 and a list of problems if something is wrong. The functions behind it can then rely on the shape.

## Web services, databases and ClojureScript
Clojure has no dominant framework. You put a service together from small libraries, and the parts between them are plain data. So the most important thing to learn is the shape of that data.

### Ring: a request is a map

In **Ring**, the common base for web code, a request is a map and a response is a map. A **handler** is a function from one to the other. You can test it without a server.

```clojure
(defn handler [{:keys [request-method uri]}]
  (if (= [:get "/health"] [request-method uri])
    {:status 200 :body "ok"}
    {:status 404 :body "not found"}))

(defn wrap-header [next-handler]
  (fn [request]
    (assoc-in (next-handler request) [:headers "x-app"] "shop")))

(def app (wrap-header handler))

(println (app {:request-method :get :uri "/health"}))
(println (:status (app {:request-method :get :uri "/x"})))
```

Output:
```text
{:status 200, :body ok, :headers {x-app shop}}
404
```

`wrap-header` is **middleware**: a function that takes a handler and returns a new handler with something added before or after. Sessions, sign-in, JSON and logging all work this way. Order matters. The outermost one sees the request first and the response last. For example, the part that catches errors must be outside everything that can fail.

A server library, such as the Jetty adapter or http-kit, calls your handler for each connection. Routes are usually data too, here with Reitit:

```clojure
(def routes
  [["/orders" {:get list-orders :post create-order}]
   ["/orders/:id" {:get show-order}]])
```

### Databases

`next.jdbc` runs SQL through the drivers of Java. Rows come back as maps with qualified keys such as `:orders/total`.

```clojure
(require '[next.jdbc :as jdbc])

(jdbc/execute! db ["select id, total from orders where user_id = ?" user-id])

(jdbc/with-transaction [tx db]
  (jdbc/execute! tx ["update stock set n = n - 1 where item = ?" item])
  (jdbc/execute! tx ["insert into orders (item) values (?)" item]))
```

The SQL and the values are separate, with `?` as the place for each value. So a user cannot inject SQL. Never build the text with `str` from input. **HoneySQL** describes queries as maps, which helps when parts of a query are optional. **HugSQL** keeps SQL in its own files. Use a connection pool such as HikariCP.

**Datomic** and **XTDB** are databases with the ideas of Clojure: facts are added and never overwritten, so you can ask how the data looked last week.

### ClojureScript

**ClojureScript** compiles to JavaScript, for browsers and Node. The language is nearly the same, without real threads and with JavaScript objects in place of Java ones: `(js/alert "hi")`, `(.-value element)`. The tool **shadow-cljs** builds it, uses packages from npm, and puts changes into the running page.

For user interfaces, **Reagent** wraps React. A component is a function that returns a vector, a form called **Hiccup**:

```clojure
(defn counter []
  (let [n (r/atom 0)]
    (fn []
      [:button {:on-click #(swap! n inc)} "Clicked " @n])))
```

When the atom changes, components that read it are drawn again. **re-frame** adds a clear flow for larger applications: events change one central state, and views read from it. Code that both sides need, such as checks, goes into `.cljc` files, which both compilers read.

### Running it

- Give the JVM a memory limit that fits the container, for example with `-XX:MaxRAMPercentage`.
- Compile the main namespace ahead of time for a faster start.
- Log data in place of sentences: `{:event :order-paid :id 7}`.
- A REPL connection to a running server is powerful. Never open its port to the outside, because whoever reaches it can run any code.

### Data formats between services

`clojure.data.json`, `cheshire` or `jsonista` turn JSON into maps and back. JSON has only text keys, so you say whether they should become keywords. Do this only for keys that you know, since every new keyword takes memory for a time. Between Clojure and ClojureScript you can use **EDN** or **Transit**, which keep keywords, sets and dates as they are.

### Exercise

Write middleware `wrap-errors` that returns `{:status 500 :body "sorry"}` when the inner handler throws. Test it with a handler that always throws, without a server.

### Solution

```clojure
(defn wrap-errors [next-handler]
  (fn [request]
    (try
      (next-handler request)
      (catch Exception _
        {:status 500 :body "sorry"}))))

(defn broken [_] (throw (ex-info "no database" {})))

(println ((wrap-errors broken) {:request-method :get :uri "/"}))
```

Output:
```text
{:status 500, :body sorry}
```

Real code would also log the error with its data. The user gets no details, because they could help an attacker.

### Key points

- Requests and responses are maps, and a handler is a function.
- Middleware wraps a handler, and the outermost runs first.
- Pass SQL values as parameters, and never join them into the text.
- ClojureScript shares the language and, with `.cljc`, also code.

### Questions

Question: What is middleware in Ring?
Answer: A function that takes a handler and returns a new one. It can change the request, the response or skip the inner handler, for example when a user is not signed in. The order decides which one sees the request first.

Question: Why are Ring applications easy to test?
Answer: The handler is a function from a map to a map. A test calls it with a small request map and compares the returned map. No server, port or browser is needed.

Question: How is ClojureScript different from Clojure?
Answer: It compiles to JavaScript and runs in browsers or Node. It has JavaScript numbers and objects in place of Java ones, and no threads, so refs, agents and blocking waits are missing. Core functions and collections are the same.

## Project: a stock keeper driven by events
You will build a program that reads lines such as `add pen 10` and `take pen 3`, keeps the stock and reports problems. It shows a design that many Clojure systems use. Every change is an **event**, plain data, and the state is the result of all events in order.

### Step 1: a line becomes an event

`parse-line` returns a map such as `{:kind :add :item "pen" :amount 10}`. Bad lines are not an exception. They become events of the kind `:invalid`, so the rest of the program can treat them like all others. `some->` guards against a missing number, and `parse-long` returns `nil` if the text is no number.

### Step 2: an event changes the state

`apply-event` takes the old state and an event and returns the new state. It is a multimethod on `:kind`. Nothing is changed in place and nothing is printed, so each rule can be tried alone in the REPL. Taking more than there is does not fail. It adds a line to `:problems`.

### Step 3: reduce does the rest

The whole program is `(reduce apply-event empty-state events)`. If you keep the events, you can compute the state for any moment, test a new rule on old data, or find out how a wrong number came about.

### Step 4: show it

`report` turns the state into one text. Only the last line prints.

```clojure
(ns shop.stock
  (:require [clojure.string :as str]))

(defn parse-line [line]
  (let [[kind item n] (str/split (str/trim line) #"\s+")
        amount (some-> n parse-long)]
    (if (and (#{"add" "take"} kind) item amount (pos? amount))
      {:kind (keyword kind) :item item :amount amount}
      {:kind :invalid :line line})))

(defmulti apply-event (fn [_state event] (:kind event)))

(defmethod apply-event :add [state {:keys [item amount]}]
  (update-in state [:stock item] (fnil + 0) amount))

(defmethod apply-event :take [state {:keys [item amount]}]
  (let [left (get-in state [:stock item] 0)]
    (if (< left amount)
      (update state :problems conj
              (str "only " left " " item " left, wanted " amount))
      (assoc-in state [:stock item] (- left amount)))))

(defmethod apply-event :invalid [state {:keys [line]}]
  (update state :problems conj (str "cannot read: " line)))

(def empty-state {:stock (sorted-map) :problems []})

(defn run [lines]
  (reduce apply-event empty-state (map parse-line lines)))

(defn report [{:keys [stock problems]}]
  (str/join "\n"
            (concat (for [[item n] stock] (format "%-6s %3d" item n))
                    problems)))

(println (report (run ["add pen 10"
                       "take pen 3"
                       "add cup 4"
                       "take cup 9"
                       "take hat 1"
                       "steal pen 2"])))
```

Output:
```text
cup      4
pen      7
only 4 cup left, wanted 9
only 0 hat left, wanted 1
cannot read: steal pen 2
```

`:stock` is a `sorted-map`, so the report always has the same order.

### Step 5: from a file, and as a service

To read a file, the reducing must happen before the file closes. `reduce` is not lazy, so this is safe:

```clojure
(require '[clojure.java.io :as io])

(defn run-file [path]
  (with-open [reader (io/reader path)]
    (run (line-seq reader))))
```

In a running service the state lives in one atom, and each request sends one event:

```clojure
(def state (atom empty-state))

(defn handle! [event]
  (swap! state apply-event event))
```

This works at once, because `apply-event` is pure: `swap!` may call it twice without harm. Before the change counts, write the event to a database table. After a restart, read all events and reduce them again. When there are many, also save the state from time to time and start from there. This way of storing changes is called **event sourcing**. It gives you a full history. The price is that old events stay forever, so later code must still understand them.

### Try each part in the REPL

You would not write this file from top to bottom. A natural order is this. First call `(str/split "add pen 10" #"\s+")` and look at the vector. Then write `parse-line`, and try a good line, a short line and an empty one. For an empty line, the kind is an empty text and the item is `nil`, and the line becomes `:invalid`. Next, call `(apply-event empty-state {:kind :add :item "pen" :amount 10})` and look at the new state. When both work, the `reduce` is one line. Keep these calls in a `comment` block below the code. They show the next reader how each part is used, and they are easy to turn into tests: the call becomes the input, and the result that you saw becomes the expected value.

### Exercise

Add a kind `count` for a stock count: `count pen 5` sets the stock to 5. Show the change in `parse-line` and the new method.

### Solution

```clojure
;; in parse-line: (#{"add" "take" "count"} kind)

(defmethod apply-event :count [state {:keys [item amount]}]
  (assoc-in state [:stock item] amount))
```

The other methods, `run` and `report` stay as they are. One point needs a decision. `parse-line` accepts only amounts above zero, but a count of zero is correct. So the check of the amount must depend on the kind.

### Key points

- Turn input into plain event maps first, also the bad lines.
- A pure function from state and event to a new state is easy to test.
- `reduce` replays events, and `swap!` uses the same function in a service.
- Only the outermost function prints, reads files or changes an atom.

### Questions

Question: What is event sourcing, and what does it cost?
Answer: You store each change as an event and compute the state from all events. You get a full history, can explain every number and can build new views from old data. The costs are more storage, slow starts without snapshots, and old event formats that must be supported for years.

Question: Why is apply-event written as a pure function?
Answer: It can be tested with two maps, used in reduce for a file and in swap! for a service. swap! may call it more than once, which is safe only without side effects.

Question: How would you make sure that two requests cannot both take the last item?
Answer: The check and the change must be one step. In one process, a swap! with apply-event does this. With several servers, the database must decide, for example with an update that has a condition on the remaining amount, or with a version number on the stream of events.
