---
title: Interview preparation
level: advanced
---

## Reviewing contracts and answering in interviews
An interview for this work usually has three parts: short questions about the language and the EVM, a contract in which you find the bugs, and a design question. The people who ask want to see one habit above all: you think about what the worst caller could do.

### A fixed order for a code review

When you get a contract to read, do not start at line one and hope. Say your order aloud and follow it:

1. **Purpose and money.** What is it for, which assets does it hold, and who should be able to take them out?
2. **Doors.** List every `external` and `public` function. For each: who may call it, and where is that checked?
3. **Outside calls.** Mark each one. What is not yet updated at that point? Is the result checked?
4. **Numbers.** Order of multiplication and division, rounding direction, casts, `unchecked`, decimals.
5. **Outside data.** Prices, time, balances, signatures. Who can influence each of them, and at what cost?
6. **Getting stuck.** Growing loops, receivers that reject, roles that disappear.
7. **Upgrades.** Storage order, `initialize`, and who holds the key.

For each finding, say what an attacker does, what is lost, and the fix. "There is a reentrancy" is weak. "An attacker with 1 ether can take the whole balance, and moving line 14 above line 12 stops it" is strong.

### Practice: find the problems

Read this contract first and make your own list.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract PrizePool {
    address public owner;
    address[] public players;
    mapping(address => uint256) public stakes;

    function initialize(address first) external {
        owner = first;
    }

    function join() external payable {
        players.push(msg.sender);
        stakes[msg.sender] = msg.value;
    }

    function leave() external {
        payable(msg.sender).call{value: stakes[msg.sender]}("");
        stakes[msg.sender] = 0;
    }

    function pay() external {
        require(tx.origin == owner);
        uint256 lucky = uint256(blockhash(block.number - 1)) % players.length;
        uint256 share = address(this).balance / players.length * 2;
        payable(players[lucky]).transfer(share);
    }
}
```

What a strong candidate finds:

- `initialize` has no protection. Anyone can become owner at any time.
- `join` overwrites the stake, so the money of a second payment is lost for the player. It also accepts 0 and lets one address enter many times and raise its chance.
- `leave` calls out before it sets the stake to zero, so it can be emptied by reentrancy. It ignores the result, so a failed payment deletes the stake. The player also stays in the list and can still win.
- `pay` checks `tx.origin`. The winner can be computed in advance by a contract in the same block. `transfer` fails for many contract wallets, and then nobody can be paid. With one player, `share` is twice the balance, so the call always fails. With no player, there is a division by zero.
- Nothing emits an event.

The order of your report matters as well: first what loses all the money, then what blocks it, then the rest.

### Pairs that are asked again and again

| Pair | The difference in one line |
|---|---|
| `memory` and `storage` | a copy for this call, or the data of the contract |
| `call` and `delegatecall` | the target's storage, or your storage |
| `require` and `assert` | a normal check, or a proof that the code has no bug |
| `view` and `pure` | reads state, or uses only its arguments |
| `transfer` and `call` for ether | fixed 2,300 gas and a revert, or all gas and a bool |
| event and storage | for readers outside, or for the contract itself |
| `abi.encode` and `encodePacked` | with lengths, or bytes that can collide |
| `constant` and `immutable` | known at compile time, or at deployment |

### Tricky cases

- A function that only reads costs nothing from outside, and it costs gas when a transaction uses it.
- `delete` on a struct with a mapping inside leaves the mapping untouched.
- A failed low-level call does not revert the caller. A failed call through an interface does.
- A selector has only four bytes, so two different signatures can share one. `burn(uint256)` and `collate_propagate_storage(bytes16)` both give `42966c68`. The compiler refuses two such functions in one contract, but a proxy and its logic can still meet this way. That is one reason for the transparent proxy.
- Code in a constructor runs before the contract has code at its address, so a check of `code.length == 0` does not prove that the caller is a person.

### Design questions

Start with the question whether a chain is needed at all. If one company controls all the data, a database is cheaper, faster and private. A contract is useful when parties who do not trust each other must share rules, and when it is fine that everything is public. Then talk about roles, states, the way out of each state, the invariant, events, tests, and the question of upgrades, in this order.

### Key points

- Review in a fixed order: money, doors, outside calls, numbers, outside data, getting stuck, upgrades.
- For each bug, name the attack, the loss and the fix.
- Say when a chain is the wrong tool, because good engineers do.
- Assume a caller with a contract, unlimited funds for one transaction, and full view of your state.

### Questions

Question: You have ten minutes to review an unknown contract. What do you do?
Answer: I ask what it holds and who may take it out. Then I list the external functions with their access checks, and mark every outside call and what is updated after it. Next come the arithmetic and the sources of prices, time and signatures. I report the finding that loses the most money first, with the attack and a fix.

Question: Design a contract for a club that votes on proposals. What do you decide first?
Answer: Who may vote and with which weight, fixed at a point in time before the vote starts, so nobody votes twice by moving tokens to a second account. Then the states: open, passed, rejected, done, with a deadline and a minimum number of votes. A passed proposal waits for a delay before it runs. I store one flag for each voter and proposal, emit events for the lists, and avoid loops over voters.

Question: A function works in all tests, but on the main chain it fails since last week. The code did not change. Where do you look?
Answer: At things that grow or come from outside. A loop over a list may now need more gas than a block allows, an oracle price may be too old, a role or allowance may be missing, or another contract that is called may have been upgraded or paused. I replay the failing call on a fork with full traces to see the exact revert.

Question: Users complain that a function costs too much gas. How do you proceed?
Answer: I measure with a gas report and look for storage writes first, because they dominate. I read each slot once, pack fields that are used together, move history to events and use calldata. I run all tests again and never remove a check only to save gas.

Question: Someone finds a serious bug in your live contract at night. What are your first steps?
Answer: Use the pause role if there is one, and call in the people who hold the other keys. Reproduce the attack on a fork to learn what is at risk. If funds can still be moved to safety by a legitimate role, prepare that in private, because a public transaction shows the bug to others. Then tell the users what happened and what to do, and write down the cause and the missing test.

Question: Should a hospital store patient records in a smart contract so that nobody can change them?
Answer: No. All data on a public chain can be read by anyone and never deleted, which breaks privacy rules. If proof against later changes is needed, store only a salted hash of a record or of a batch of records, and keep the data in a normal protected database.

Question: Two contracts A and B call each other, and each has a reentrancy guard. Is the system safe?
Answer: Not by that alone. A guard protects only the functions of its own contract. During a call out of A, an attacker can enter B, which may read half updated data from A. The order of checks, effects and interactions must hold across both, or both must share one lock.

Question: How do you explain the value of a timelock to a product manager who finds it slow?
Answer: It turns a silent power into a visible one. Users see a change before it is active and can leave, and a stolen key cannot do harm at once because the team has time to cancel. For real emergencies there is a separate role that can only pause.
