---
title: Project: a ledger for shared trip costs
level: advanced
---

## Project step 1: model the money and settle the debts
Friends travel together. Asha pays the taxi, Ben pays dinner, and at the end nobody knows who owes what. You will build a small tool that records costs and prints the payments that settle everything. This project uses most of the course: value classes, sealed types, collections, exceptions, tests and coroutines.

### Decide the rules first

Write down what the program must do before you write code.

1. A cost has a payer, an amount and a group of people who share it.
2. The amount is split equally. If it cannot be split evenly, the first people pay one cent more, so that no cent is lost.
3. The balance of a person is what they paid minus their share. All balances together are always zero.
4. The program lists few payments that bring every balance to zero.

The files of the project:

```text
src/main/kotlin/
  Money.kt      amounts
  Ledger.kt     costs, balances, settlement
  Commands.kt   text to commands
  Main.kt       input and output
src/test/kotlin/
  LedgerTest.kt
  CommandsTest.kt
```

Only `Main.kt` reads and prints. The other files take values and return values. This split makes them easy to test.

### Money

A `Double` cannot hold cents exactly, as you saw in the first chapter. A plain `Long` could be mixed up with other numbers. A value class solves both.

```kotlin
@JvmInline
value class Money(val cents: Long) : Comparable<Money> {
    operator fun plus(other: Money) = Money(cents + other.cents)
    operator fun minus(other: Money) = Money(cents - other.cents)
    override fun compareTo(other: Money) = cents.compareTo(other.cents)

    fun split(parts: Int): List<Money> {
        require(parts > 0) { "cannot split into $parts parts" }
        val base = cents / parts
        val extra = cents % parts
        return List(parts) { i -> Money(if (i < extra) base + 1 else base) }
    }

    override fun toString(): String {
        val sign = if (cents < 0) "-" else ""
        val abs = kotlin.math.abs(cents)
        return "$sign${abs / 100}.${(abs % 100).toString().padStart(2, '0')}"
    }
}

fun main() {
    val parts = Money(1000).split(3)
    println(parts)
    println(parts.reduce(Money::plus))
    println(Money(-5))
}
```

Output:
```text
[3.34, 3.33, 3.33]
10.00
-0.05
```

`split` hands out the rest of the division one cent at a time. The second line proves that nothing is lost. The sign is handled apart, because `-5 / 100` is 0 and the minus would disappear.

### The ledger

`Ledger` is immutable. `add` returns a new ledger, so an old one can be kept for an undo function.

```kotlin
data class Cost(val payer: String, val amount: Money, val sharedBy: List<String>) {
    init {
        require(amount > Money(0)) { "amount must be positive" }
        require(sharedBy.isNotEmpty()) { "nobody shares this cost" }
        require(sharedBy.toSet().size == sharedBy.size) { "a name occurs twice" }
    }
}

data class Payment(val from: String, val to: String, val amount: Money)

data class Ledger(val costs: List<Cost> = emptyList()) {
    fun add(cost: Cost) = copy(costs = costs + cost)

    fun balances(): Map<String, Money> {
        val result = sortedMapOf<String, Money>()
        fun change(name: String, by: Money) {
            result[name] = (result[name] ?: Money(0)) + by
        }
        for (cost in costs) {
            change(cost.payer, cost.amount)
            cost.sharedBy.zip(cost.amount.split(cost.sharedBy.size))
                .forEach { (name, share) -> change(name, Money(0) - share) }
        }
        return result
    }
}
```

The `init` block makes a wrong `Cost` impossible, so later code never has to check again. The local function `change` sees `result`, which keeps the loop short. `zip` pairs each person with a share. A sorted map gives the same order on every run, which helps the tests.

### Settle the debts

A simple and good method is **greedy**: take the person who owes the most and the person who is owed the most, let the first pay as much as possible to the second, and repeat. Each payment brings at least one person to zero. So for `n` people there are at most `n - 1` payments.

Here is the whole idea as one program, with plain cents to keep it short:

```kotlin
data class Transfer(val from: String, val to: String, val cents: Long)

fun settle(balances: Map<String, Long>): List<Transfer> {
    val open = balances.filterValues { it != 0L }.toMutableMap()
    val transfers = mutableListOf<Transfer>()
    while (open.isNotEmpty()) {
        val (debtor, debt) = open.minBy { it.value }
        val (creditor, credit) = open.maxBy { it.value }
        val amount = minOf(-debt, credit)
        transfers += Transfer(debtor, creditor, amount)
        open[debtor] = debt + amount
        open[creditor] = credit - amount
        open.values.removeAll { it == 0L }
    }
    return transfers
}

fun main() {
    val balances = mapOf("Asha" to 5000L, "Ben" to -1500L, "Cem" to -3500L)
    settle(balances).forEach(::println)
}
```

Output:
```text
Transfer(from=Cem, to=Asha, cents=3500)
Transfer(from=Ben, to=Asha, cents=1500)
```

`minBy` returns a map entry, which can be taken apart into key and value. `open.values` is a view of the map, so removing from it removes the entries. The loop ends only if the balances add up to zero. Protect it with a check at the start: `check(balances.values.sum() == 0L)`. Without the check, a bug somewhere else would become an endless loop here.

This method does not always find the smallest possible number of payments. Finding that is a hard problem whose cost grows very fast. For a group of friends, the greedy result is good, fast and easy to explain.

### Exercise

Move `settle` into `Ledger` as `fun settle(): List<Payment>` that works with `Money`. Name the changes that you make and why.

### Solution

```kotlin
fun Ledger.settle(): List<Payment> {
    val zero = Money(0)
    val open = balances().filterValues { it != zero }.toMutableMap()
    check(open.values.sumOf { it.cents } == 0L) { "balances are not zero" }
    val payments = mutableListOf<Payment>()
    while (open.isNotEmpty()) {
        val (debtor, debt) = open.minBy { it.value }
        val (creditor, credit) = open.maxBy { it.value }
        val amount = minOf(zero - debt, credit)
        payments += Payment(debtor, creditor, amount)
        open[debtor] = debt + amount
        open[creditor] = credit - amount
        open.values.removeAll { it == zero }
    }
    return payments
}
```

`minBy`, `maxBy` and `minOf` work with `Money`, because it is `Comparable`. The check stops the program with a clear message if the rule about zero is ever broken. As an extension, the method uses only the public parts of the ledger.

### Key points

- Write the rules in words first, and keep input and output apart from the rules.
- Count money in whole cents, wrap it in its own type, and decide who gets the cent that is left over.
- Check data once, when the object is created.
- An immutable ledger makes undo and tests easy.
- A greedy method settles `n` people with at most `n - 1` payments.

### Questions

Question: How do you split an amount of money without losing a cent?
Answer: Work in whole cents. Divide to get the base share, and give one extra cent to as many people as the remainder says. The sum of the shares is then exactly the amount.

Question: Why is the ledger an immutable data class?
Answer: Each change gives a new ledger, so the old one stays valid for undo, for comparing in tests and for use by other threads. No other part of the program can change it behind your back.

Question: Why check that all balances add up to zero before settling?
Answer: The loop ends only when that holds. If another part has a bug, the check fails at once with a clear message, where the loop would run forever or give wrong payments.

## Project step 2: commands, tests and a coroutine
The rules work. Now the tool needs a way in, tests that protect it, and one feature that waits for the network: costs in a foreign currency.

### Text to commands

A sealed type lists what the user can ask for. The parser turns a line into a command or a reason why it failed.

```kotlin
sealed interface Command {
    data class Pay(val payer: String, val cents: Long, val people: List<String>) :
        Command
    data object Settle : Command
    data class Invalid(val reason: String) : Command
}

fun parse(line: String): Command {
    val words = line.trim().split(Regex("\\s+"))
    return when (words[0].lowercase()) {
        "settle" -> Command.Settle
        "pay" -> {
            if (words.size < 4) return Command.Invalid("use: pay NAME 12.50 NAMES")
            val cents = parseCents(words[2])
                ?: return Command.Invalid("bad amount ${words[2]}")
            Command.Pay(words[1], cents, words.drop(3))
        }
        else -> Command.Invalid("unknown command ${words[0]}")
    }
}

fun parseCents(text: String): Long? {
    val pattern = Regex("""(\d{1,9})(?:\.(\d{2}))?""")
    val match = pattern.matchEntire(text) ?: return null
    val (whole, cents) = match.destructured
    return whole.toLong() * 100 + (cents.toLongOrNull() ?: 0)
}

fun main() {
    println(parse("pay Asha 12.50 Asha Ben"))
    println(parse("pay Asha 1.5 Ben"))
    println(parse("  SETTLE "))
}
```

Output:
```text
Pay(payer=Asha, cents=1250, people=[Asha, Ben])
Invalid(reason=bad amount 1.5)
Settle
```

The pattern accepts one to nine digits, and maybe a dot with exactly two more. `matchEntire` checks the whole text and not only a part. `destructured` gives the groups, and a missing group is an empty text. In the raw string, `\d` needs no second backslash.

`Main.kt` ties it together. A `when` over the command needs no `else`, so a new command cannot be forgotten.

```kotlin
fun main() {
    var ledger = Ledger()
    generateSequence(::readLine).forEach { line ->
        when (val command = parse(line)) {
            is Command.Pay -> try {
                val cost = Cost(command.payer, Money(command.cents), command.people)
                ledger = ledger.add(cost)
            } catch (e: IllegalArgumentException) {
                println("not saved: ${e.message}")
            }
            Command.Settle -> ledger.settle().forEach {
                println("${it.from} pays ${it.amount} to ${it.to}")
            }
            is Command.Invalid -> println(command.reason)
        }
    }
}
```

`generateSequence(::readLine)` reads lines until the input ends, because `readLine` then returns null. Newer code can use `readlnOrNull` in the same way.

### Tests

The library `kotlin.test` gives you `@Test` and functions such as `assertEquals`, `assertTrue`, `assertNull` and `assertFailsWith`. On the JVM, it runs on JUnit. A test has three parts: prepare, act, check. The name of a test can be a sentence between backticks.

```kotlin
import kotlin.test.*

class LedgerTest {
    private val ledger = Ledger()
        .add(Cost("Asha", Money(1000), listOf("Asha", "Ben", "Cem")))

    @Test
    fun `balances always add up to zero`() {
        assertEquals(0L, ledger.balances().values.sumOf { it.cents })
    }

    @Test
    fun `everyone who shares pays the payer back`() {
        val expected = setOf(
            Payment("Ben", "Asha", Money(333)),
            Payment("Cem", "Asha", Money(333)),
        )
        assertEquals(expected, ledger.settle().toSet())
    }

    @Test
    fun `a cost without people is refused`() {
        val error = assertFailsWith<IllegalArgumentException> {
            Cost("Asha", Money(5), emptyList())
        }
        assertEquals("nobody shares this cost", error.message)
    }
}
```

The second test compares sets, because the order of payments is not part of the rules. For many inputs of one function, use a list and a loop, or parameterized tests of JUnit. Test the borders: zero, one person, an uneven split, a name that occurs twice.

### A feature that waits

Costs may come in other currencies. The exchange rate comes from a server, so the function suspends. Do not call the server directly. Define an interface, so that a test can use its own version.

```kotlin
interface Rates {
    suspend fun toEuro(currency: String): Double
}

class Importer(private val rates: Rates) {
    suspend fun toEuroCents(amounts: List<Pair<Long, String>>): List<Long> =
        coroutineScope {
            val byCurrency = amounts.map { it.second }.distinct()
                .associateWith { async { rates.toEuro(it) } }
            amounts.map { (cents, currency) ->
                (cents * byCurrency.getValue(currency).await()).roundToLong()
            }
        }
}
```

Each currency is asked for once, and all requests run at the same time. A `Deferred` can be awaited many times and gives the same result. If one request fails, `coroutineScope` cancels the others and the caller gets the exception.

A **fake** is a small, working replacement for tests. It is often clearer than a mock made by a library.

```kotlin
class FakeRates(private val values: Map<String, Double>) : Rates {
    var calls = 0
    override suspend fun toEuro(currency: String): Double {
        calls++
        delay(1000)
        return values.getValue(currency)
    }
}

class ImporterTest {
    @Test
    fun `asks once for each currency`() = runTest {
        val rates = FakeRates(mapOf("USD" to 0.5, "INR" to 0.01))
        val result = Importer(rates).toEuroCents(
            listOf(1000L to "USD", 500L to "INR", 200L to "USD"),
        )
        assertEquals(listOf(500L, 5L, 100L), result)
        assertEquals(2, rates.calls)
        assertEquals(1000, currentTime)
    }
}
```

`runTest` has a virtual clock, so the test ends at once. `currentTime` shows that only one second of virtual time passed, which proves that the two requests ran in parallel.

### Where to go next

Save the ledger as JSON with `kotlinx.serialization`, add an `undo` command by keeping old ledgers in a list, or put the rules into a multiplatform module and build an Android screen on top.

### Exercise

Add an `undo` command. Say which types change and show the new part of the main loop.

### Solution

Add `data object Undo : Command`, and `"undo" -> Command.Undo` in the parser. The main loop then no longer compiles until it handles the new case. Keep the history as a list of ledgers.

```kotlin
val history = ArrayDeque(listOf(Ledger()))

// after a cost was accepted
history.addLast(history.last().add(cost))

// in the when
Command.Undo ->
    if (history.size > 1) history.removeLast() else println("nothing to undo")
```

Because every ledger is immutable, the old one is still correct. There is no code that has to reverse a change.

### Key points

- Parse text into sealed commands, and keep the parser free of printing.
- Test rules and borders, and compare sets when the order does not matter.
- Put slow services behind an interface and use a fake in tests.
- `runTest` skips delays, and `currentTime` can prove that work ran in parallel.

### Questions

Question: What is the difference between a fake and a mock?
Answer: A fake is a small working version, such as a repository that keeps data in a map. A mock is made by a library and is told what to answer and which calls to expect. Fakes test results and survive refactoring better, while mocks tie the test to the exact calls.

Question: How would you test that two suspend calls run in parallel?
Answer: Use a fake with a delay inside runTest and look at the virtual time. If both take one second and currentTime is 1000 at the end, they ran at the same time. If it is 2000, they ran one after the other.

Question: Why does the parser return an Invalid command and not throw?
Answer: Wrong input from a user is expected, and the caller always has to react to it. As part of the sealed type, it cannot be forgotten, because the when does not compile without that case.
