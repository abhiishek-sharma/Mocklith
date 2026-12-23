---
title: Solidity
group: languages
summary: Write and secure smart contracts for Ethereum and compatible chains.
aliases: Ethereum smart contracts, smart contracts, EVM
---

# Basic

## Contracts, state and visibility
A smart contract is a program stored on a blockchain. Its state variables are kept on the chain, and its functions change them. A call that changes state is a transaction, which costs a fee called gas. A `view` function only reads, so calling it from outside the chain costs nothing. Visibility says who may call: `external` and `public` can be called from outside, while `internal` and `private` cannot. `private` does not mean secret. It only stops other contracts from reading the variable in code. Anyone can read all stored data from the chain, so never store a password or a hidden answer. Deployed code cannot normally be changed, so test it well first.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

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

Question: A contract stores a secret answer in a private variable. Is it safe?
Answer: No. Private only stops other contracts from reading it in code. All stored data is public on the chain, so anyone can read the answer directly.

## Checking the caller and undoing changes
Anyone can call an external function, so a contract must check who is calling. `msg.sender` is the address that made the current call. Put the check first, often in a `modifier` that several functions share. If a check fails, `revert` or `require` stops the call and undoes every state change made in it. A custom error costs less gas than a long text message and can carry values. Do not use `tx.origin` to check the owner. It is the person who started the whole transaction, so if the owner is tricked into calling a bad contract, that contract can call yours and pass the check.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract Settings {
    address public immutable owner;
    uint256 public limit;

    error NotOwner(address caller);

    constructor() {
        owner = msg.sender;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner(msg.sender);
        _;
    }

    function setLimit(uint256 newLimit) external onlyOwner {
        limit = newLimit;
    }
}
```

Question: Why is tx.origin unsafe for checking that the owner is calling?
Answer: It is the account that started the transaction, not the direct caller. If the owner is tricked into calling a bad contract, that contract can call yours and tx.origin is still the owner.

# Intermediate

## Storage, memory and calldata
Arrays, structs and strings need a data location. `storage` is the contract's lasting data and is the most expensive to write. `memory` exists only during the call. `calldata` is the read-only input of an external call, and it avoids a copy, so use it for arguments you only read. The location changes the meaning of an assignment. A local `storage` variable points at the real data, so changing it changes the contract. A `memory` variable that you fill from storage is a copy, and changes to it are lost at the end of the call. To save gas, read a stored value once into a local variable, work on that, and write it back once.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract Profiles {
    struct Profile {
        string name;
        uint256 visits;
    }

    mapping(address => Profile) private profiles;

    function setName(string calldata name) external {
        profiles[msg.sender].name = name;
    }

    function recordVisit() external {
        Profile storage profile = profiles[msg.sender];
        profile.visits += 1;
    }

    function wrongVisit() external view returns (uint256) {
        Profile memory copy = profiles[msg.sender];
        copy.visits += 1;
        return copy.visits;
    }
}
```

Question: A function loads a struct into a memory variable and changes a field, but the contract's data stays the same. Why?
Answer: Loading into memory makes a copy that exists only during the call. Use a storage variable, which points at the real data, or write the changed copy back.

## Loops that grow until they fail
Every step costs gas, and a block has a gas limit. A loop over a list that users can make longer works in tests, then one day needs more gas than a block allows. After that, the function can never finish. The same design has a second problem: if the loop sends Ether to each person, one receiver that rejects the payment can make the whole call fail for all. The usual fix is pull payment. Record what each person is owed, and let each one withdraw their own share in a separate call. If you must process a list, do it in pages with a start and an end. Emit events for history, because they cost less than storage, but contracts cannot read them.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract Rewards {
    mapping(address => uint256) public owed;

    event Withdrawn(address indexed account, uint256 amount);

    function addReward(address account) external payable {
        owed[account] += msg.value;
    }

    function withdraw() external {
        uint256 amount = owed[msg.sender];
        require(amount > 0, "nothing owed");
        owed[msg.sender] = 0;

        (bool sent, ) = msg.sender.call{value: amount}("");
        require(sent, "payment failed");
        emit Withdrawn(msg.sender, amount);
    }
}
```

Question: Why is it safer to let users withdraw their own money than to pay everyone in one loop?
Answer: A growing loop can need more gas than a block allows, and one receiver that rejects payment can block everyone. With separate withdrawals the cost per call stays fixed, and one failure affects only that user.

# Advanced

## Reentrancy and the order of steps
When a contract sends Ether or calls another contract, the other side runs its own code before your function continues. It can call back into your contract while your data is only half updated. If you send the money first and set the balance to zero after, the attacker withdraws again and again. This is reentrancy. The defense is an order: check the conditions, update your own state, and only then call out. Add a reentrancy guard when several functions share the same data, because the attacker can come back through a different one. View functions can also give wrong values in the middle of such a call, which hurts other contracts that trust them. Tokens with hooks can call the receiver too, so Ether is not the only risk.

```solidity
// Unsafe: the balance is still there during the call
function withdrawUnsafe() external {
    uint256 amount = balances[msg.sender];
    (bool sent, ) = msg.sender.call{value: amount}("");
    require(sent, "payment failed");
    balances[msg.sender] = 0;
}

// Safer: the state is updated before the call
function withdraw() external {
    uint256 amount = balances[msg.sender];
    balances[msg.sender] = 0;
    (bool sent, ) = msg.sender.call{value: amount}("");
    require(sent, "payment failed");
}
```

Question: If the payment fails after the balance was already set to zero, does the user lose the money?
Answer: No. The failed require reverts the whole call, which undoes the balance change too. That is why updating the state before the external call is safe.

## Upgradeable contracts and delegatecall
Deployed code is fixed, so upgradeable systems use two contracts. Users call a proxy, which holds the data. The proxy uses `delegatecall` to run the code of a logic contract on the proxy's own storage. To upgrade, the proxy is pointed at new logic. Storage is matched by position, not by name. If the new version reorders variables or puts one in front, it reads the wrong data, so only add new ones at the end or use separate named storage areas. A constructor sets up only the logic contract, so you need an `initialize` function that can run once. If you forget to protect it, someone else can call it and take over. Upgrades also mean that users must trust whoever holds the key, so many teams add a time delay and several signers.

```solidity
// Version 1
contract BoxV1 {
    address public owner;    // slot 0
    uint256 public value;    // slot 1
}

// Wrong: owner is now read from the slot that holds value
contract BoxWrong {
    uint256 public fee;
    address public owner;
    uint256 public value;
}

// Right: new variables go at the end
contract BoxV2 {
    address public owner;
    uint256 public value;
    uint256 public fee;
}
```

Question: Why can adding a new variable at the top of an upgraded contract destroy its data?
Answer: The proxy's storage is matched by position. A new first variable moves every later one to a different slot, so the new code reads and writes the wrong values.
