---
title: Interview preparation
level: advanced
---

## Short questions and traps in code
Django interviews have three parts: facts, code with a hidden mistake, and situations. This lesson trains the first two. Try to answer before you read on, and say the reason, not only the word.

### What does it print?

```python
import django
from django.conf import settings
from django.db import connection, models

database = {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}
settings.configure(INSTALLED_APPS=["__main__"], DATABASES={"default": database})
django.setup()


class Recipe(models.Model):
    title = models.CharField(max_length=50)
    likes = models.IntegerField(default=0)

    def save(self, *args, **kwargs):
        self.title = self.title.strip()
        super().save(*args, **kwargs)


with connection.schema_editor() as editor:
    editor.create_model(Recipe)

recipes = Recipe.objects.filter(likes=0)
Recipe.objects.create(title=" Soup ")
Recipe.objects.bulk_create([Recipe(title=" Stew ")])
print(len(recipes), [recipe.title for recipe in recipes])
Recipe.objects.create(title="Pie")
print(len(recipes), recipes.count(), recipes.all().count())
print(recipes[0] is recipes[0], recipes.all()[0] is recipes.all()[0])
```

Output:
```text
2 ['Soup', ' Stew ']
2 2 3
True False
```

- The QuerySet was built before any row existed and still finds two, because it runs only at `len`.
- `bulk_create` does not call `save()`, so the spaces of `Stew` stay.
- After `len`, the rows are kept. The third recipe is missing in `len(recipes)`, and also in `recipes.count()`, which uses the kept rows. `recipes.all()` is a new QuerySet and asks again.
- An index on a loaded QuerySet gives the same object. Each `all()` loads new ones.

The last point explains a common bug. `recipes.all()[0].likes = 5` followed by `recipes.all()[0].save()` changes one object and saves another.

### Find the mistake

**The lost change**

```python
def like(request, pk):
    recipe = Recipe.objects.get(pk=pk)
    recipe.likes += 1
    recipe.save()
    return JsonResponse({"likes": recipe.likes})
```

Four problems: parallel likes are lost (use `F`), `save()` writes all columns and can undo a change of the title, a GET changes data, and a missing recipe gives a 500 instead of 404.

**The list that shows too much**

```python
class OrderList(ListView):
    model = Order
    template_name = "orders/list.html"
```

No login and no filter: every visitor sees all orders. Add the mixin at the front, and filter by the user in `get_queryset`.

**The query in the class body**

```python
class SearchForm(forms.Form):
    tag = forms.ChoiceField(choices=[(t.pk, t.name) for t in Tag.objects.all()])
```

This runs once, when the module is loaded. New tags never appear until a restart, and the first `migrate` on an empty database fails, because the table does not exist yet. Use `ModelChoiceField(queryset=Tag.objects.all())`, which asks for each form.

**The default that is shared**

```python
class Recipe(models.Model):
    created = models.DateTimeField(default=timezone.now())
    extra = models.JSONField(default={})
```

`timezone.now()` with brackets gives the time of the start of the server. Write `default=timezone.now`. The dict is one object for all rows, and Django's check warns about it. Write `default=dict`.

**The swallowed error**

```python
with transaction.atomic():
    try:
        Coupon.objects.create(code=code)
    except IntegrityError:
        pass
    Order.objects.create(user=user)
```

After a database error, the transaction is broken, and the next query raises `TransactionManagementError`. Give the risky line its own inner `atomic()` inside the `try`.

### Facts in one line

| Question | Answer |
|---|---|
| `null` or `blank`? | database, forms |
| `select_related` or `prefetch_related`? | JOIN for one, second query for many |
| `aggregate` or `annotate`? | one result, one per row |
| `save()` or `update()`? | object with signals, one SQL without |
| `reverse` or `reverse_lazy`? | now, or later for class attributes |
| `makemigrations` or `migrate`? | writes files, changes the database |
| `STATIC` or `MEDIA`? | files of the code, files of the users |
| abstract, multi-table, proxy? | no parent table, two tables, same table |
| `Q` or `F`? | conditions with OR and NOT, a column as a value |
| `get_or_create` safe in parallel? | only with a unique constraint |

### Deeper questions

**How does Django load settings?** `manage.py` and `wsgi.py` set the variable `DJANGO_SETTINGS_MODULE`. The object `django.conf.settings` reads this module at the first use. So never change settings at run time.

**What happens in `django.setup()`?** It loads the settings and the logging, then imports each app in `INSTALLED_APPS`, then all models, and then calls `ready()` of each app. That is why you cannot use models before it, and why signals are connected in `ready()`.

**How do migrations know what to do?** Django does not look at the database. It builds the state of the models from the migration files and compares it with the present models. The table `django_migrations` only says which files have run.

**What does `save()` do inside?** It sends `pre_save`, lets fields prepare their values, tries an UPDATE if there is a primary key, or an INSERT otherwise, and sends `post_save`. It does not call `full_clean()`.

### Exercise

A colleague asks why this runs 101 queries for 100 recipes, although `prefetch_related` is there. Repair it.

```python
for recipe in Recipe.objects.prefetch_related("reviews")[:100]:
    print(recipe.title, recipe.reviews.order_by("-created_at").first())
```

### Solution

It is even 102: one for the recipes, one for the prefetch that nobody uses, and one per recipe, because `order_by` makes a new QuerySet. Load the reviews in the right order, and take the first in Python:

```python
newest = Prefetch("reviews", queryset=Review.objects.order_by("-created_at"))
for recipe in Recipe.objects.prefetch_related(newest)[:100]:
    reviews = recipe.reviews.all()
    print(recipe.title, reviews[0] if reviews else None)
```

If recipes have thousands of reviews, load only the first with a sliced QuerySet and `to_attr`.

### Key points

- A QuerySet is a question until somebody needs the rows, and then it keeps them.
- `bulk_create` and `update` skip `save()` and its signals.
- Code in a class body runs once, when the module loads.
- For each view, ask: who may call it, which rows, how many queries, and what happens in parallel?

### Questions

Question: How does makemigrations find out what has changed?
Answer: It builds the state of all models from the existing migration files and compares it with the current model classes. It does not read the tables. Changes that somebody made by hand in the database stay unknown to it.

Question: Does save() run the validators of a model?
Answer: No. Validators run in full_clean, which model forms call. If you save objects in code, call full_clean yourself or rely on database constraints.

Question: Why is default=timezone.now correct and default=timezone.now() wrong?
Answer: The first passes the function, which Django calls for each new object. The second calls it once at import, so every row gets the start time of the server.

Question: What is the difference between a model's save and a QuerySet's update?
Answer: save writes one object, runs your save method and sends signals. update writes many rows with one SQL statement and does neither. It is quicker and safe for calculations with F, but auto_now fields and signals are skipped.

## Longer scenarios with answers
A good answer to an open question has a shape: ask for what is missing, say what you would check first, name two ways, choose one, and mention its price. Practice these aloud, two minutes for each.

### "This page takes eight seconds. Go."

"First I want to know whether it is slow for everybody and since when. Then I open it with Debug Toolbar on realistic data. I expect one of three things.

Many queries: the template touches related objects in a loop. I add `select_related` and `prefetch_related` and guard the number with a test. One slow query: I look at `explain()`. Usually an index is missing, or the filter uses a function on the column. No slow queries, but much time in Python: thousands of objects are built, or an outside service is called.

If the page is still slow because the calculation is heavy, I cache the result under a key with all it depends on, or a task calculates it in advance. I would not begin with the cache, since that hides the cause."

### "Model a shop's orders"

`Order` has a customer (`PROTECT`), a status and times. `OrderLine` has the order (`CASCADE`), the product (`PROTECT`), a quantity, and **its own copy of the price and the name** at the time of buying. Prices change, but old invoices must not. Money is a `DecimalField` with a currency next to it. The status changes only through functions that check the allowed steps. Stock is reduced with a conditional `update` in the same transaction. A constraint says that quantities are positive. The payment is a separate model, because one order can have several attempts.

The follow-up question is usually: "Two people buy the last piece?" The answer is one UPDATE with `stock__gte=quantity`, or `select_for_update`, and a check of the number of changed rows.

### "We have one database for 300 companies"

Each table that belongs to a company has a foreign key to it. The danger is a forgotten filter. So all access goes through QuerySets such as `for_company(company)`. A middleware finds the company from the domain or the login. PostgreSQL's row level security can be a second guard. Tests run every page as company A with ids of company B. One schema per company separates better, but 300 times each migration is a heavy price. I would choose it only if the contracts demand it.

### "Move the user table of a running site to a custom model"

"I would first ask whether it is needed. Extra fields can go into a profile with a `OneToOneField`. If it must be, the careful way is a custom model that uses the **same table**: a class from `AbstractUser` with `db_table = "auth_user"`, an initial migration that is marked as applied, and corrected entries for content types. I would rehearse it several times on a copy of the data, and plan a short downtime. After that, normal migrations can change the table. The lesson is to start each project with an own user model."

### "Django or FastAPI for the new service?"

If it has users, an admin, many tables and pages, take Django: these parts are ready and proven. If it is an API without pages, with many outside calls or streams, FastAPI is a good fit. If the team already runs Django with DRF, one more app in the project may be the cheapest way. A strong answer names the team and the operation, not only features.

### "Deploy broke production. What now?"

Go back to the previous image at once, if the database allows it. That is why migrations must fit the old code. Tell the people who are concerned. Then look at the error tracker and the difference between the two versions. Repair with a test that shows the problem. At the end, write down which check would have caught it: a missing `makemigrations --check`, a test on PostgreSQL instead of SQLite, a gradual release.

### Questions to expect about your own project

Interviewers go to the places where you decided something. Prepare for each project: the hardest bug, one decision you would change, how you know that it works (tests, numbers), what happens under ten times the load, and which rule is checked where. "I used a signal there and would call a function today" is a better answer than "all went well".

### Exercise

"Our nightly import of 200 000 products takes four hours and blocks the site. It loops over a CSV file and calls `Product.objects.update_or_create(...)` for each line, in one transaction." Give your answer in a few sentences.

### Solution

Each line costs a SELECT with a lock and a write, so about 400 000 round trips, and the single transaction holds locks on every changed row until the end, so visitors wait. I would read the file in batches of about 1000 and use `bulk_create` with `update_conflicts=True`, the unique field `sku`, and the list of columns to update. That is one statement per batch, and each batch is its own transaction, so locks are short. Since `bulk_create` skips `save()` and signals, I would do what they did, such as renewing the search index, in a separate step. The import must be repeatable, so that a run that stopped halfway can simply start again. I would measure the time on a copy, and expect minutes instead of hours.

### Key points

- Answer in steps: ask, check, choose, name the price.
- For slow pages: queries first, then indexes, then the cache.
- Copy prices and names into order lines, since history must not change.
- Large imports use `bulk_create` or `bulk_update` in batches with short transactions.

### Questions

Question: Why does an order line store its own price?
Answer: The product's price can change, but the order must show what the customer agreed to pay. The line is a record of the past, so it copies the values. The link to the product stays for reports.

Question: How do you import a large file without blocking the site?
Answer: In batches with bulk operations, each in its own short transaction, run by a task or command. Make it repeatable by a unique key, so that it can start again after a stop.

Question: How would you explain a decision that turned out wrong?
Answer: Say what you knew then, what happened, how you noticed it and what you changed. For example: signals sent mails during imports, so now a service function sends them. This shows judgment, which matters more than a perfect record.

Question: When is Django not a good choice?
Answer: For a tiny service without a database, for systems that mainly hold open connections or stream, or when nearly all of it would have to be replaced. Then its ORM, admin and templates are weight without use.
