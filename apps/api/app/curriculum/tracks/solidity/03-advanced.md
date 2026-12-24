---
title: In depth
level: advanced
---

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

### Key points

- No.

### Questions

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

### Key points

- The proxy's storage is matched by position.

### Questions

Question: Why can adding a new variable at the top of an upgraded contract destroy its data?
Answer: The proxy's storage is matched by position. A new first variable moves every later one to a different slot, so the new code reads and writes the wrong values.
