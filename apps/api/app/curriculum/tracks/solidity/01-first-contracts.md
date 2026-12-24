---
title: First contracts
level: basic
---

## Accounts, transactions and gas
A normal web service runs on machines that one company controls. The company can change the code, edit the database or switch it off. A **smart contract** is a program for the opposite situation: several parties want to rely on a program, and nobody should be able to change its rules or its data in secret. The program and its data are stored on a **blockchain**, a shared record kept by many computers. Each of these computers, called a **node**, runs the same code on the same input and gets the same result.

Solidity is the most used language for such programs on Ethereum and on chains that work the same way. The compiler turns it into bytecode for the **EVM**, the Ethereum Virtual Machine, which every node runs.

### Two kinds of accounts

Everything on the chain that can hold a balance or be called has an **address** of 20 bytes, written as `0x` and 40 hex digits.

- An **externally owned account** is controlled by a private key. A person or a server holds the key and signs transactions with it.
- A **contract account** is controlled by its code. It has no key. It has storage, and it acts only when something calls it.

A contract never starts by itself. There are no timers and no background threads. If something must happen at midnight, an outside account must send a transaction at midnight.

### What a transaction does

A **transaction** is a signed message from an externally owned account. It holds the target address, an amount of ether to send along, the input data, a counter called the **nonce** that puts the transactions of one account in order, and limits for the fee. Nodes check the signature, a validator puts the transaction into a **block**, and every node runs it.

A transaction is atomic. Either every change in it is kept, or, when the code reverts, none is. The sender pays for the work in both cases.

Reading is different. A read is a call that one node answers from its own copy of the data. It is not signed, not recorded and has no fee. So a function can return a value to a reader, but a transaction gives its sender only a receipt with the status, the gas used and the logs.

### Gas

Every EVM instruction has a price in **gas**. Gas stops endless loops and pays for the shared work. The sender sets a gas limit. If the code needs more, it stops with an "out of gas" failure, the changes are undone, and the gas is spent.

The fee is the gas used times the price of one gas. The price has a base fee, set by the network from how full recent blocks were, and a small tip for the validator. Prices are given in gwei.

| Unit | In wei |
|---|---|
| 1 wei | 1, the smallest unit |
| 1 gwei | 1,000,000,000 |
| 1 ether | 1,000,000,000,000,000,000 |

A call that uses 50,000 gas at 2 gwei costs 100,000 gwei, which is 0.0001 ether. A plain transfer of ether costs 21,000 gas, and that is also the base cost of every transaction.

### A first contract

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract Counter {
    uint256 private count;

    function increment() external {
        count += 1;
    }

    function current() external view returns (uint256) {
        return count;
    }
}
```

The first line names the license, and the compiler warns when it is missing. `pragma` says which compiler versions may build the file: here, any 0.8 version from 0.8.24. A `contract` looks like a class. `count` is a **state variable**, and its value stays on the chain between calls. `increment` changes it, so it needs a transaction. `current` is marked `view`, which promises to change nothing, so it can be read for free.

### Setting up a project

This course uses Foundry, a set of command line tools. `forge` builds and tests, `anvil` runs a private chain on your machine, and `cast` sends calls.

```bash
forge init counter
cd counter
forge build
forge test
anvil
```

Hardhat is a common choice for teams that prefer JavaScript or TypeScript. After local tests, you deploy to a public test network, where the ether has no value. The main network comes last. Deployed code cannot be edited, so most of the work in this field is done before that moment.

### Key points

- Only an externally owned account can start a transaction, and a contract acts only when it is called.
- A transaction keeps all of its changes or none, and its gas is paid in both cases.
- Reading through a node is free, while changing state costs gas.
- Deployed code cannot be edited, so testing and review come first.

### Questions

Question: What is the difference between an externally owned account and a contract account?
Answer: An externally owned account is controlled by a private key and can sign transactions. A contract account is controlled by its code, has storage and has no key, so it acts only when an account or another contract calls it.

Question: Why does the EVM charge gas for each instruction?
Answer: Every node repeats the work, so it must be limited and paid for. Gas makes an endless loop stop when the limit is reached, and it makes expensive operations such as writing storage cost more than cheap ones.

Question: A transaction ran out of gas. What happened to the state and to the fee?
Answer: All state changes of the transaction were undone, as if it had not run. The gas was still used up, so the sender pays for it.

Question: A product owner wants a contract to send a reminder every day at noon. What do you answer?
Answer: A contract cannot start by itself, because the chain has no timers. A service outside the chain must send a transaction at noon, and the contract can check that enough time has passed. A reminder that needs no shared trust should not be on a chain at all.

## Types, functions and visibility
Solidity is statically typed: every variable has a type that you write down and that never changes. The types are close to what the EVM handles, which is words of 32 bytes.

### Value types

| Type | Holds | Default |
|---|---|---|
| `bool` | `true` or `false` | `false` |
| `uint256`, `uint8` ... | whole numbers from 0 up, with that many bits | 0 |
| `int256`, `int8` ... | whole numbers with a sign | 0 |
| `address` | a 20-byte account address | the zero address |
| `bytes32`, `bytes4` ... | a fixed number of raw bytes | all zero |
| `enum` | one name from a fixed list | the first name |

`uint` is short for `uint256`. There is no null and no "undefined". A variable that nobody set has its default, so your code often cannot tell "zero" from "never set".

There are no fractions. Division cuts off the rest, so `7 / 2` is 3. Amounts are kept in a small unit, as with cents: ether is counted in wei. Multiply before you divide, because `(5 * 100) / 200` is 2, and `(5 / 200) * 100` is 0.

Since version 0.8, a result that does not fit its type makes the transaction fail. `uint256(3) - 4` reverts and does not wrap around to a huge number.

### Functions

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract Shop {
    uint256 public constant MAX_ITEMS = 10;
    address public immutable seller;
    uint256 public price;

    constructor(uint256 startPrice) {
        seller = msg.sender;
        price = startPrice;
    }

    function total(uint256 items) public view returns (uint256) {
        return price * items;
    }

    function withFee(uint256 amount, uint256 feePercent)
        public
        pure
        returns (uint256 fee, uint256 sum)
    {
        fee = amount * feePercent / 100;
        sum = amount + fee;
    }
}
```

The **constructor** runs once, when the contract is deployed. `msg.sender` is the address that made the current call, so here it is the account that deploys. `constant` values are fixed when you compile. `immutable` values are set once in the constructor. Both become part of the code and use no storage, so reading them is cheap.

A function says what it does with the state:

- `view` reads state and does not change it.
- `pure` neither reads nor changes state. It works only with its arguments.
- Without a word, it may change state.
- `payable` may also receive ether. A call that sends ether to a function without `payable` reverts.

`withFee` returns two values. They have names, so you assign to them and need no `return`. A caller writes `(uint256 fee, uint256 sum) = shop.withFee(200, 5);`, and gets 10 and 210.

### Visibility

| Word | Callable from outside | From this contract | From a contract that inherits |
|---|---|---|---|
| `external` | yes | only as `this.f()` | only as `this.f()` |
| `public` | yes | yes | yes |
| `internal` | no | yes | yes |
| `private` | no | yes | no |

Functions need one of these words. State variables are `internal` unless you say otherwise. A `public` variable gets a free reading function with its own name, so `shop.price()` works from outside. It does not let anyone write.

> `private` does not mean secret. It only stops other contracts from using the name. Everyone can read the storage of every contract from a node. Never put a password, a key or a hidden answer in a contract.

Use the narrowest word that works. Each `external` or `public` function is a door that anyone on the network can use, including people who want to break your contract.

### Values that every call has

- `msg.sender`: who made this call, a person or a contract.
- `msg.value`: how much wei came with it.
- `block.timestamp`: the time of the block in seconds since 1970. All code in one block sees the same time.
- `address(this)`: the address of this contract, and `address(this).balance` is its ether.

Time units are plain numbers, so `block.timestamp + 7 days` is a deadline one week from now. In the same way, `1 ether` is just `10**18`.

### Exercise

Write a contract `Tickets` with a price per ticket that is set at deployment and never changes, a public counter `sold`, and a function `quote(uint256 count)` that returns the price of that many tickets with 10 percent off for 10 or more. For a price of 200, `quote(3)` gives 600 and `quote(10)` gives 1800.

### Solution

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract Tickets {
    uint256 public immutable price;
    uint256 public sold;

    constructor(uint256 ticketPrice) {
        price = ticketPrice;
    }

    function quote(uint256 count) external view returns (uint256) {
        uint256 sum = price * count;
        if (count >= 10) {
            sum = sum * 90 / 100;
        }
        return sum;
    }
}
```

`price` is `immutable`, because it is known only at deployment. The multiplication by 90 comes before the division by 100, so no digits are lost early.

### Key points

- Every variable starts at zero, false or empty, and there is no null.
- Division drops the rest, so multiply first and divide last.
- `view` reads, `pure` touches no state, and `payable` accepts ether.
- `private` hides a name from other contracts, not data from people.

### Questions

Question: What is the difference between view and pure?
Answer: A view function may read state but not change it. A pure function does not even read state, so its result depends only on its arguments. Both are free when called from outside through a node, but they cost gas when they run as part of a transaction.

Question: When do you use constant and when immutable?
Answer: Use constant for a value known when the code is compiled, such as a maximum. Use immutable for a value known at deployment, such as the address of the owner or of a token. Both live in the code, so reading them avoids a storage read.

Question: A developer stores a quiz answer in a private variable. What is wrong?
Answer: Private only controls which contracts can use the variable in code. All storage is readable from any node, so anyone can see the answer before they play. Store a hash of the answer with a random salt, and reveal it later.

Question: Why does (5 / 200) * 100 give 0 in Solidity?
Answer: There are only whole numbers, and division drops the rest. 5 / 200 is already 0, and 0 times 100 stays 0. Multiply first, as in 5 * 100 / 200, which gives 2.

## Checks, errors and receiving ether
Anyone can call an external function, with any arguments, at any time. So a function starts by asking two questions: may this caller do this, and are these values acceptable? If not, it must stop and leave no trace.

### Stopping with revert

A **revert** ends the call, undoes every change made in it, and returns the unused gas. There are three ways to cause one.

- `require(condition, "message")` reverts when the condition is false.
- `revert SomeError(values)` reverts with a **custom error**, which is declared with a name and can carry data.
- `assert(condition)` is for things that can never be false if your code is right. A failing assert means a bug.

Custom errors are the better choice in new code. They cost less gas than a text, and a program can read the values inside them.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract Settings {
    address public immutable owner;
    uint256 public limit;

    error NotOwner(address caller);
    error LimitTooHigh(uint256 given, uint256 allowed);

    constructor() {
        owner = msg.sender;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner(msg.sender);
        _;
    }

    function setLimit(uint256 newLimit) external onlyOwner {
        if (newLimit > 1000) revert LimitTooHigh(newLimit, 1000);
        limit = newLimit;
    }
}
```

### Modifiers

A **modifier** is a piece of code that wraps a function. The line `_;` marks the place where the body of the function runs. `onlyOwner` is checked first, and `setLimit` runs only if it passes. Use modifiers for short checks that several functions share. Do not hide state changes or calls to other contracts in them, because a reader of the function will miss them.

### Receiving ether

A function marked `payable` can receive ether with the call. `msg.value` tells how much came, in wei. The ether is added to the balance of the contract before your first line runs, and a revert gives it back.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract Rental {
    uint256 public constant DEPOSIT = 0.5 ether;
    mapping(address => uint256) public deposits;

    error WrongAmount(uint256 sent, uint256 needed);
    error NothingToReturn();
    error PaymentFailed();

    function pay() external payable {
        if (msg.value != DEPOSIT) revert WrongAmount(msg.value, DEPOSIT);
        deposits[msg.sender] += msg.value;
    }

    function takeBack() external {
        uint256 amount = deposits[msg.sender];
        if (amount == 0) revert NothingToReturn();
        deposits[msg.sender] = 0;
        (bool sent, ) = msg.sender.call{value: amount}("");
        if (!sent) revert PaymentFailed();
    }
}
```

`mapping(address => uint256)` is a lookup from an address to a number, and the next lesson explains it. The strange line with `call` sends ether to an address. It returns `false` when the payment fails and does not revert by itself, so you must check the result. The balance is set to zero **before** the payment. That order protects against a famous attack, and the lesson on reentrancy shows why.

### Ether without a function

Someone can also send ether with no function name at all, like a plain transfer. The contract then needs one of two special functions:

- `receive() external payable { }` runs when ether arrives with empty data.
- `fallback() external` runs when no function matches the data. With `payable` it can also take ether.

If neither exists, a plain transfer reverts. That is a good default. Add `receive` only when you have a plan for the money, because ether that no function can send out is lost forever.

> Ether can still be forced into any contract, for example when another contract destroys itself and names yours as the receiver. Never write logic that needs `address(this).balance` to be an exact number. Keep your own counter.

### Exercise

`Rental` has a problem for the business: the owner can never keep a deposit when something was damaged. Add an owner, and a function `keep(address renter)` that only the owner can call. It moves the whole deposit of a renter to the owner's own entry in `deposits`, and reverts with `NothingToReturn` when there is none.

### Solution

```solidity
address public immutable owner = msg.sender;

error NotOwner();

function keep(address renter) external {
    if (msg.sender != owner) revert NotOwner();
    uint256 amount = deposits[renter];
    if (amount == 0) revert NothingToReturn();
    deposits[renter] = 0;
    deposits[owner] += amount;
}
```

The owner then uses `takeBack` like everyone else, so only one function in the contract sends ether. Fewer places that pay out means fewer places to protect.

### Key points

- A revert undoes every change in the call and returns the ether that came with it.
- Custom errors are cheaper than text messages and carry values.
- `call` returns false on failure, so always check the result.
- A contract can receive ether by force, so never depend on an exact balance.

### Questions

Question: What is the difference between require and assert?
Answer: Require checks inputs and conditions that can be false in normal use, such as a wrong caller. Assert checks something that must always hold, so a failure shows a bug in the contract. Test tools treat a failing assert as an error in your code.

Question: Why are custom errors preferred over require with a text?
Answer: They are encoded in four bytes plus their values, so they cost less to deploy and to revert with. They also have a name and typed data that a front end or a test can check exactly.

Question: What happens when someone sends plain ether to a contract without receive or fallback?
Answer: The transfer reverts and the sender keeps the ether. Only forced transfers, such as one from a contract that destroys itself, can still add ether.

Question: Your function sends ether with call and ignores the returned bool. What can go wrong?
Answer: If the receiver rejects the payment, call returns false and your function continues. The contract then records the money as paid while it still holds it. Check the bool and revert when it is false.

## Mappings, arrays, structs and data locations
Real contracts keep records for many users. Solidity has three tools for that, and one extra question that other languages do not ask: where does the data live?

### Mappings

A **mapping** finds a value by a key, like a hash map with two big differences. Every possible key exists and gives the default value. And a mapping keeps no list of its keys, so you cannot loop over it or ask for its size.

```solidity
mapping(address => uint256) public points;
mapping(address => mapping(uint256 => bool)) public voted;
```

`points[someone]` is 0 for an address that was never seen. If you must know whether an entry exists, store that fact, for example in a `bool` field.

### Arrays

`uint256[] public numbers` is a dynamic array with `push`, `pop` and `length`. `uint256[5]` has a fixed length. Reading past the end reverts. `delete numbers[i]` sets the item to zero and leaves a hole. To remove an item when the order does not matter, move the last one into its place:

```solidity
function removeAt(uint256 index) external {
    numbers[index] = numbers[numbers.length - 1];
    numbers.pop();
}
```

This costs the same for ten items or ten thousand. Moving every later item one step to the left would cost more with every item.

### Structs

A **struct** groups fields. Together with a mapping, it works like a table with a primary key:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract Tasks {
    enum Status { Open, Done }

    struct Task {
        address author;
        Status status;
        string text;
    }

    Task[] private tasks;

    function add(string calldata text) external returns (uint256 id) {
        id = tasks.length;
        tasks.push(Task(msg.sender, Status.Open, text));
    }

    function finish(uint256 id) external {
        Task storage task = tasks[id];
        require(task.author == msg.sender, "not the author");
        task.status = Status.Done;
    }

    function get(uint256 id) external view returns (Task memory) {
        return tasks[id];
    }
}
```

The position in the array is the id. `enum` values are small numbers with names, and `Open` is 0, so it is also the default.

### Storage, memory and calldata

Arrays, structs and strings are **reference types**. Each time you use one inside a function, you say where it lives.

| Location | Lives | Can change | Use for |
|---|---|---|---|
| `storage` | on the chain, permanently | yes | the state of the contract |
| `memory` | during this call | yes | values you build or change |
| `calldata` | in the input of the call | no | arguments you only read |

The location changes what an assignment means, and this is a classic source of bugs.

- `Task storage task = tasks[id];` makes a **pointer** to the stored task. Changing `task.status` changes the contract.
- `Task memory task = tasks[id];` makes a **copy**. Changes are thrown away at the end of the call.
- Assigning a memory value to a state variable copies it into storage.

If `finish` used `memory`, it would compile, run, cost gas and change nothing. For arguments of external functions, `calldata` is best, because nothing is copied.

### Loops and growing data

Each step of a loop costs gas, and a block has a gas limit. A loop over a list that users can extend works in tests. One day it needs more gas than a block allows, and then the function can never finish again. So design state for direct access: use a mapping, keep a running total, and let each user handle their own entry. If you need a list, read it in pages:

```solidity
function page(uint256 start, uint256 count)
    external
    view
    returns (Task[] memory result)
{
    uint256 end = start + count;
    if (end > tasks.length) end = tasks.length;
    if (start >= end) return result;
    result = new Task[](end - start);
    for (uint256 i = start; i < end; i++) {
        result[i - start] = tasks[i];
    }
}
```

`new Task[](n)` makes an array in memory with a fixed length. Memory arrays have no `push`.

### Exercise

A contract keeps `address[] public members`. Write `join()`, which adds the caller only once, and `isMember(address who)`, which must cost the same for any number of members.

### Solution

```solidity
address[] public members;
mapping(address => bool) public isMember;

function join() external {
    require(!isMember[msg.sender], "already a member");
    isMember[msg.sender] = true;
    members.push(msg.sender);
}
```

The array gives a list for readers, and the mapping answers "is this one inside" without a loop. A public mapping already has the function `isMember(address)`, so you do not write one.

### Key points

- A mapping returns the default for unknown keys and cannot be listed or counted.
- A `storage` variable points at the real data, and a `memory` variable is a copy.
- Use `calldata` for arguments of external functions that you only read.
- A loop over data that users can grow will one day exceed the block gas limit.

### Questions

Question: You load a struct into a memory variable, change a field, and the change is gone after the call. Why?
Answer: Assigning from storage to memory makes a copy that lives only during the call. Declare the variable as storage, which points at the real data, or write the changed copy back.

Question: How do you list all keys of a mapping?
Answer: You cannot, because a mapping stores no list of its keys. Keep an array of keys next to it, or emit an event for each new key and build the list outside the chain.

Question: How do you remove an item from the middle of an array at a constant cost?
Answer: Copy the last item into the place of the removed one and call pop. This changes the order, so use it only when order does not matter. If other data stores the index of items, update that too.

Question: Why use calldata and not memory for a string argument of an external function?
Answer: Calldata is the input of the call itself, so nothing has to be copied and the function uses less gas. It is read-only, so choose memory only when you must change the value.
