---
title: Django
group: frameworks
summary: Build data-driven web apps in Python with the ORM, migrations, forms and security built in.
aliases: Django framework, Django ORM
---

# Basic

## A request goes from URL to view to template
Django matches the path of a request against the list in `urls.py`. The first pattern that fits calls its view. A view is a function or class that takes the request and returns a response. It usually reads data through models and passes it to a template, which produces the HTML. Give each URL a name and build links with that name, so that changing a path does not break them. Templates escape values by default, which stops user text from running as code in the page.

```python
# urls.py
from django.urls import path
from . import views

urlpatterns = [
    path("books/<int:book_id>/", views.book_detail, name="book-detail"),
]

# views.py
from django.shortcuts import get_object_or_404, render
from .models import Book


def book_detail(request, book_id):
    book = get_object_or_404(Book, pk=book_id)
    return render(request, "books/detail.html", {"book": book})
```

Question: Why should you link to a URL by its name instead of writing the path in the template?
Answer: The path is then defined in one place. If you change it in urls.py, every link built from the name changes too, so no link breaks.

## Models and migrations
A model is a Python class that describes a database table. Each field becomes a column. When you change a model, the database does not change by itself. `makemigrations` compares your models with the earlier migrations and writes a file with the steps. `migrate` runs the steps that this database has not seen yet. Commit migration files with the code, so every environment gets the same changes in the same order. Do not edit a migration that others have already run. Add a new one.

```python
from django.db import models


class Author(models.Model):
    name = models.CharField(max_length=120)


class Book(models.Model):
    title = models.CharField(max_length=200)
    published = models.DateField(null=True, blank=True)
    author = models.ForeignKey(Author, on_delete=models.CASCADE, related_name="books")
```

Question: You add a field to a model and the page fails with a missing column error. What did you forget?
Answer: The database was not changed. Run makemigrations to create the migration file and migrate to apply it to this database.

## QuerySets are lazy
A QuerySet describes a database query but does not run it when you create it. You can add filters step by step, and Django builds one SQL statement. The query runs when you need the data, for example when you loop over it, turn it into a list or call `len()`. After a full loop, that QuerySet keeps its results, so looping again is free. A new filter makes a new QuerySet and a new query. Ask the database to do the counting and checking: `count()` and `exists()` are cheaper than loading all rows only to count them.

```python
books = Book.objects.filter(published__year=2025)
books = books.exclude(title__startswith="Draft")
books = books.order_by("title")

if books.exists():
    first_ten = list(books[:10])
```

Question: You write three filter calls in a row. How many queries does Django send, and when?
Answer: It sends none while you add the filters. Django combines them and sends one query when the data is first needed, for example in a loop.

# Intermediate

## The N+1 query problem
You load 50 books and show the author of each. Django runs one query for the books and then one more per book when you touch `book.author`. That is 51 queries, and the page gets slower as the data grows. The reason is that related objects are loaded only when you use them.

`select_related` fixes this for a foreign key by joining the tables in one query. `prefetch_related` is for many related objects: it runs one extra query and joins the results in Python. A new filter on a prefetched relation ignores the loaded data and queries again. Use the `Prefetch` object if you need a filtered set. A test with `assertNumQueries` stops the problem from coming back.

```python
books = Book.objects.select_related("author").prefetch_related("tags")

for book in books:
    show(book.title, book.author.name, [t.name for t in book.tags.all()])
```

Question: What is the difference between select_related and prefetch_related?
Answer: select_related uses a SQL join and fits a relation to one object, such as a foreign key. prefetch_related runs a second query and connects the rows in Python, which fits relations to many objects.

## Forms validate input
Never trust data from `request.POST`. A form checks each field, turns text into Python types and collects error messages. After `is_valid()` returns true, read from `cleaned_data`. A `ModelForm` builds its fields from a model and can save the object. List the allowed fields explicitly. With `"__all__"`, a field you add later, such as `is_admin`, can become editable by users without anyone noticing.

Django also checks a hidden CSRF token on POST requests. It stops another site from sending a form in the name of a signed-in user. After a successful POST, redirect, so that reloading the page does not send the form again.

```python
class ReviewForm(forms.ModelForm):
    class Meta:
        model = Review
        fields = ["rating", "text"]


@login_required
def add_review(request, book_id):
    book = get_object_or_404(Book, pk=book_id)
    form = ReviewForm(request.POST or None)
    if form.is_valid():
        review = form.save(commit=False)
        review.book = book
        review.user = request.user
        review.save()
        return redirect("book-detail", book_id=book.pk)
    return render(request, "books/review.html", {"form": form})
```

Question: Why should a ModelForm list its fields instead of using all of them?
Answer: Any field in the form can be set by the user. If a private field is added to the model later, it would become editable without a warning. An explicit list keeps you in control.

## Logged in is not the same as allowed
Authentication finds out who the user is. Authorization decides what that user may do. `login_required` answers only the first question. A common security hole is a view that loads a record by the id in the URL and never checks the owner. A user can then change the id and read the data of someone else.

The simplest fix is to start the query from the user, so foreign records are never found. Returning 404 also avoids telling an attacker that the record exists. For roles, use Django's groups and permissions. For your user table, set a custom user model at the start of a project, because changing it later is hard.

```python
from django.contrib.auth.decorators import login_required, permission_required


@login_required
def invoice_detail(request, invoice_id):
    invoice = get_object_or_404(Invoice, pk=invoice_id, customer=request.user)
    return render(request, "invoices/detail.html", {"invoice": invoice})


@permission_required("shop.change_invoice", raise_exception=True)
def edit_invoice(request, invoice_id): ...
```

Question: A view has login_required and loads an invoice by the id in the URL. What is still missing?
Answer: It must check that the invoice belongs to this user. Without that, any signed-in user can change the id and read other people's invoices. Filtering the query by the user solves it.

# Advanced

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

Question: Would you make a view async if it runs five quick database queries and renders a page?
Answer: Usually not. Async helps with long waits on outside services or many open connections. Here it adds complexity, and it does not make the queries themselves faster.
