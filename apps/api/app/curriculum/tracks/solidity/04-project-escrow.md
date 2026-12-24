---
title: Project: a milestone escrow
level: advanced
---

## Building and testing an escrow contract
A client hires a contractor who lives far away. The client does not want to pay before the work is done, and the contractor does not want to work without knowing that the money is there. An **escrow** holds the money and follows fixed rules. You will design it, write it, test it and list what is still open.

### Step 1: write the rules in words

1. The client creates a deal with one contractor and several milestones. Each has an amount and a due date. The client pays the full sum at once.
2. The contractor marks a milestone as delivered before its due date.
3. The client approves it, and the amount belongs to the contractor.
4. If the client says nothing for 7 days after delivery, the contractor may claim the amount.
5. If a milestone is not delivered by its due date, the client may take the amount back.
6. Nobody else can do anything, and there is no owner.

Rule 4 is easy to forget. Without it, a silent client locks the money forever. For every state, ask: who can move it on, and what if that person disappears?

### Step 2: states and invariants

A milestone goes from Waiting to Delivered to Paid, or from Waiting to Refunded. Paid and Refunded are final. The main invariant is: **the ether in the contract is at least the sum of all open milestones plus everything that is owed.**

### Step 3: data and creation

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract MilestoneEscrow {
    enum State { Waiting, Delivered, Paid, Refunded }

    struct Milestone {
        uint96 amount;
        uint64 dueAt;
        uint64 deliveredAt;
        State state;
    }

    struct Deal {
        address client;
        address contractor;
        Milestone[] milestones;
    }

    uint64 public constant REVIEW_TIME = 7 days;
    uint256 public constant MAX_MILESTONES = 20;

    Deal[] private deals;
    mapping(address => uint256) public owed;

    event Created(uint256 indexed id, address indexed client, address contractor);
    event Changed(uint256 indexed id, uint256 index, State state);

    error NotAllowed();
    error WrongState();
    error WrongTime();
    error BadInput();
    error PaymentFailed();

    // the functions of the next steps go here
}
```

The four fields need 29 bytes, so each milestone takes one slot. `uint96` holds far more wei than exist.

```solidity
function create(
    address contractor,
    uint96[] calldata amounts,
    uint64[] calldata dueDates
) external payable returns (uint256 id) {
    uint256 count = amounts.length;
    if (contractor == address(0) || count == 0) revert BadInput();
    if (count > MAX_MILESTONES || count != dueDates.length) revert BadInput();

    id = deals.length;
    Deal storage deal = deals.push();
    deal.client = msg.sender;
    deal.contractor = contractor;

    uint256 sum;
    for (uint256 i = 0; i < count; i++) {
        if (amounts[i] == 0 || dueDates[i] <= block.timestamp) revert BadInput();
        deal.milestones.push(
            Milestone(amounts[i], dueDates[i], 0, State.Waiting)
        );
        sum += amounts[i];
    }
    if (sum != msg.value) revert BadInput();
    emit Created(id, msg.sender, contractor);
}
```

The loop is safe because its length has a limit. `deals.push()` adds an empty deal and gives a pointer to it.

### Step 4: the moves

```solidity
function deliver(uint256 id, uint256 index) external {
    Milestone storage m = deals[id].milestones[index];
    if (msg.sender != deals[id].contractor) revert NotAllowed();
    if (m.state != State.Waiting) revert WrongState();
    if (block.timestamp > m.dueAt) revert WrongTime();
    m.state = State.Delivered;
    m.deliveredAt = uint64(block.timestamp);
    emit Changed(id, index, State.Delivered);
}

function release(uint256 id, uint256 index) external {
    Deal storage deal = deals[id];
    Milestone storage m = deal.milestones[index];
    if (m.state != State.Delivered) revert WrongState();
    if (msg.sender == deal.contractor) {
        if (block.timestamp <= m.deliveredAt + REVIEW_TIME) revert WrongTime();
    } else if (msg.sender != deal.client) {
        revert NotAllowed();
    }
    _settle(id, index, State.Paid, deal.contractor);
}

function refund(uint256 id, uint256 index) external {
    Deal storage deal = deals[id];
    Milestone storage m = deal.milestones[index];
    if (msg.sender != deal.client) revert NotAllowed();
    if (m.state != State.Waiting) revert WrongState();
    if (block.timestamp <= m.dueAt) revert WrongTime();
    _settle(id, index, State.Refunded, deal.client);
}
```

At the second `dueAt`, `deliver` still works and `refund` does not. One second later it is the other way round. Test this border.

### Step 5: paying out

```solidity
function _settle(uint256 id, uint256 index, State end, address to) private {
    Milestone storage m = deals[id].milestones[index];
    m.state = end;
    owed[to] += m.amount;
    emit Changed(id, index, end);
}

function withdraw() external {
    uint256 amount = owed[msg.sender];
    owed[msg.sender] = 0;
    (bool sent, ) = msg.sender.call{value: amount}("");
    if (!sent) revert PaymentFailed();
}
```

Only one function sends ether, it takes no address, and it sets the state first. A receiver that rejects the payment harms only itself.

### Step 6: tests

```solidity
contract MilestoneEscrowTest is Test {
    MilestoneEscrow escrow = new MilestoneEscrow();
    address client = makeAddr("client");
    address worker = makeAddr("worker");
    uint64 due;

    function setUp() public {
        due = uint64(block.timestamp + 30 days);
        uint96[] memory amounts = new uint96[](1);
        uint64[] memory dates = new uint64[](1);
        amounts[0] = 2 ether;
        dates[0] = due;
        hoax(client, 2 ether);
        escrow.create{value: 2 ether}(worker, amounts, dates);
    }

    function test_SilentClientCannotBlockPayment() public {
        vm.startPrank(worker);
        escrow.deliver(0, 0);
        vm.expectRevert(MilestoneEscrow.WrongTime.selector);
        escrow.release(0, 0);
        skip(7 days + 1);
        escrow.release(0, 0);
        escrow.withdraw();
        assertEq(worker.balance, 2 ether);
    }

    function test_NoRefundAtTheLastSecond() public {
        vm.warp(due);
        vm.prank(client);
        vm.expectRevert(MilestoneEscrow.WrongTime.selector);
        escrow.refund(0, 0);
    }
}
```

`hoax` gives an address ether and makes it the next caller, and `skip` moves the time forward. Add tests for wrong callers, wrong states and a wrong sum, and an invariant test with a handler that adds up what went in and out.

### Step 7: what is still open

What if the client thinks that the work is bad? Code cannot judge quality. The contract now favors the contractor after delivery. Name this limit in the documentation, or add a person who decides.

### Exercise

Add an arbiter, chosen at creation, who can decide about a delivered milestone when the client complains. Say which states, checks and functions you add.

### Solution

`Deal` gets `address arbiter`, checked to be neither zero nor one of the two parties. `State` gets `Disputed` as the last name, so the old numbers stay the same. `dispute(id, index)` can be called by the client while the state is Delivered and the review time has not passed. `decide(id, index, bool pay)` can be called only by the arbiter in the state Disputed, and calls `_settle` with Paid to the contractor or Refunded to the client. The new risk is a silent arbiter, so add a time after which either the amount goes back to the client or both get half. Every new state needs its own way out.

### Key points

- Write the rules, the states and the invariant before the code.
- For each state, ask who can move it on and what happens when that person disappears.
- Time borders must leave neither a gap nor an overlap.
- One small function that pays out, with the state changed first, is easy to review.

### Questions

Question: Why does the escrow let the contractor claim after seven days?
Answer: Without this, a client who loses the key or just stays silent would lock the money forever. Each state needs a way out that does not depend on one person, and a deadline gives that.

Question: Why does the contract record the amounts in owed and not send them at once?
Answer: A receiver could be a contract that rejects ether and would then block the step for the other side. With a separate withdraw function, a failed payment harms only its receiver, and there is only one place to protect from reentrancy.

Question: Which invariant would you test for this contract, and how?
Answer: The balance of the contract is at least the sum of the open milestones plus all owed amounts. An invariant test calls create, deliver, release, refund and withdraw in random order through a handler that keeps the expected sums, and compares after each call. At least and not equal, because ether can be forced in.

Question: The escrow has no owner and no upgrade. What are the advantages and the price?
Answer: Nobody can change the rules or take the money, so the two parties trust only the code, and there is no key to steal. The price is that a bug cannot be fixed for running deals. So keep it small, test and review it, and start with low limits.
