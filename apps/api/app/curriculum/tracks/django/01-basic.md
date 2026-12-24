---
title: The basics
level: basic
---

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

### Key points

- The path is then defined in one place.

### Questions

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

### Key points

- The database was not changed.

### Questions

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

### Key points

- It sends none while you add the filters.

### Questions

Question: You write three filter calls in a row. How many queries does Django send, and when?
Answer: It sends none while you add the filters. Django combines them and sends one query when the data is first needed, for example in a loop.
