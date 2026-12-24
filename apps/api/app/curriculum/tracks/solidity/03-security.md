---
title: Security in depth
level: advanced
---

## Reentrancy
The most famous bug in this field needs no broken math and no stolen key. It comes from one line in the wrong place.

### How the attack works

When your contract sends ether or calls another contract, the other side runs its own code before your function continues. That code can call your contract again, at a moment when your data is only half updated.

```solidity
// Unsafe: the balance is still there during the payment
function withdraw() external {
    uint256 amount = balances[msg.sender];
    (bool sent, ) = msg.sender.call{value: amount}("");
    require(sent, "payment failed");
    balances[msg.sender] = 0;
}
```

An attacker writes a contract that pays in 1 ether and calls `withdraw`:

```solidity
contract Attacker {
    Bank private immutable bank;

    constructor(Bank target) {
        bank = target;
    }

    function start() external payable {
        bank.deposit{value: 1 ether}();
        bank.withdraw();
    }

    receive() external payable {
        if (address(bank).balance >= 1 ether) {
            bank.withdraw();
        }
    }
}
```

Follow the steps. `withdraw` reads 1 ether and sends it. The ether arrives in `receive`, which calls `withdraw` again. The line that sets the balance to zero has not run yet, so the second call also reads 1 ether and sends it. This repeats until the bank is empty. Only then do all the waiting calls finish, one after the other, and set a balance to zero that was long paid out.

### The fix: checks, effects, interactions

Write each function in this order:

1. **Checks**: is the caller allowed, are the values fine?
2. **Effects**: change your own state.
3. **Interactions**: call other contracts and send ether.

```solidity
function withdraw() external {
    uint256 amount = balances[msg.sender];
    require(amount > 0, "nothing to withdraw");
    balances[msg.sender] = 0;
    (bool sent, ) = msg.sender.call{value: amount}("");
    require(sent, "payment failed");
}
```

Now a second call finds a balance of zero and reverts. If the payment fails, `require` reverts everything, and the balance is back.

### A guard as a second line

Sometimes several functions share data, or the order cannot be made perfect. A **reentrancy guard** locks the contract while a function runs:

```solidity
bool private locked;

modifier nonReentrant() {
    require(!locked, "reentrant call");
    locked = true;
    _;
    locked = false;
}
```

Libraries offer a tested version, also one that uses transient storage and is cheaper. The guard must be on **every** function that touches the shared data, because the attacker can come back through a different door. For example, during `withdraw` the attacker calls `transferBalance` and moves the amount that is about to be paid out. This is **cross-function** reentrancy.

### Less obvious forms

- **Token callbacks.** `safeTransferFrom` of ERC-721 and ERC-1155 call the receiver, and some ERC-20 tokens have hooks. Ether is not the only way in.
- **Several contracts.** Two contracts of one system share data. The guard of the first does not protect the second.
- **Read-only reentrancy.** Your state is half updated, and the attacker does not call you. The attacker calls a third contract that reads a price from your `view` function and gets a wrong value. A modifier like the one above cannot be used on a `view` function, because it writes. Such functions can check the lock and revert if it is set.

### How to find it

Mark every line that calls out: `.call`, transfers of tokens, calls through an interface, `new`. For each of them ask what is not yet updated at this moment, and what someone could do with any public function right now. A test for it is short: write the attacker contract, run it and check that the attacker ends with no more than it paid in.

### Exercise

A team says: "Our `withdraw` has a reentrancy guard, so we are safe." The same contract has this function. What can an attacker do, and what is the smallest fix?

```solidity
function claimBonus() external {
    require(!claimed[msg.sender], "already claimed");
    (bool sent, ) = msg.sender.call{value: BONUS}("");
    require(sent, "payment failed");
    claimed[msg.sender] = true;
}
```

### Solution

The guard on `withdraw` does nothing for `claimBonus`. The attacker claims from a contract, and its `receive` function calls `claimBonus` again. The flag is still false, so each inner call pays one more bonus. The smallest fix is the right order: move `claimed[msg.sender] = true;` to the line after the check. The inner call then reverts. Adding the guard here as well is a good second line.

### Key points

- Every call to another contract can come back into yours before your function ends.
- Do checks first, then change your state, then call out.
- A guard must cover every function that shares the data, not only the one that pays.
- Tokens with callbacks and view functions read by others are also risks.

### Questions

Question: Explain a reentrancy attack in a few sentences.
Answer: A contract sends ether or calls out before it updates its own state. The receiver's code calls the contract again and finds the old state, for example a balance that should be zero. It repeats this until the money is gone.

Question: If the payment fails after the balance was set to zero, does the user lose the money?
Answer: No. The failed require reverts the whole call, and that undoes the change of the balance too. That is why updating the state first is safe.

Question: Why is a guard on the withdraw function alone not always enough?
Answer: The attacker can come back through another function that uses the same data, such as an internal transfer between users. All functions that share that data need the guard, and the order of steps should still be right.

Question: What is read-only reentrancy?
Answer: During a call out of your contract, your state is half updated. Another contract that reads one of your view functions at that moment gets a wrong value and may act on it, for example with a wrong price. The view function can check the lock and revert.

## Access control and signatures
Many large losses had no clever trick at all. A function that only the owner should call could be called by everyone. Access control is simple in theory, and it fails because someone forgets it once.

### Owner and roles

The smallest form is one owner and a modifier `onlyOwner`, as in an earlier lesson. It has two weak points. One key can do everything, and if the ownership is given to a mistyped address, it is gone forever. So transfer it in two steps:

```solidity
address public owner = msg.sender;
address public pendingOwner;

error NotAllowed();

function offerOwnership(address next) external {
    if (msg.sender != owner) revert NotAllowed();
    pendingOwner = next;
}

function acceptOwnership() external {
    if (msg.sender != pendingOwner) revert NotAllowed();
    owner = pendingOwner;
    pendingOwner = address(0);
}
```

The new owner must act, which proves that the address works. For more than one kind of task, use **roles**: one address may pause, another may set prices, and a third may give roles. A stolen key then does limited harm.

In production, the owner should not be a single key. Use a **multisig** contract, where for example three of five people must sign, and a **timelock**, which shows a change publicly and lets it run only after a delay, so users can react.

### msg.sender, not tx.origin

`tx.origin` is the account that started the whole transaction. `msg.sender` is the direct caller. If the owner is tricked into calling a bad contract, that contract can call yours, and then `tx.origin` is still the owner. So never check it for permission. Do not use `msg.sender == tx.origin` as a test for "is a person" either. Contract wallets are normal users, and since the Pectra upgrade a normal account can run contract code too.

### Unprotected doors to look for

- An `initialize` function that anyone can call, or that can be called twice.
- `mint`, `burn`, `setPrice` or `withdraw` without a check.
- A function that was meant to be `internal` and is `public`.
- A function that takes `from` as an argument and does not compare it with `msg.sender`.

### Signed messages

A user can also give permission by signing a message outside the chain. The contract then checks who signed it. The EVM function `ecrecover` takes a hash and the signature, and returns the address of the signer. This allows actions where someone else sends the transaction and pays the gas.

A signature is a kind of cheque, so ask what else it could be used for:

- **Replay**: the same signature is handed in twice. Put a nonce for each signer in the message and use each only once.
- **Another chain or contract**: put the chain id and the contract address in the message.
- **Forever valid**: put a deadline in the message.
- **Bad signature**: `ecrecover` returns the zero address and does not revert. If the expected signer is an unset variable, zero equals zero and the check passes.
- **Two forms**: for one valid signature, a second valid form can be computed. So do not use the signature itself as the id of a used permission.

**EIP-712** is the standard for structured messages. It defines a **domain** with the name, version, chain id and contract, and wallets show the fields to the user in place of a meaningless hash. Use a library for the check:

```solidity
bytes32 private constant ORDER_TYPE = keccak256(
    "Order(address buyer,uint256 item,uint256 nonce,uint256 deadline)"
);
mapping(address => uint256) public nonces;

function orderFor(address buyer, uint256 item, uint256 deadline, bytes calldata sig)
    external
{
    require(block.timestamp <= deadline, "too late");
    bytes32 data = keccak256(
        abi.encode(ORDER_TYPE, buyer, item, nonces[buyer]++, deadline)
    );
    address signer = ECDSA.recover(_hashTypedDataV4(data), sig);
    require(signer == buyer, "wrong signer");
    _order(buyer, item);
}
```

`ECDSA.recover` reverts for a bad signature and rejects the second form. `_hashTypedDataV4` adds the domain. The nonce goes up by one, so the same signature never matches again.

Contract wallets have no key and cannot make such a signature. The standard ERC-1271 lets the contract answer the question "is this signature valid for you?", and libraries have a check that handles both kinds.

### Exercise

A game pays a prize when a server signs `keccak256(abi.encode(player, amount))`. The contract checks the signer and pays. Name three attacks and the missing fields.

### Solution

The player can hand in the same signature many times, so a nonce or a prize id is missing. The signature also works on a second copy of the contract or on another chain, so the contract address and the chain id are missing. And an old signature works forever, so a deadline is missing. With EIP-712 the domain solves the second point, and the message needs the other two fields.

### Key points

- Check `msg.sender` in every function that not everyone may use, and never `tx.origin`.
- Hand over ownership in two steps, and hold strong roles with several signers and a delay.
- A signed message needs a nonce, a deadline, the chain id and the contract address.
- `ecrecover` returns the zero address for a bad signature, so use a library.

### Questions

Question: Why is tx.origin unsafe for a permission check?
Answer: It is the account that started the transaction, not the direct caller. When the owner calls a bad contract, that contract can call yours and tx.origin still shows the owner. msg.sender would show the bad contract.

Question: How do you stop a signature from being used twice?
Answer: Include a nonce for the signer in the signed message, and mark it as used in the same call. A deadline and the domain with chain id and contract address limit where and how long the signature is valid.

Question: Why transfer ownership in two steps?
Answer: With one step, a typing error gives the contract to an address that nobody controls, and that cannot be undone. In two steps, the new owner must call accept, which proves that the address is right and working.

Question: What can go wrong when you call ecrecover directly?
Answer: It returns the zero address for an invalid signature, and this can match an owner variable that was never set. It also accepts a second form of the same signature. A reviewed library reverts in both cases.

## Arithmetic, rounding and price oracles
Since version 0.8, a sum that is too big reverts. That removed one class of bugs. The remaining ones are quieter: the contract does not stop, it only calculates something that you did not mean.

### What the compiler checks and what it does not

`+`, `-` and `*` revert when the result does not fit. Two things are not checked.

- An `unchecked { ... }` block turns the check off to save gas. Use it only where you can prove the limits.
- A **cast** to a smaller type cuts silently. `uint8(300)` with a variable of value 300 gives 44, because only the lowest 8 bits stay.

A check that reverts can be a problem too. If an overflow happens in a function that everybody needs, the function stops working for all.

### Rounding always favors someone

Division drops the rest, so in each division somebody loses a tiny amount. Decide who: round **in favor of the contract**, never of the user. Round down what you pay out, and round up what you collect.

```solidity
function divUp(uint256 a, uint256 b) internal pure returns (uint256) {
    return a == 0 ? 0 : (a - 1) / b + 1;
}
```

If the user wins the rounding, a script can repeat the action thousands of times. Also watch for a result of zero: a fee of 1 percent on 99 units is 0, so someone can split a big payment into free small ones.

### The first deposit problem

Shared pools often give out **shares**: `shares = amount * totalShares / totalAssets`. Now an attacker is the first user, and puts in 1 unit for 1 share. Then the attacker sends 10,000 units directly to the contract, without calling a function. The next user puts in 15,000 units and gets `15000 * 1 / 10001`, which is 1 share. Both now own half of 25,001 units, so the attacker takes out 12,500 and has gained about 2,499.

The damage came from two facts: the balance could be raised from outside, and the rounding was brutal. Fixes are to track deposits in your own variable, to revert when the shares are 0 or below a minimum given by the user, and to add virtual shares and assets to the formula, as modern libraries do.

### Oracles

A contract cannot fetch a web page, since each node would get a different answer. Data from outside comes from an **oracle**, a contract into which someone writes values. Now your contract is only as good as that value.

The worst source is a price that one can move within the same transaction, such as the ratio of two balances in an exchange pool. With a **flash loan**, anyone can borrow a very large amount without security, if it is paid back in the same transaction. The attacker borrows, moves the price in the pool, uses your contract at the false price, moves the price back and repays the loan. If any step fails, everything reverts, so the attempt costs only gas.

Better sources:

- A feed that combines many reporters. Then check the answer before use.
- An average over time from a pool, which costs much more to move.
- Two independent sources with a limit on their difference.

```solidity
function readPrice() internal view returns (uint256) {
    (, int256 answer, , uint256 updatedAt, ) = feed.latestRoundData();
    require(answer > 0, "bad price");
    require(block.timestamp - updatedAt <= MAX_AGE, "old price");
    return uint256(answer);
}
```

A feed that stopped still returns its last value, so the age must be checked. Read the number of decimals from the feed too. A mismatch between 8 and 18 decimals is a factor of ten billion.

### Exercise

A shop converts a price of `cents` into units of a token with 6 decimals, where one token is worth `rate` cents. A teammate wrote `cents / rate * 1e6`. For 250 cents and a rate of 100, what does it charge, and what is right?

### Solution

It charges `250 / 100 * 1e6`, which is 2,000,000 units or 2 tokens, because the division already dropped the half. The right formula is `divUp(cents * 1e6, rate)`, which gives 2,500,000 units, or 2.5 tokens. It multiplies first, and it rounds up, because the shop collects.

### Key points

- Casts to smaller types and `unchecked` blocks are not protected from overflow.
- Round in favor of the contract, and watch for results of zero.
- Do not trust the token balance of your contract as a measure, because anyone can raise it.
- Never use a price that one transaction can move, and check the age and sign of a feed.

### Questions

Question: Does Solidity 0.8 make arithmetic safe?
Answer: It makes +, - and * revert when the result does not fit. It does not check casts to smaller types or code in unchecked blocks, and it cannot know about lost digits from a division in the wrong order. Reverting can also block a function that everyone needs.

Question: In which direction should a contract round?
Answer: In its own favor: down when it pays out and up when it collects. Otherwise users can repeat a small action many times and take the difference from the others.

Question: What is a flash loan, and why does it matter for security?
Answer: It is a loan without security that must be repaid in the same transaction. It gives anyone a huge amount for a moment, so a price that depends on the balances of one pool can be moved. Assume that every attacker has unlimited funds for one transaction.

Question: A contract takes the price from the current balances of an exchange pool. What do you say in the review?
Answer: The price can be moved and moved back within one transaction, so an attacker can use the contract at a false price. Use a feed with several reporters or an average over time, check its age and sign, and limit how far the price may jump.

## Blocked contracts, front-running and randomness
The last group of risks comes from the platform itself. Everyone can see your state, everyone can see waiting transactions, and somebody else decides about their order.

### Contracts that get stuck

A **denial of service** makes a contract unusable, often by accident. Typical causes:

- A loop over a list that grows without limit.
- One transfer in a chain of steps that a receiver can make fail. In an auction that must pay back the last bidder before it accepts a new one, a bidder whose contract rejects ether wins forever.
- A check for an exact balance. Anyone can send one wei by force, and `require(address(this).balance == goal)` never holds again.
- A single key that must act and is lost.

The answers are limits on lists, pull payments, `>=` in place of `==`, and a way out after a deadline that needs nobody's permission.

### Everyone sees waiting transactions

A signed transaction usually waits in a public pool, the **mempool**, before a validator puts it in a block. Others can read it and place their own transaction before it or after it. This is **front-running**. Suppose a contract pays a reward to the first who sends the solution of a puzzle. You send it, a bot copies the solution from the pool, pays a higher tip and is first.

A **sandwich** puts one transaction before and one after yours. If you exchange tokens and accept any result, the bot moves the price before you and back after you. So every function whose result depends on a changing state needs a limit from the caller, such as `minReceived`, and a deadline.

### Commit and reveal

For secrets such as bids or answers, use two steps. First everyone sends only a hash. When that phase is over, everyone shows the real value.

```solidity
mapping(address => bytes32) public commits;
uint256 public immutable revealFrom;

function commit(bytes32 hash) external {
    require(block.timestamp < revealFrom, "too late");
    commits[msg.sender] = hash;
}

function reveal(uint256 bid, bytes32 salt) external {
    require(block.timestamp >= revealFrom, "too early");
    bytes32 expected = keccak256(abi.encode(msg.sender, bid, salt));
    require(commits[msg.sender] == expected, "no match");
    delete commits[msg.sender];
    _accept(msg.sender, bid);
}
```

The **salt** is a random number that the user keeps. Without it, others could hash every likely bid and compare. The sender's address is in the hash, so nobody can copy a foreign commit. Think about people who never reveal, for example with a small deposit that they lose.

### Randomness

Every node must get the same result, so there is no real random number in the EVM. `block.timestamp` and block hashes are known to the code that runs in the same block. An attacker's contract computes the same "random" number first and plays only when it wins. `block.prevrandao` gives a value from the consensus layer. It is better, but a validator can influence it a little by leaving out a block, and it is known within the block.

When something of value depends on chance, take the number from a later step that nobody knew when the players decided: commit and reveal by the players, or an oracle that delivers a random number with a proof.

### Time

`block.timestamp` is set by the validator. On Ethereum, blocks come every 12 seconds or a multiple of it, so there is little room to cheat. On other chains, the rules differ. Use it for deadlines of hours and days, and not as a source of chance.

### Exercise

An auction contract stores the highest bid. When a higher bid comes, it does `require(payable(lastBidder).send(lastBid))` and then stores the new bidder. Describe an attack and rewrite the logic in words.

### Solution

The attacker bids from a contract without a `receive` function. Every later bid tries to pay the attacker back, this fails, and the bid reverts, so the attacker wins at a low price. In the new version, the contract writes `owed[lastBidder] += lastBid` and stores the new bidder. The old bidder calls `withdraw` when they like. No bid depends on another person's code anymore.

### Key points

- One failing receiver or one growing list must never be able to stop the whole contract.
- Waiting transactions are public, so callers need limits and deadlines.
- Commit and reveal hides a value until all have decided, and it needs a salt.
- Nothing inside a block is random for code that runs in the same block.

### Questions

Question: What is front-running, and how can a contract reduce it?
Answer: Someone sees your waiting transaction and gets their own placed before it. Let callers state a limit such as a minimum result and a deadline, and use commit and reveal for secrets. Then a copied or reordered transaction brings less or nothing.

Question: Why is keccak256 of block.timestamp and msg.sender not a random number?
Answer: Both values are known to any code in the same block. An attacker's contract computes the result first and takes part only when it wins. Use a value fixed after the decision, such as commit and reveal or a random oracle with a proof.

Question: Why does a commit need a salt?
Answer: Bids and answers come from a small set of likely values. Without a salt, others hash each of them and compare with the commit. A random salt makes guessing impossible, and the user shows it in the reveal step.

Question: A contract has require(address(this).balance == 10 ether) before it pays out. What is the risk?
Answer: Ether can be forced into a contract, so one extra wei breaks the condition forever and the money is stuck. Use a counter of your own or a check with >=.

## Upgrades, proxies and safe deployment
Deployed code is fixed. That is the promise to the users, and a problem on the day you find a bug. There are several ways to live with it, and each one costs some trust.

### Options without an upgrade

- **No change at all.** Best for small, finished contracts. Users trust the code only.
- **Parameters.** The owner can change numbers within limits that are written in the code.
- **Pause.** A role can stop new deposits. Withdrawals should stay possible.
- **A new version.** Deploy a second contract, and let users move by themselves.

### How a proxy works

With a **proxy**, users always call one address. This contract holds the data and has almost no code. It forwards each call to a **logic contract** with `delegatecall`, so the logic runs on the storage of the proxy. For an upgrade, the proxy stores the address of a new logic contract.

```solidity
fallback() external payable {
    address target = _logic();
    assembly {
        calldatacopy(0, 0, calldatasize())
        let ok := delegatecall(gas(), target, 0, calldatasize(), 0, 0)
        returndatacopy(0, 0, returndatasize())
        switch ok
        case 0 { revert(0, returndatasize()) }
        default { return(0, returndatasize()) }
    }
}
```

The `assembly` block uses EVM instructions directly, because the proxy does not know the types of the functions it forwards. It copies the input, runs the target's code, and returns or reverts with whatever came back. Do not write your own proxy for production. Read it once to understand it, and use an audited one.

| Kind | Upgrade function is in | Note |
|---|---|---|
| Transparent | an admin contract next to the proxy | the admin cannot call the logic by accident |
| UUPS | the logic contract | cheaper, but a new logic without it can never be upgraded again |
| Beacon | a shared contract | one change upgrades many proxies |

### Storage must keep its order

The proxy knows only slots, not names. If the new version puts a variable in front, every later one moves to a different slot.

```solidity
contract BoxV1 {
    address public owner;    // slot 0
    uint256 public value;    // slot 1
}

contract BoxWrong {
    uint256 public fee;      // slot 0, reads the old owner
    address public owner;    // slot 1, reads the old value
    uint256 public value;    // slot 2
}

contract BoxV2 {
    address public owner;    // slot 0
    uint256 public value;    // slot 1
    uint256 public fee;      // slot 2, new and still zero
}
```

So never reorder, remove or change the type of old variables, and add new ones only at the end. The proxy's own data, such as the address of the logic, lies at special slots computed from a hash, so it cannot meet your variables. Parents need care too, because a new variable in a parent moves everything in the child. **Namespaced storage** solves this: each module keeps its data in one struct at a slot computed from its name. Tools compare the layout of two versions. Run them in every build.

### Constructors do not run for the proxy

A constructor sets the storage of the logic contract, not of the proxy. So upgradeable contracts use a function `initialize` that may run once. Three mistakes are common: the proxy is deployed and initialized in two transactions, and someone else is faster; the logic contract itself stays open for initialization; and a new version forgets the values that it needs. Pass the call to `initialize` in the constructor of the proxy, and lock the logic contract in its own constructor.

### Deploying

Write the deployment as a script, and run the same script on a local chain, on a test network and on the main chain:

```bash
forge script script/Deploy.s.sol --rpc-url $RPC --account deployer
forge script script/Deploy.s.sol --rpc-url $RPC --account deployer \
  --broadcast --verify
```

The first line only simulates. `--broadcast` sends the transactions, and `--verify` publishes the source code. Keep keys in an encrypted keystore or a hardware wallet, never in a file of the project. After the deployment, check the owner and all addresses on the chain, move the ownership to the multisig, and watch the events. Have a written plan for an incident: who can pause, how to reach them, and what to tell the users.

### Exercise

Version 1 has `address owner; bool active; uint256 total;`. A teammate proposes `address owner; bool active; bool closed; uint256 total;` for version 2 behind the same proxy. Is it safe?

### Solution

`owner` takes 20 bytes and `active` takes 1 byte, so both are in slot 0, and `total` is in slot 1. `closed` takes one free byte in slot 0, and `total` stays in slot 1. So the layout still fits, and the new byte is zero. It works, but only because of the free space. A `uint256` at that place would destroy `total`. Let a tool compare the layouts, and put new variables at the end as a rule.

### Key points

- A proxy holds the data and runs the code of a logic contract with `delegatecall`.
- Storage is matched by position, so only add variables at the end.
- Use `initialize` in place of a constructor, and make sure nobody else can call it.
- An upgrade right is a power over all users, so give it to several signers with a delay.

### Questions

Question: How can a contract be upgraded when its code cannot change?
Answer: Users call a proxy that keeps the data and forwards calls with delegatecall to a logic contract. An upgrade stores the address of a new logic contract in the proxy. The address and the data stay the same, and the code that runs is new.

Question: Why can a new variable at the top of a contract destroy the data of a proxy?
Answer: Storage is matched by slot number and not by name. A new first variable moves every later one to another slot, so the new code reads and writes the wrong values.

Question: Why do upgradeable contracts use initialize?
Answer: A constructor runs when the logic contract is deployed and writes to the logic contract's storage. The proxy's storage stays empty. A function called through the proxy sets the right storage, and it must run only once and in the same transaction as the deployment.

Question: What do users lose when a contract is upgradeable, and how do you limit that?
Answer: They no longer trust only the code but also the people who can change it. Limit it with a multisig, a timelock that shows changes in advance, public source code, and a way to leave before a change becomes active.
