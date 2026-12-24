---
title: In depth
level: advanced
---

## Transactions and race conditions
Two requests can read the same stock value, both subtract one and both save. One sale is then lost. `transaction.atomic()` alone does not prevent this. It only makes all changes in the block succeed or fail together. For a simple change, use an `F()` expression, so the database does the calculation on the current value. If you must read, decide and then write, lock the row with `select_for_update()` inside the transaction, so other requests wait for you.

Hold locks for a short time, and lock rows in the same order everywhere to avoid deadlocks. Do not start a background task inside the block. The worker may run before the data is committed, or the transaction may roll back. Use `transaction.on_commit`.

```python
from django.db import transaction


def reserve(product_id, user_id):
    with transaction.atomic():
        product = Product.objects.select_for_update().get(pk=product_id)
        if product.stock < 1:
            raise OutOfStock()
        product.stock -= 1
        product.save(update_fields=["stock"])
        order = Order.objects.create(product=product, user_id=user_id)
        transaction.on_commit(lambda: send_receipt.delay(order.pk))
    return order
```

### Key points

- atomic groups writes but, at the usual isolation level, does not stop two transactions from reading the same value.

### Questions

Question: The code is inside transaction.atomic, but two buyers still got the last item. Why, and what fixes it?
Answer: atomic groups writes but, at the usual isolation level, does not stop two transactions from reading the same value. Lock the row with select_for_update before checking the stock, so the second request waits and sees the new value.

## Migrations without downtime
During a deploy, old and new code run at the same time against one database. If a migration renames or drops a column, the old code fails at once. So split such a change into steps that both versions can live with. First add the new column as optional. Then write to both, copy old rows in small batches, switch the reads, and drop the old column in a later release.

Also think about locks. Creating a normal index on a large PostgreSQL table blocks writes until it is finished. `AddIndexConcurrently` avoids that, but it cannot run in a transaction, so the migration needs `atomic = False`. In data migrations, get models through `apps.get_model`, since your current model class may not match the table at that point.

```python
from django.contrib.postgres.operations import AddIndexConcurrently
from django.db import migrations, models


class Migration(migrations.Migration):
    atomic = False
    dependencies = [("shop", "0014_order_status")]

    operations = [
        AddIndexConcurrently(
            model_name="order",
            index=models.Index(fields=["status"], name="order_status_idx"),
        ),
    ]
```

### Key points

- Old and new code run at the same time for a while.

### Questions

Question: Why is renaming a column in one migration risky during a rolling deploy?
Answer: Old and new code run at the same time for a while. After the rename, the old code still asks for the old column and fails. Add a new column, copy the data, switch the code, and drop the old column later.

## Where async views help and where they do not
Django can run async views under an ASGI server. They help when a request spends its time waiting on several outside services, or keeps a connection open for a long time. One process can then hold many such requests. They do not make database queries or Python calculations faster. With the usual setup of many short queries, sync workers are simpler and often as fast.

Mixing styles has rules. A blocking call inside an async view stops every other request on that event loop. The ORM offers async methods such as `aget` and `async for`, but parts such as transactions still need sync code wrapped with `sync_to_async`. If one middleware is sync only, Django must use a thread for the request, and most of the gain is lost.

```python
import asyncio
import httpx
from django.http import JsonResponse


async def dashboard(request):
    async with httpx.AsyncClient(timeout=5) as client:
        weather, traffic = await asyncio.gather(
            client.get("https://api.example.com/weather"),
            client.get("https://api.example.com/traffic"),
        )
    return JsonResponse({"weather": weather.json(), "traffic": traffic.json()})
```

### Key points

- Usually not.

### Questions

Question: Would you make a view async if it runs five quick database queries and renders a page?
Answer: Usually not. Async helps with long waits on outside services or many open connections. Here it adds complexity, and it does not make the queries themselves faster.
