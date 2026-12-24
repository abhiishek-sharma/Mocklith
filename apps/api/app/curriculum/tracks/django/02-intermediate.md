---
title: Going further
level: intermediate
---

## The N+1 query problem
You load 50 books and show the author of each. Django runs one query for the books and then one more per book when you touch `book.author`. That is 51 queries, and the page gets slower as the data grows. The reason is that related objects are loaded only when you use them.

`select_related` fixes this for a foreign key by joining the tables in one query. `prefetch_related` is for many related objects: it runs one extra query and joins the results in Python. A new filter on a prefetched relation ignores the loaded data and queries again. Use the `Prefetch` object if you need a filtered set. A test with `assertNumQueries` stops the problem from coming back.

```python
books = Book.objects.select_related("author").prefetch_related("tags")

for book in books:
    show(book.title, book.author.name, [t.name for t in book.tags.all()])
```

### Key points

- select_related uses a SQL join and fits a relation to one object, such as a foreign key.

### Questions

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

### Key points

- Any field in the form can be set by the user.

### Questions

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

### Key points

- It must check that the invoice belongs to this user.

### Questions

Question: A view has login_required and loads an invoice by the id in the URL. What is still missing?
Answer: It must check that the invoice belongs to this user. Without that, any signed-in user can change the id and read other people's invoices. Filtering the query by the user solves it.
