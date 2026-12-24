---
title: The basics
level: basic
---

## Cells share one running kernel
A notebook is a list of cells with code, text and results. The code runs in a kernel, a separate process that keeps all variables until you restart it. Cells run in the order you choose, not from top to bottom. That is handy for trying things, and it is also the main source of mistakes. If you run a cell twice, its change happens twice. If you delete a cell, its variables stay in memory. The number in brackets beside a cell shows the order in which cells really ran. When results look strange, restart the kernel and run everything again.

```python
# Cell 1
price = 100

# Cell 2: run it twice and the price is reduced twice
price = price * 0.9

# Safer: the same result however often you run it
base_price = 100
final_price = base_price * 0.9
```

### Key points

- The kernel still holds the variable in memory.

### Questions

Question: You delete the cell that defines a variable, and the notebook still works. Why is that dangerous?
Answer: The kernel still holds the variable in memory. After a restart, or on a colleague's computer, the variable does not exist and the notebook fails.

## Notebooks that others can read
A notebook mixes code with explanation, so use that. Start with a Markdown cell that says what the question is, where the data comes from and what you found. Put imports and settings in the first code cell. Keep cells short, with one step each, and write a sentence before a chart on what it shows. Remove experiments that led nowhere. Before you share it, use "Restart Kernel and Run All Cells". This proves that the notebook works from top to bottom with no hidden state. The last expression in a cell is shown automatically, and a semicolon at the end of a plotting line hides the extra text.

```markdown
# Why did refunds rise in March?

**Data:** orders export, 1 January to 31 March 2026.

**Answer:** Most of the rise comes from one product with a wrong size chart.
```

### Key points

- It shows that the notebook works from an empty state in reading order.

### Questions

Question: What does Restart Kernel and Run All Cells prove that running single cells does not?
Answer: It shows that the notebook works from an empty state in reading order. Running single cells can depend on old variables or on an order that no reader would guess.
