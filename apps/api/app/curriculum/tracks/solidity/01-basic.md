---
title: The basics
level: basic
---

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

### Key points

- No.

### Questions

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

### Key points

- It is the account that started the transaction, not the direct caller.

### Questions

Question: Why is tx.origin unsafe for checking that the owner is calling?
Answer: It is the account that started the transaction, not the direct caller. If the owner is tricked into calling a bad contract, that contract can call yours and tx.origin is still the owner.
