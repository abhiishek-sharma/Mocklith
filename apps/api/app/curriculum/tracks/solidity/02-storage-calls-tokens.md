---
title: Storage, calls, tokens and tests
level: intermediate
---

## Storage slots and what gas pays for
Two contracts with the same behavior can differ by a factor of three in cost. Nearly always the reason is storage. To write cheap contracts, and later to upgrade them safely, you must know how variables are laid out.

### Slots

The storage of a contract is a huge table of **slots**. Each slot has a number and holds 32 bytes. State variables get slots in the order in which you declare them, starting from slot 0. Variables that need fewer than 32 bytes share a slot when they fit next to each other.

```solidity
contract Wide {
    uint128 a;      // slot 0
    uint256 b;      // slot 1
    uint128 c;      // slot 2
}

contract Packed {
    uint128 a;      // slot 0, first half
    uint128 c;      // slot 0, second half
    uint256 b;      // slot 1
}
```

Both hold the same data. `Packed` needs two slots, and `Wide` needs three. The same rule holds for the fields of a struct. Packing pays off when the variables are read or written together. A lone small variable is not cheaper than a `uint256`, because the EVM works with full words and must cut the small part out.

`constant` and `immutable` values take no slot, since they are part of the code.

### Where mappings and arrays live

A mapping cannot have its values in a row, because its keys can be anything. Its own slot stays empty. The value for a key is stored at a slot computed with the hash function `keccak256` from the key and the slot number of the mapping. A dynamic array keeps its length in its own slot, and its items start at the hash of that slot number. The space of slots is so large that two hashes meeting by chance is not a practical risk.

You can look at any slot from outside, even for `private` variables:

```bash
cast storage 0xYourContract 0 --rpc-url http://localhost:8545
```

### What operations cost

These are the main numbers on Ethereum. Other chains can differ.

| Operation | Gas |
|---|---|
| base cost of a transaction | 21,000 |
| write a slot from zero to a value | about 22,100 |
| change a slot that already has a value | about 5,000 |
| first read of a slot in a transaction | 2,100 |
| next reads of the same slot | 100 |
| one topic of an event | 375 |
| add two numbers | 3 |

The first access to a slot in a transaction is called **cold**, and later ones are **warm**. Setting a slot back to zero gives a refund, limited to a fifth of the gas used by the transaction.

### Saving gas where it counts

Read a stored value once, work on a local variable, and write it back once:

```solidity
// Reads and writes `total` in every round
function addAllSlow(uint256[] calldata values) external {
    for (uint256 i = 0; i < values.length; i++) {
        total += values[i];
    }
}

// One read and one write
function addAll(uint256[] calldata values) external {
    uint256 sum = total;
    for (uint256 i = 0; i < values.length; i++) {
        sum += values[i];
    }
    total = sum;
}
```

Other savings that are worth it: use events for history that no contract must read, `calldata` for arguments, custom errors, and the compiler's optimizer. Its `runs` setting says how often you expect the code to be called. A low number makes the deployed code smaller, and a high number makes calls cheaper.

Since the Cancun upgrade there is also **transient storage**, slots that are cleared at the end of the transaction. They cost 100 gas to read or write, which suits a lock that is needed only during one call.

> Do not trade clarity for a few gas. Removing a check to save 100 gas has cost projects far more than it saved. Measure with `forge test --gas-report` first, and change only what the numbers show.

### Exercise

Order these fields so that the struct takes two slots and not three: `address owner; uint256 amount; uint64 start; bool active;`.

### Solution

```solidity
struct Deal {
    uint256 amount;   // slot 0
    address owner;    // slot 1, 20 bytes
    uint64 start;     // slot 1, 8 bytes
    bool active;      // slot 1, 1 byte
}
```

The last three need 29 bytes together, so they fit into one slot. In the given order, `amount` cannot share a slot with `owner`, so `owner` stays alone, and the two small fields need a third slot. Check such claims with `forge inspect <Contract> storageLayout`.

### Key points

- State variables take slots in the order of declaration, and small neighbors share a slot.
- Mapping values live at a slot computed from the key and the slot of the mapping.
- Writing storage is the biggest cost, so read once, compute locally and write once.
- Transient storage is cheap and is cleared when the transaction ends.

### Questions

Question: How can the order of state variables change the gas cost of a contract?
Answer: Variables get 32-byte slots in the order of declaration, and small ones share a slot only when they are neighbors. A good order uses fewer slots, so there are fewer expensive reads and writes. It helps most when the packed values are used together.

Question: Where is the value of a mapping entry stored?
Answer: At the slot given by keccak256 of the key together with the slot number of the mapping. The slot of the mapping itself stays empty. That is why a mapping cannot be listed: the keys are not stored anywhere.

Question: A function reads the same state variable in every round of a loop. How do you improve it?
Answer: Copy it into a local variable before the loop, use and change that, and write it back once at the end. The first read of a slot costs 2,100 gas and later ones 100, and each write costs far more than local arithmetic.

Question: Is uint8 cheaper than uint256?
Answer: Only when several small values share a slot and are used together. On its own, a uint8 still occupies a word during calculation, and the compiler adds instructions to cut it to size, so it can cost a little more.

## Events, function selectors and the ABI
A contract cannot call your web page. When an order is paid, how does the page find out? And how does a wallet know which bytes to send for "transfer 5 tokens to Asha"? The answers are events and the ABI.

### Events

An **event** writes an entry to the log of the transaction. Logs are kept by the nodes, and programs outside the chain can search them. Contracts cannot read them.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract Orders {
    event OrderPaid(
        uint256 indexed orderId,
        address indexed buyer,
        uint256 amount
    );

    mapping(uint256 => bool) public paid;

    function pay(uint256 orderId) external payable {
        require(!paid[orderId], "already paid");
        paid[orderId] = true;
        emit OrderPaid(orderId, msg.sender, msg.value);
    }
}
```

`emit` writes the log. Up to three parameters can be `indexed`. An indexed value becomes a **topic**, and a node can search by it: "all orders of this buyer". The other values are stored as data, which you can read but not search on the node. The first topic is always the hash of the event's name and types.

Emit an event for each change that someone outside may want to know. Logs cost much less than storage, and they are the usual way to build a history. If the transaction reverts, its events are gone too.

### The function selector

On the chain, a call is only bytes. The first four are the **selector**, the start of `keccak256` over the function's name and argument types. The arguments follow, each filled up to 32 bytes.

For `transfer(address,uint256)` the hash begins with `a9059cbb`, so a call to send 5 units looks like this:

```text
a9059cbb
000000000000000000000000 1111111111111111111111111111111111111111
0000000000000000000000000000000000000000000000000000000000000005
```

The signature uses the full type names and no spaces: `uint` must be written `uint256`. The names of the parameters and the return type are not part of it. That is also why Solidity allows two functions with one name and different parameter types.

The contract compares the selector with its own list and jumps to the right function. If nothing matches, `fallback` runs, or the call reverts.

### The ABI

The **ABI**, application binary interface, is a JSON file from the compiler. It lists the functions, events and errors with their types. Client libraries use it to build the bytes and to read results. Without the ABI, the outside world sees only bytecode, so projects publish their source code and let a block explorer verify that it compiles to the same bytecode.

```bash
cast sig "transfer(address,uint256)"
cast call $TOKEN "balanceOf(address)(uint256)" $USER --rpc-url $RPC
cast send $TOKEN "transfer(address,uint256)" $USER 5 --account dev --rpc-url $RPC
cast logs --address $TOKEN "Transfer(address,address,uint256)" --rpc-url $RPC
```

The first line prints `0xa9059cbb`. `cast call` reads without a transaction, and `cast send` signs and sends one.

### Encoding in Solidity

- `abi.encode(a, b)` builds the standard encoding, each value filled to 32 bytes.
- `abi.encodeCall(IToken.transfer, (to, 5))` builds a full call, and the compiler checks the types.
- `abi.encodePacked(a, b)` puts the bytes next to each other with no filling.

The packed form is dangerous for hashes. `encodePacked("ab", "c")` and `encodePacked("a", "bc")` give the same bytes, so two different inputs get one hash. Use `abi.encode` when you hash more than one value of variable length.

### Reliable readers

A program that follows events must survive two things. It can be offline for an hour, so it stores the last block that it handled and asks for everything after it. And the newest blocks can be replaced by others, which is called a **reorganization**. So it waits for a number of blocks, or for a finalized block, before it ships goods.

### Exercise

A shop wants to show "all payments of one buyer, newest first". Which state do you store on the chain for that page?

### Solution

None. `OrderPaid` has the buyer as an indexed parameter, so the page or a small server searches the logs by that topic and sorts the result. The contract only stores `paid`, because it needs that to refuse a second payment. The rule is: storage is for what contracts must check, and events are for what people want to read.

### Key points

- Events are logs for programs outside the chain, and contracts cannot read them.
- Up to three indexed parameters can be searched.
- A selector is the first four bytes of the hash of the name and the parameter types.
- Use `abi.encode`, not `encodePacked`, before you hash several values of variable length.

### Questions

Question: When do you store data in an event, and when in storage?
Answer: Use storage for what the contract must read later to make a decision, such as whether an order was paid. Use events for history and notices that only programs outside need, because logs are much cheaper. A contract can never read an event.

Question: What is a function selector?
Answer: The first four bytes of the keccak256 hash of the function name with its parameter types, such as transfer(address,uint256). It starts the call data and tells the contract which function to run.

Question: Why is abi.encodePacked risky for a hash of two strings?
Answer: It joins the bytes without lengths, so different pairs can give the same bytes and the same hash. An attacker can move characters from one string to the other. abi.encode includes the lengths and avoids this.

Question: A server listens for payments and missed some during a restart. How do you design it better?
Answer: Store the last handled block and ask for all logs from there after each start. Handle each log only once, by its transaction hash and log index. Wait for enough blocks or for finality before acting, because recent blocks can still be replaced.

## Calling other contracts and sending ether
Contracts are often called building blocks, because one can use another in the middle of a transaction. Every such call hands control to code that you may not have written. This lesson shows the ways to call, and what can go wrong with each.

### Calls through an interface

An **interface** lists the functions of a contract without their code. With it and an address, you call another contract like an object:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IPriceList {
    function priceOf(uint256 item) external view returns (uint256);
}

contract Checkout {
    IPriceList public immutable prices;

    constructor(IPriceList list) {
        prices = list;
    }

    function total(uint256 item, uint256 count) external view returns (uint256) {
        return prices.priceOf(item) * count;
    }
}
```

If the other side reverts, your function reverts too, with the same error. In the called contract, `msg.sender` is the address of `Checkout`, not the person who started the transaction.

### Handling a failure with try

`try` works only for calls to other contracts and for creating them:

```solidity
function safeTotal(uint256 item, uint256 count)
    external
    view
    returns (bool known, uint256 sum)
{
    try prices.priceOf(item) returns (uint256 price) {
        return (true, price * count);
    } catch {
        return (false, 0);
    }
}
```

An error in your own code inside the first block is not caught. A call to an address without code is not caught either: it reverts before the call is made.

### Low-level calls

`call` sends raw data to an address and returns two values, `(bool ok, bytes memory data)`. It never reverts by itself, does not check that a contract exists, and does not check types. An address without code answers with success. So use it for sending ether, and otherwise prefer an interface.

```solidity
(bool sent, ) = payable(receiver).call{value: amount}("");
require(sent, "payment failed");
```

Older code uses `receiver.transfer(amount)` or `send`. They give the receiver only 2,300 gas, which is too little for many wallets that are contracts, and gas prices of operations have changed in the past. The current advice is `call`, a check of the result, and protection against reentrancy.

### The three kinds of low-level call

| Call | Code of | Storage of | `msg.sender` there |
|---|---|---|---|
| `call` | the target | the target | your contract |
| `staticcall` | the target | the target, no changes allowed | your contract |
| `delegatecall` | the target | **your contract** | your caller, unchanged |

`delegatecall` borrows code: the foreign code runs as if it were written in your contract and can change your storage and spend your ether. It is the base of upgradeable contracts and of libraries. With a target that a user can choose, it hands over your contract.

A call to a `view` function through an interface uses `staticcall`, so the other side cannot change anything during it.

### Gas in calls

By default a call passes on at most 63 of every 64 parts of the remaining gas. So the caller usually has a little left to react when the called code burns everything. You can set a limit with `{gas: 50000}`, but fixed numbers age badly.

### Pull, not push

Paying a list of people in one function has a weakness: one receiver whose code rejects ether makes the whole call fail, and nobody is paid. Record what each one is owed, and let each one fetch it. This is the **pull payment** pattern.

```solidity
mapping(address => uint256) public owed;

function withdraw() external {
    uint256 amount = owed[msg.sender];
    owed[msg.sender] = 0;
    (bool sent, ) = msg.sender.call{value: amount}("");
    require(sent, "payment failed");
}
```

Now a broken receiver harms only itself. If the payment fails, `require` reverts, and the entry in `owed` is restored.

### Creating contracts

`new Checkout(list)` deploys a contract from a contract. This is called a **factory**. The address follows from the creator's address and its nonce. With `new Checkout{salt: s}(list)`, it follows from the creator, the salt and the code, so it can be known before the deployment.

### Exercise

A teammate writes `address(token).call(abi.encodeWithSignature("transfer(address,uint)", to, 5));`. The call "works", but no token moves. Find two mistakes.

### Solution

The signature uses `uint`, but selectors are built from `uint256`, so no function matches. And the result of `call` is ignored, so nobody sees the failure. The fix is an interface: `require(token.transfer(to, 5))`, where the compiler checks the name and the types.

### Key points

- A call through an interface passes on a revert, while `call` returns `false` that you must check.
- An address without code answers a low-level call with success.
- `delegatecall` runs foreign code on your own storage.
- Let people withdraw what they are owed, and do not pay a list in a loop.

### Questions

Question: What is the difference between call and delegatecall?
Answer: With call, the target runs its code on its own storage and sees your contract as the sender. With delegatecall, the target's code runs on your storage and keeps the original sender and value. Proxies use delegatecall, and an untrusted target could overwrite anything in your contract.

Question: Why is transfer no longer recommended for sending ether?
Answer: It gives the receiver a fixed 2,300 gas, which is not enough for many contract wallets, and the gas cost of operations can change. Use call with the value, check the returned bool, and update your state before the call.

Question: Why is it safer to let users withdraw than to pay everyone in one loop?
Answer: One receiver that rejects the payment would block all others, and a growing list can need more gas than a block allows. With separate withdrawals the cost per call is fixed, and a failure touches only that user.

Question: Your contract calls a wrong address that has no code, with a low-level call. What is the result?
Answer: The call reports success, because there was nothing to fail. The contract may then believe that something happened. Check that the address has code, or use an interface, which makes that check for you.

## Inheritance, interfaces and libraries
Almost every real contract uses code from others: a tested token, an owner check, a pause switch. Solidity shares code by inheritance and by libraries.

### Inheriting

`contract Child is Parent` takes over everything that is not `private`. The compiler puts all of it into **one** deployed contract with one storage. There is no separate parent on the chain.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

abstract contract Pausable {
    bool public paused;

    error IsPaused();

    modifier whenRunning() {
        if (paused) revert IsPaused();
        _;
    }

    function _setPaused(bool value) internal virtual {
        paused = value;
    }
}

contract Store is Pausable {
    address public immutable owner = msg.sender;
    uint256 public sales;

    event PauseChanged(bool value);

    function pause(bool value) external {
        require(msg.sender == owner, "not the owner");
        _setPaused(value);
    }

    function _setPaused(bool value) internal override {
        super._setPaused(value);
        emit PauseChanged(value);
    }

    function buy() external whenRunning {
        sales += 1;
    }
}
```

An `abstract` contract cannot be deployed by itself. A function may be replaced only if it says `virtual`, and the new one must say `override`. `super` calls the version of the parent. The underscore at the start of `_setPaused` is a habit that marks internal functions.

`Pausable` has no function that anyone outside can call to pause. It gives the mechanism, and the child decides who may use it. Libraries of audited contracts are built this way. If you forget to add the check, everybody can pause, so read what a parent leaves to you.

### Several parents

A contract can have more than one parent: `contract Store is Pausable, Owned`. List them from the most basic to the most specific. When two parents define the same function, you must override it and name both: `override(A, B)`. `super` then walks through all parents in a fixed order, from right to left, so each one runs once.

If a parent's constructor needs arguments, pass them in the heading: `constructor(address a) Owned(a) { }`. State variables of the parents come first in storage, in the same order. This matters for upgrades.

### Interfaces and abstract contracts

| Aspect | Interface | Abstract contract |
|---|---|---|
| Function bodies | none | allowed |
| State variables | none | allowed |
| Constructor | no | yes |
| Function visibility | all external | any |
| Used for | talking to other contracts | sharing code |

### Libraries

A **library** is a set of functions without its own state. With `using ... for`, they look like methods of a type:

```solidity
library Percent {
    function percent(uint256 amount, uint256 rate) internal pure returns (uint256) {
        return amount * rate / 100;
    }
}

contract Billing {
    using Percent for uint256;

    function fee(uint256 amount) external pure returns (uint256) {
        return amount.percent(3);
    }
}
```

Functions marked `internal` are copied into your contract. A library with `external` functions is deployed on its own and used through `delegatecall`, which helps when your contract would be too big. A deployed contract may have at most 24,576 bytes of code.

### Composition

Inheritance puts everything into one contract with one storage. When parts have different owners or lifetimes, separate contracts that call each other are clearer. A price list used by five shops should be one contract with an address, not five copies.

### Using audited code

Do not write your own token, signature check or access control for production if a well reviewed library exists. OpenZeppelin Contracts is the most used one. Install a fixed version, and read each function that you inherit, because each public one becomes part of your contract:

```bash
forge install OpenZeppelin/openzeppelin-contracts@v5.1.0
```

### Exercise

`Store` should also refuse sales after a closing time. Write an abstract contract `Closing` with an immutable closing time from the constructor and a modifier `beforeClosing`, and show the new heading, constructor and `buy` of `Store`.

### Solution

```solidity
abstract contract Closing {
    uint256 public immutable closesAt;

    error Closed();

    constructor(uint256 time) {
        closesAt = time;
    }

    modifier beforeClosing() {
        if (block.timestamp >= closesAt) revert Closed();
        _;
    }
}

contract Store is Pausable, Closing {
    uint256 public sales;

    constructor(uint256 time) Closing(time) {}

    function buy() external whenRunning beforeClosing {
        sales += 1;
    }
}
```

Modifiers run in the order in which you write them, from left to right.

### Key points

- Inheritance is resolved by the compiler, and one contract with one storage is deployed.
- `virtual` allows a function to be replaced, and `override` replaces it.
- An interface has no code and no state, while an abstract contract can have both.
- Every public function of a parent becomes part of your contract, so read it.

### Questions

Question: What is the difference between an interface and an abstract contract?
Answer: An interface only lists external functions and has no code, state or constructor. An abstract contract can have all of these and leaves some functions open for its children. Use an interface to call other contracts and an abstract contract to share code.

Question: How many contracts are on the chain when Store inherits from Pausable and you deploy Store?
Answer: One. The compiler merges the code of all parents into Store, and all state variables share its storage. A parent has no address of its own.

Question: What does super do with several parents?
Answer: It calls the next version of the function in the fixed order that the compiler computes from the inheritance list, from the most specific to the most basic. So each parent's version runs once, if every one of them also calls super.

Question: You inherit from a pause module, and an audit finds that anyone can pause the contract. How can that happen?
Answer: Such modules often give internal functions and leave the access check to the child. If the child adds a public function without a check, everybody can call it. Every new door needs its own check of msg.sender.

## Token contracts: ERC-20 and ERC-721
A token is not a file or a coin that moves. It is a contract with a table: this address has that many. "Sending tokens" means changing two numbers in that table. Because every token offers the same functions, a wallet or a shop can work with a token that it has never seen. These agreements are called **ERC** standards.

### ERC-20, tokens that are all equal

ERC-20 covers things that are counted, such as credits or points, where each unit is the same as any other.

| Function | Meaning |
|---|---|
| `totalSupply()` | how many units exist |
| `balanceOf(owner)` | how many this address has |
| `transfer(to, amount)` | the caller sends its own units |
| `approve(spender, amount)` | the caller lets a spender take up to this amount |
| `allowance(owner, spender)` | how much the spender may still take |
| `transferFrom(from, to, amount)` | the spender moves units of the owner |

The core of such a contract is short:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract Credits {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value)
        external
        returns (bool)
    {
        allowance[from][msg.sender] -= value;
        balanceOf[from] -= value;
        balanceOf[to] += value;
        emit Transfer(from, to, value);
        return true;
    }
}
```

If the allowance or the balance is too small, the subtraction reverts. Nothing here creates units. A real token also has a `transfer`, a name, a symbol and a `_mint` function, and you would inherit all of it from an audited library.

### Why approve exists

A shop contract cannot see that someone sent it tokens, because the transfer happens inside the token contract. So paying takes two steps. The buyer calls `approve(shop, 50)` on the token. Then the buyer calls `shop.buy()`, and the shop calls `token.transferFrom(buyer, address(shop), 50)`.

Two risks belong to this design. An unlimited allowance lets a broken or bad spender take everything later, so approve only what is needed. And changing an allowance from 50 to 30 lets a spender who is quick use 50 first and then 30 more. Set it to 0 first, or use a function that lowers it by an amount.

Newer tokens offer `permit`, where the owner signs a message and the spender hands it in, so one transaction is enough.

### Decimals

`decimals()` only tells a display where to put the point. Many tokens use 18, and others use 6. With 6 decimals, one whole token is the number 1,000,000. Never assume 18.

### Tokens that behave differently

Some old tokens return nothing from `transfer`, some return `false` and do not revert, and some take a fee, so that less arrives than was sent. Use a wrapper such as `SafeERC20`, which accepts the first kind and reverts for the second. For the third kind, compare your balance before and after.

### ERC-721, tokens that are unique

With ERC-721, each token has its own id and one owner. It fits things that differ, such as a ticket for one seat. `ownerOf(id)` gives the owner, and `tokenURI(id)` gives the address of a description, which is usually kept outside the chain.

`safeTransferFrom` protects from a common accident. If the receiver is a contract, it must answer to `onERC721Received`, or the transfer reverts. Without this, a token could end up in a contract that has no way to move it. The price is that the receiver's code runs during your transfer, so it is an outside call with all its risks.

ERC-1155 handles many kinds in one contract, both unique and counted, and can move several in one call. With ERC-165, a contract tells which standards it supports, through `supportsInterface`.

### Exercise

A user calls `token.transfer(address(shop), 50)` and expects the shop to hand over a ticket. Nothing happens. Explain it, and describe the right steps.

### Solution

The transfer changed two numbers inside the token contract, and the shop was never called. The shop now has 50 units that it cannot assign to anybody. The right way is `approve` on the token and then a function of the shop that calls `transferFrom`, so that payment and ticket happen in one transaction, both or neither.

### Key points

- A token is a contract with a table of balances, and a transfer changes that table.
- `approve` plus `transferFrom` lets another contract collect a payment.
- Read `decimals`, and do not assume 18.
- Use a safe wrapper, because some tokens return nothing or return false.

### Questions

Question: Explain approve and transferFrom.
Answer: The owner calls approve to let a spender take up to an amount. The spender then calls transferFrom to move units from the owner. A contract needs this because it is not informed about a plain transfer, so it collects the payment itself inside its own function.

Question: What is the risk of an unlimited allowance?
Answer: The spender can take all present and future units of the owner at any time. If that contract has a bug or can be upgraded by a bad person, the user loses everything there. Approve the needed amount and set it back to zero afterwards.

Question: What is the difference between ERC-20 and ERC-721?
Answer: ERC-20 counts equal units per address, so only the amount matters. ERC-721 gives each token an id and a single owner, so each one is different. ERC-1155 can hold both kinds in one contract.

Question: Why does safeTransferFrom of ERC-721 call the receiver, and what does that mean for your code?
Answer: It checks that a contract knows how to handle the token, so that tokens do not get stuck. It also means that foreign code runs in the middle of your function. Update your state before the transfer, as with any outside call.

## Testing contracts with Foundry
You cannot fix a contract with a small release on Monday. The tests must find the bug first. Foundry lets you write tests in Solidity, and each test runs on a fresh local copy of the chain within milliseconds.

### A first test file

A test is a contract that inherits from `Test`. `setUp` runs before each test function, and every function whose name starts with `test` is a test.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Rental} from "../src/Rental.sol";

contract RentalTest is Test {
    Rental rental;
    address asha = makeAddr("asha");

    function setUp() public {
        rental = new Rental();
        vm.deal(asha, 1 ether);
    }

    function test_TakeBackReturnsTheDeposit() public {
        vm.startPrank(asha);
        rental.pay{value: 0.5 ether}();
        rental.takeBack();
        vm.stopPrank();
        assertEq(asha.balance, 1 ether);
        assertEq(rental.deposits(asha), 0);
    }

    function test_RevertWhen_NothingPaid() public {
        vm.prank(asha);
        vm.expectRevert(Rental.NothingToReturn.selector);
        rental.takeBack();
    }
}
```

`vm` gives **cheatcodes**, commands that change the test chain:

| Cheatcode | Effect |
|---|---|
| `vm.prank(who)` | the next call comes from this address |
| `vm.startPrank`, `vm.stopPrank` | all calls between them do |
| `vm.deal(who, amount)` | sets the ether balance |
| `vm.warp(time)`, `vm.roll(number)` | sets the block time or number |
| `vm.expectRevert(data)` | the next call must revert like this |
| `vm.expectEmit()` | the next call must emit the event that you emit first |

Run the tests with `forge test`. `forge test --match-test TakeBack -vvvv` runs one and prints every call with its arguments, which is the best tool for debugging.

### What to test

For each function, ask: who may call it, with which values, and in which state? Test the good path, each revert with its exact error, the events, and the borders: zero, the maximum, the last second before and the first second after a deadline. Then test the wrong caller for each protected function. A missing access check never shows up in a test of the good path.

### Fuzz tests

When a test has parameters, Foundry calls it many times, 256 by default, with random values. You check a rule that holds for all of them:

```solidity
function testFuzz_FeeNeverExceedsAmount(uint256 amount) public view {
    amount = bound(amount, 1, 1e30);
    (uint256 fee, uint256 sum) = shop.withFee(amount, 5);
    assertLe(fee, amount);
    assertEq(sum, amount + fee);
}
```

`bound` moves the random value into a range that makes sense. When a run fails, Foundry looks for a smaller failing input, shows it and tries it again next time. Borders such as 0 and the largest number are tried often.

### Invariant tests

An **invariant** is a statement that is true after any series of calls: "the ether in the contract is at least the sum of all deposits". Foundry calls random functions in a random order and checks each `invariant_` function after each call. A small helper contract, called a handler, makes sure that the calls are sensible and adds up the expected totals. This finds bugs that need three unusual steps in a row, and people rarely think of those.

### Other tools

- **Fork tests** run against a copy of a real chain (`forge test --fork-url $RPC`), so you test with the real token contract and not with your idea of it.
- `forge coverage` shows lines that no test ran. Full coverage does not prove that the code is right.
- Static analyzers such as Slither read the code and report known patterns, for example an unchecked call.
- An external **audit** comes after all of that. Auditors find deeper problems when the simple ones are gone.

### Exercise

`Store` from the lesson on inheritance has `pause`. Write two tests: the owner can pause and `buy` then reverts, and a stranger cannot pause.

### Solution

```solidity
function test_OwnerCanPause() public {
    store.pause(true);
    vm.expectRevert(Pausable.IsPaused.selector);
    store.buy();
}

function test_RevertWhen_StrangerPauses() public {
    vm.prank(makeAddr("stranger"));
    vm.expectRevert("not the owner");
    store.pause(true);
}
```

The test contract itself deployed `store` in `setUp`, so it is the owner and needs no `prank`. `Pausable` must be imported too.

### Key points

- `setUp` gives each test a fresh start, and cheatcodes set the caller, the time and balances.
- Test each revert with its exact error and each protected function with a wrong caller.
- Fuzz tests check a rule for many inputs, and invariant tests check it for many series of calls.
- Coverage, analyzers and audits add to tests and do not replace them.

### Questions

Question: How do you test that only the owner can call a function?
Answer: Use vm.prank with another address, state the expected error with vm.expectRevert, and call the function. Also test that the owner succeeds, so that the first test does not pass for a wrong reason.

Question: What is the difference between a fuzz test and an invariant test?
Answer: A fuzz test runs one test function with many random inputs. An invariant test runs random series of calls to several functions and checks after each one that a statement still holds. The second finds bugs that depend on the order of actions.

Question: How do you test a rule that starts after 30 days?
Answer: Move the time of the test chain with vm.warp. Test just before the limit, exactly at the limit and after it, because mistakes such as > in place of >= show up only at the border.

Question: The tests cover 100 percent of the lines. Is the contract safe to deploy?
Answer: No. Coverage says that each line ran, not that every state and order was checked, and it says nothing about code that is missing, such as an access check. Add invariants, attack tests, static analysis and a review by other people.
