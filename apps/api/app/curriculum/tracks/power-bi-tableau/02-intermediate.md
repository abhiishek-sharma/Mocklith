---
title: Going further
level: intermediate
---

## A star schema under the report
Reports work best on a star schema. A fact table holds events with numbers and keys, such as one row per sale. Dimension tables around it describe things, such as product, customer and date. Filters flow from the dimensions to the facts. One very wide table can work for a small report, but it repeats text and makes totals from two kinds of event, such as sales and budgets, hard to combine. Never join two fact tables directly, because rows multiply and totals grow. Connect both to the same dimensions. In Power BI, use one to many relationships that filter in a single direction, and add a proper date table. In Tableau, relationships between tables keep each at its own level of detail.

```sql
CREATE TABLE fact_sales (
  date_key    DATE NOT NULL,
  product_key INT NOT NULL,
  store_key   INT NOT NULL,
  quantity    INT NOT NULL,
  amount      DECIMAL(12, 2) NOT NULL
);

CREATE TABLE dim_product (
  product_key INT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  category    VARCHAR(50) NOT NULL
);
```

### Key points

- Each budget row is repeated for every sale of that product, so it is counted many times.

### Questions

Question: You join sales with monthly budgets directly by product, and the budget total becomes far too large. Why?
Answer: Each budget row is repeated for every sale of that product, so it is counted many times. Keep them as two fact tables and connect both to shared dimensions such as product and month.

## Stored copies and live connections
You can store a copy of the data in the tool or ask the source each time. The copy is called import mode in Power BI and an extract in Tableau. It is usually fast, because the data is compressed and stored by column, but it is only as fresh as the last refresh. DirectQuery and live connections show current data, but every click sends queries to the source, so a slow database makes a slow dashboard, and many users can overload it. Choose the stored copy unless you need data that is minutes old, the data is too large to copy, or access rules must be enforced in the source. For large copies, refresh only the new part.

### Key points

- Use a stored copy that refreshes after the nightly load.

### Questions

Question: A manager wants a live connection "so the numbers are right". The data is loaded once a night. What do you advise?
Answer: Use a stored copy that refreshes after the nightly load. The source changes only once a day, so a live connection would show the same numbers but make every click slower and load the database.
