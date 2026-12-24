---
title: Going further
level: intermediate
---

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

### Key points

- Loading into memory makes a copy that exists only during the call.

### Questions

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

### Key points

- A growing loop can need more gas than a block allows, and one receiver that rejects payment can block everyone.

### Questions

Question: Why is it safer to let users withdraw their own money than to pay everyone in one loop?
Answer: A growing loop can need more gas than a block allows, and one receiver that rejects payment can block everyone. With separate withdrawals the cost per call stays fixed, and one failure affects only that user.
