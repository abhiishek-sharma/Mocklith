---
title: The ORM in depth
level: intermediate
---

## The N+1 problem and how to load relations
A page lists 50 recipes with the name of the cook. In the template you write `{{ recipe.cook.name }}`, and it works. The page needs 51 queries, and nobody sees it, until the database is on another machine and the page takes a second.

### Why it happens

Django loads related objects at the moment you touch them. One query gets the recipes, and then each recipe gets its cook with a query of its own: 1 + N. The code looks innocent, since a dot in a template does not look like a query.

```python
import django
from django.conf import settings
from django.db import connection, models
from django.test.utils import CaptureQueriesContext

database = {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}
settings.configure(INSTALLED_APPS=["__main__"], DATABASES={"default": database})
django.setup()


class Cook(models.Model):
    name = models.CharField(max_length=80)


class Recipe(models.Model):
    title = models.CharField(max_length=120)
    cook = models.ForeignKey(Cook, models.CASCADE, related_name="recipes")


with connection.schema_editor() as editor:
    editor.create_model(Cook)
    editor.create_model(Recipe)
for n in range(10):
    Cook.objects.create(name=f"Cook {n}").recipes.create(title=f"Recipe {n}")


def count(label, rows, read):
    with CaptureQueriesContext(connection) as log:
        for row in rows:
            read(row)
    print(f"{label}: {len(log)} queries")


count("plain", Recipe.objects.all(), lambda r: r.cook.name)
recipes = Recipe.objects.select_related("cook")
count("select_related", recipes, lambda r: r.cook.name)
count("reverse", Cook.objects.all(), lambda c: len(c.recipes.all()))
cooks = Cook.objects.prefetch_related("recipes")
count("prefetch_related", cooks, lambda c: len(c.recipes.all()))
```

Output:
```text
plain: 11 queries
select_related: 1 queries
reverse: 11 queries
prefetch_related: 2 queries
```

### Two tools

**select_related** makes one query with a JOIN. It works for relations to **one** object: `ForeignKey` and `OneToOneField`. You can go further with `select_related("cook__city")`.

**prefetch_related** makes a second query for all related objects, `WHERE cook_id IN (...)`, and connects them in Python. It works for relations to **many**: the reverse side of a foreign key and `ManyToManyField`.

Why not use a JOIN for lists too? A cook with 200 recipes would come back 200 times, each with all columns of the cook. Two lists at once would multiply: 200 recipes times 50 reviews make 10 000 rows.

| Question | select_related | prefetch_related |
|---|---|---|
| Relation | to one | to many, and also to one |
| Queries | none extra | one more for each relation |
| Connected by | the database | Python |

They work together, as in `Recipe.objects.select_related("cook").prefetch_related("tags", "reviews__user")`.

### The prefetch that is thrown away

```python
for cook in Cook.objects.prefetch_related("recipes"):
    easy = cook.recipes.filter(level="easy")
```

This runs one query per cook, in spite of the prefetch. The loaded list is the answer to `recipes.all()`. A `filter` or `order_by` is a new question, so Django asks again. `count()` uses the loaded list. `first()` uses it only if the model has an ordering. Otherwise it adds one, which is a new question.

Either filter in Python, or say what you want to load:

```python
from django.db.models import Prefetch

easy = Recipe.objects.filter(level="easy").select_related("photo")
cooks = Cook.objects.prefetch_related(
    Prefetch("recipes", queryset=easy, to_attr="easy_recipes")
)
```

Each cook now has a plain list `cook.easy_recipes`. For only the newest three per cook, the QuerySet in a `Prefetch` with `to_attr` may be sliced, as in `queryset=Recipe.objects.order_by("-created_at")[:3]`.

### Fetch modes

Since Django 6.1 you can change what happens when a relation was not loaded:

```python
Recipe.objects.fetch_mode(models.FETCH_PEERS)
Recipe.objects.fetch_mode(models.FETCH_RAISE)
```

With `FETCH_PEERS`, the first touch of `recipe.cook` loads the cooks of **all** recipes from the same QuerySet, so 51 queries become 2 without any other change. `FETCH_RAISE` raises an error, which is good in tests and in code that must be fast. The default, `FETCH_ONE`, is the behavior described above.

### How to find it

- **Django Debug Toolbar** shows the queries of a page, and marks similar ones.
- **A test** keeps it away for good:

```python
def test_list_needs_few_queries(self):
    make_recipes(30)
    with self.assertNumQueries(3):
        self.client.get("/recipes/")
```

- **Logging.** The logger `django.db.backends` at the level DEBUG prints every query, while `DEBUG` is on.

Look at the template, the `__str__` methods and the serializers. That is where the hidden touches are.

### Do not load what you do not need

Loading relations costs as well. A list that shows only titles needs no `select_related`. Long text columns can stay behind with `defer("text")`. And no query plan helps against a page with 5000 rows: use pages.

### Exercise

A template shows, for each of 20 recipes: the title, the cook's name, the names of all tags, and the rating and user name of each review. How many queries run without care? Write the QuerySet and say how many run then.

### Solution

```python
Recipe.objects.select_related("cook").prefetch_related(
    "tags", Prefetch("reviews", queryset=Review.objects.select_related("user"))
)
```

Three queries: recipes with cooks, tags, and reviews with users. Without care it is 1 for the list, 20 for the cooks, 20 for the tags, 20 for the reviews, and one for the user of every review. With 5 reviews each, that is 161. Writing `"reviews__user"` instead of the `Prefetch` also works and needs four.

### Key points

- Touching a related object in a loop causes one query per row.
- `select_related` joins relations to one, and `prefetch_related` loads lists with one more query.
- A new `filter` on a prefetched relation asks the database again. Use `Prefetch` with `to_attr`.
- `assertNumQueries` stops the problem from coming back.

### Questions

Question: What is the difference between select_related and prefetch_related?
Answer: select_related uses a JOIN in the same query and fits relations to one object, such as a foreign key. prefetch_related runs a second query and connects the rows in Python, which fits relations to many objects, where a JOIN would repeat rows.

Question: You added prefetch_related, but the page still runs one query per row. Why?
Answer: The code probably calls filter or order_by on the relation, which is a new query and ignores the loaded rows. Filter in Python, or load the right set with a Prefetch object and to_attr.

Question: How do you make sure that an N+1 problem does not return?
Answer: A test creates several rows and checks the page with assertNumQueries, so the number does not grow with the rows. During development, Debug Toolbar shows repeated queries.

## Aggregates, annotations and subqueries
"How many recipes has each cook?" You could load all recipes and count in Python. The database does it thousands of times faster, because the rows never leave it.

### One answer or one per row

`aggregate` gives **one** result for the whole QuerySet, as a dict. `annotate` adds a value to **each** row.

```python
import django
from django.conf import settings
from django.db import connection, models
from django.db.models import Avg, Count, OuterRef, Q, Subquery, Sum

database = {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}
settings.configure(INSTALLED_APPS=["__main__"], DATABASES={"default": database})
django.setup()


class Cook(models.Model):
    name = models.CharField(max_length=80)


class Recipe(models.Model):
    title = models.CharField(max_length=120)
    level = models.CharField(max_length=10)
    likes = models.IntegerField()
    cook = models.ForeignKey(Cook, models.CASCADE, related_name="recipes")


with connection.schema_editor() as editor:
    editor.create_model(Cook)
    editor.create_model(Recipe)
mina, omar, zoe = (Cook.objects.create(name=n) for n in ("Mina", "Omar", "Zoe"))
for title, level, likes, cook in [
    ("Pea soup", "easy", 10, mina), ("Omelet", "easy", 30, mina),
    ("Croissant", "hard", 50, mina), ("Stew", "hard", 20, omar),
]:
    cook.recipes.create(title=title, level=level, likes=likes)

print(Recipe.objects.aggregate(total=Sum("likes"), mean=Avg("likes")))
levels = Recipe.objects.values("level").annotate(n=Count("id"))
print(list(levels.order_by("level")))

easy = Count("recipes", filter=Q(recipes__level="easy"))
cooks = Cook.objects.annotate(n=Count("recipes"), easy=easy).order_by("name")
print([(cook.name, cook.n, cook.easy) for cook in cooks])

best = Recipe.objects.filter(cook=OuterRef("pk")).order_by("-likes")
tops = Cook.objects.annotate(top=Subquery(best.values("title")[:1]))
print(list(tops.order_by("name").values_list("name", "top")))
```

Output:
```text
{'total': 110, 'mean': 27.5}
[{'level': 'easy', 'n': 2}, {'level': 'hard', 'n': 2}]
[('Mina', 3, 2), ('Omar', 1, 0), ('Zoe', 0, 0)]
[('Mina', 'Croissant'), ('Omar', 'Stew'), ('Zoe', None)]
```

- `values("level").annotate(...)` groups by `level`, the `GROUP BY` of SQL.
- `Count("recipes", filter=Q(...))` counts only some of the related rows. Zoe has 0, because Django uses a join that keeps cooks without recipes.
- A calculated value can be used like a column: `cooks.filter(n__gte=2)` or `order_by("-n")`.

An `aggregate` over no rows gives `None` for a sum. Write `Sum("likes", default=0)` to get 0.

### The order matters

`filter` before `annotate` limits which rows are counted. `filter` after it filters by the finished result.

```python
Cook.objects.filter(recipes__level="easy").annotate(n=Count("recipes"))
Cook.objects.annotate(n=Count("recipes")).filter(n__gt=5)
```

The first counts only easy recipes. The second keeps cooks with more than five recipes in all.

### Two counts at once are wrong

```python
Recipe.objects.annotate(tags_n=Count("tags"), reviews_n=Count("reviews"))
```

A recipe with 3 tags and 4 reviews gives 12 for both. The two JOINs multiply each other. For counts, `Count("tags", distinct=True)` repairs it. For `Sum` and `Avg`, `distinct` gives wrong results, because equal values are then taken once. There you need a subquery. This bug passes simple tests, since with one tag and one review everything is right.

### Subqueries and Exists

`OuterRef("pk")` means "the row of the outer query". The example above finds the best recipe for each cook in that way. The slice `[:1]` is needed, because a subquery used as a value must give one row.

`Exists` asks only whether there is a match:

```python
from django.db.models import Exists

quick = Recipe.objects.filter(cook=OuterRef("pk"), minutes__lt=20)
Cook.objects.filter(Exists(quick))
Cook.objects.annotate(has_quick=Exists(quick))
```

Unlike a filter over the relation, it never repeats a cook, so you need no `distinct()`. The database can stop at the first match.

### Case and functions

`Case` is an `if` inside the query:

```python
from django.db.models import Case, Value, When

Recipe.objects.annotate(
    size=Case(
        When(minutes__lt=20, then=Value("quick")),
        When(minutes__lt=60, then=Value("normal")),
        default=Value("long"),
    )
)
```

`django.db.models.functions` has the functions of the database: `Lower`, `Coalesce` (the first value that is not NULL), `TruncMonth` for a report by month, `Concat`, `Length`.

### Window functions

A normal group turns many rows into one. A **window** keeps all rows and adds a value that looks at the others, for example the rank within a group:

```python
from django.db.models import F, Window
from django.db.models.functions import Rank

Recipe.objects.annotate(
    place=Window(Rank(), partition_by=F("cook"), order_by=F("likes").desc())
).filter(place__lte=3)
```

This gives the three most liked recipes of each cook.

### When to store the number

Counting the likes on each page view is fine for thousands of rows. For millions, keep a column `like_count` and change it with `F` together with the like, in one transaction. You pay with the risk that the number drifts away from the truth. So write a small command that recalculates it.

### Exercise

Using `Cook` and `Recipe`, write a query for the cooks whose recipes have more than 40 likes in total, with the total, highest first. What does a cook without recipes get?

### Solution

```python
Cook.objects.annotate(
    total=Sum("recipes__likes", default=0)
).filter(total__gt=40).order_by("-total")
```

With the data above, only Mina is found, with 90. Zoe's total is 0 because of `default`. Without it, her total is NULL, and she is left out as well, because a comparison with NULL is never true. The default matters when you show all cooks.

### Key points

- `aggregate` gives one dict, and `annotate` adds a value to each row.
- `values(...).annotate(...)` groups by these fields.
- Two to-many relations in one annotation multiply. Use `distinct=True` for counts and subqueries for sums.
- `Exists` answers yes or no without repeating rows.

### Questions

Question: What is the difference between aggregate and annotate?
Answer: aggregate runs at once and returns one dict for the whole QuerySet. annotate returns a QuerySet in which each object has an extra value, and which you can filter and order.

Question: A page shows 12 reviews for a recipe that has 4, and it also shows 3 tags. What happened?
Answer: Two counts over two relations in one query. The joins combine every tag with every review, so both counts are 12. Use Count with distinct=True, or a subquery for each number.

Question: What is the difference between filtering before and after annotate?
Answer: Before, the filter limits the rows that are counted, like WHERE. After, it filters by the calculated value, like HAVING.

Question: How do you get the newest review for each recipe in one query?
Answer: With a Subquery that filters reviews by OuterRef("pk"), orders by date and takes the first. If you need whole objects, use a Prefetch with a sliced QuerySet.

## Constraints, transactions and locks
A shop has one cake left. Two people press "Buy" in the same second. Django runs your view twice at the same time, in two processes. Code that is right for one visitor can be wrong for two.

### Let the database guard the rules

Checks in forms and views are friendly, but scripts, the admin and parallel requests can go past them. A **constraint** holds for everybody.

```python
import django
from django.conf import settings
from django.db import IntegrityError, connection, models, transaction
from django.db.models import Q

database = {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}
settings.configure(INSTALLED_APPS=["__main__"], DATABASES={"default": database})
django.setup()


class Review(models.Model):
    recipe_id = models.IntegerField()
    user_id = models.IntegerField()
    rating = models.IntegerField()

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["recipe_id", "user_id"], name="one_each"
            ),
            models.CheckConstraint(
                condition=Q(rating__range=(1, 5)), name="rating_1_to_5"
            ),
        ]


with connection.schema_editor() as editor:
    editor.create_model(Review)

for recipe, user, rating in [(1, 7, 5), (1, 7, 2), (1, 8, 9), (1, 9, 4)]:
    try:
        with transaction.atomic():
            Review.objects.create(recipe_id=recipe, user_id=user, rating=rating)
    except IntegrityError as error:
        print(error)
print(Review.objects.count())
```

Output:
```text
UNIQUE constraint failed: __main___review.recipe_id, __main___review.user_id
CHECK constraint failed: rating_1_to_5
2
```

A `UniqueConstraint` can have a condition, such as "only one review marked as pinned per recipe": `UniqueConstraint(fields=["recipe"], condition=Q(pinned=True), name="one_pinned")`. Model forms check constraints too and show an error at the form, as long as all fields of the constraint are in it.

Note that `Review(rating=9).save()` does not run field validators. Only `full_clean()` does, which forms call. So constraints are the real protection.

### Transactions

By default, Django saves every query at once. If your view creates an order and then crashes before the payment row, half of the work stays. `transaction.atomic()` makes a block **all or nothing**:

```python
with transaction.atomic():
    order = Order.objects.create(user=user)
    Payment.objects.create(order=order, amount=total)
```

An exception that leaves the block undoes everything in it. If you catch the exception **inside** the block, Django sees no error and commits. After a database error inside a block, further queries raise `TransactionManagementError`. So put the `try` around the block, as in the example above. Inner `atomic` blocks can be undone on their own.

With `ATOMIC_REQUESTS = True` in the database settings, each view runs in one transaction. This is simple, but it keeps transactions open longer, for example while a view waits for another service.

### atomic does not stop races

This is the point that interviews look for:

```python
with transaction.atomic():
    cake = Cake.objects.get(pk=pk)
    if cake.stock > 0:
        cake.stock -= 1
        cake.save()
```

Two requests can both read 1, both write 0, and two people have bought one cake. A transaction groups your writes. At the usual isolation level, called read committed, it does not stop others from reading the same value.

**Way one: one statement.** Let the database check and change in one step.

```python
sold = Cake.objects.filter(pk=pk, stock__gt=0).update(stock=F("stock") - 1)
if not sold:
    raise SoldOut
```

`update` returns the number of changed rows. The second request changes none.

**Way two: lock the row.** If you must read, think and then write, take the row with a lock.

```python
with transaction.atomic():
    cake = Cake.objects.select_for_update().get(pk=pk)
    if cake.stock < amount:
        raise SoldOut
    cake.stock -= amount
    cake.save(update_fields=["stock"])
```

The second request waits at `select_for_update` until the first has finished, and then it reads the new number. The lock ends with the transaction, so it needs an `atomic` block. SQLite ignores the lock. Test this with your real database.

**Way three: a version number.** Read the row with its version. Save with `filter(pk=pk, version=old).update(..., version=old + 1)`. If no row was changed, somebody was faster, and the user must look again. This is **optimistic locking**, good for forms that stay open for minutes.

### Keep locks short

While you hold a lock, others wait. Never call another service or send mail in such a block. If you lock several rows, always lock them in the same order, for example by id. Otherwise two transactions can each wait for the row of the other. This is a **deadlock**, and the database ends it by cancelling one of them. Useful options are `nowait=True` (raise an error at once) and `skip_locked=True` (leave out locked rows, good for a job table).

### After the commit

```python
with transaction.atomic():
    order = Order.objects.create(user=user)
    transaction.on_commit(lambda: send_receipt.enqueue(order.pk))
```

If you start a background job inside the block, the worker may look for the order before it is saved, or the transaction is undone and a receipt goes out for nothing. `on_commit` waits until the data is really there.

### Exercise

A coupon may be used 100 times. The view checks `coupon.used < 100`, then creates the order and does `coupon.used += 1; coupon.save()`. After a sale, `used` is 100, but there are 113 orders. Explain, and repair it.

### Solution

Parallel requests read the same number, such as 60, and all write 61, so uses are lost. The counter also runs behind the real number, so the limit comes too late. Count and check in one statement, in one transaction with the order:

```python
with transaction.atomic():
    used = Coupon.objects.filter(pk=pk, used__lt=100).update(used=F("used") + 1)
    if not used:
        raise CouponUsedUp
    Order.objects.create(user=user, coupon_id=pk)
```

If creating the order fails, the count is undone too.

### Key points

- Constraints protect data from every path, also from scripts and parallel requests.
- `atomic` makes a block all or nothing, but does not prevent two readers of one value.
- Use a conditional `update` with `F`, or `select_for_update` inside `atomic`.
- Catch database errors outside the block, and start jobs with `on_commit`.

### Questions

Question: The code is inside transaction.atomic, but two buyers still got the last item. Why?
Answer: atomic only makes the writes succeed or fail together. At the usual isolation level, both transactions can read the same stock before either writes. Lock the row with select_for_update, or change it with one conditional UPDATE.

Question: Why should a background task be started with on_commit?
Answer: The worker is another process and sees only committed data. Started inside the transaction, it may not find the row, or it works for an order that is rolled back. on_commit runs the function only after a successful commit.

Question: What is the difference between a validator and a constraint?
Answer: A validator runs in Python, in forms or full_clean, and gives a friendly message. save, update and scripts skip it. A constraint lives in the database and holds for every writer. Important rules have both.

Question: How do deadlocks happen, and how do you avoid them?
Answer: Two transactions lock the same rows in different order and wait for each other. Lock in one fixed order, for example by primary key, and keep transactions short. Be ready to repeat a transaction that the database cancelled.

## Migrations on a live system
On your laptop, a migration takes a moment. In production, the table has 20 million rows, visitors are reading it, and for some minutes the old and the new version of your code run side by side. A careless migration stops the site.

### Changing data in a migration

A schema migration changes tables. A **data migration** changes rows. Create an empty file with `python manage.py makemigrations recipes --empty -n fill_slugs` and add a function:

```python
from django.db import migrations
from django.utils.text import slugify


def fill_slugs(apps, schema_editor):
    Recipe = apps.get_model("recipes", "Recipe")
    todo = Recipe.objects.filter(slug="").only("id", "title")
    batch = []
    for recipe in todo.iterator(chunk_size=1000):
        recipe.slug = f"{slugify(recipe.title)}-{recipe.pk}"
        batch.append(recipe)
        if len(batch) == 1000:
            Recipe.objects.bulk_update(batch, ["slug"])
            batch.clear()
    Recipe.objects.bulk_update(batch, ["slug"])


class Migration(migrations.Migration):
    dependencies = [("recipes", "0007_recipe_slug")]
    operations = [migrations.RunPython(fill_slugs, migrations.RunPython.noop)]
```

Use `apps.get_model` and never import the model. The migration must work with the table as it was at this step. Next year, the class in `models.py` may have columns that do not exist yet when a new database runs this file. The historical model has the fields, but not your own methods or your own `save()`.

The second argument of `RunPython` is the way back. `noop` means that nothing has to be done. Without it, you cannot reverse the migration.

### Old and new code together

During a deployment, servers change one after the other. The database is changed once, before them. So for a while the **old code works with the new schema**.

- Adding a table or a column that may be NULL is safe.
- Removing a column is not. The old code still selects it, and every query fails.
- Renaming is removing and adding at once.
- A new column that is NOT NULL breaks inserts by the old code, which does not know it. Give it a default in the database with `db_default=`.

Therefore split such changes into steps, often called **expand and contract**. To rename `minutes` to `total_minutes`:

1. Add `total_minutes`, allowing NULL. Deploy.
2. New code writes both columns and still reads the old one. Deploy.
3. Copy the old rows in batches.
4. New code reads the new column. Deploy.
5. Stop writing the old one, and remove it in a later release.

For the last step, first delete the field from the model in a release of its own. The migration can take the field out of Django's state without touching the table, with `SeparateDatabaseAndState`. The next release drops the column.

If you only dislike the name in Python, you need none of this. Rename the field and set `db_column="minutes"`.

### Locks

On PostgreSQL, changing a table needs a short, strong lock. The change itself may be quick, but it must wait for running queries, and everybody behind it waits too. So set a limit such as `lock_timeout` for migrations. Better a migration that fails than a site that stands still.

Some operations are slow in themselves:

| Operation | Risk | Better |
|---|---|---|
| create an index | blocks writes until it is done | `AddIndexConcurrently` |
| add a check constraint | reads all rows under a lock | `AddConstraintNotValid`, then `ValidateConstraint` |
| change a column type | may rewrite the table | new column, copy, switch |
| set NOT NULL | reads all rows | check constraint first |
| `RunPython` over all rows | one long transaction | batches, or a command |

```python
from django.contrib.postgres.operations import AddIndexConcurrently


class Migration(migrations.Migration):
    atomic = False
    dependencies = [("recipes", "0011_recipe_level")]
    operations = [
        AddIndexConcurrently(
            "recipe",
            models.Index(fields=["level", "-created_at"], name="level_new"),
        ),
    ]
```

This index cannot be built inside a transaction, so `atomic = False` is needed. Put nothing else into such a file. If it fails halfway, PostgreSQL leaves an invalid index that you must drop by hand.

PostgreSQL can undo schema changes in a transaction. MySQL cannot. There, a migration that fails in the middle leaves half of its work.

### Working in a team

Two branches both create `0012_...`. After the merge, Django complains about conflicting migrations. If they do not touch the same thing, `python manage.py makemigrations --merge` writes a file that joins both. If they do, delete your own unpublished file and make it again.

In the build, run `python manage.py makemigrations --check`. It fails when somebody changed a model and forgot the migration.

After some years, a hundred files make tests slow. `squashmigrations recipes 0001 0080` combines them into one. Keep the old files until every database has them behind it.

> Before a risky migration, run it on a copy of the production data and measure the time. Have a backup that you have tested.

### Exercise

You want to add a required field `servings` to a table with 5 million rows, without downtime. Old code creates recipes during the deployment. Which steps do you take?

### Solution

Add the field with a default that the database knows: `servings = models.PositiveSmallIntegerField(default=2, db_default=2)`. On current PostgreSQL, adding a column with a constant default is quick, and rows that the old code inserts get the value 2 from the database. One migration is enough. If there is no sensible default, add it with `null=True`, deploy code that always fills it, fill the old rows in batches, and then remove `null=True`.

### Key points

- Data migrations use `apps.get_model` and work in batches.
- Old code runs against the new schema for a while, so add first and remove later.
- Index creation and constraint checks can block a large table. Use the variants for PostgreSQL.
- `makemigrations --check` in the build finds forgotten files.

### Questions

Question: Why is renaming a column in one migration risky during a rolling deployment?
Answer: After the migration, servers with the old code still ask for the old name and fail. Add a new column, write both, copy the data, switch the reads and drop the old one in a later release. Or keep the column and change only the Python name with db_column.

Question: Why do you use apps.get_model in a data migration?
Answer: It gives the model as it was at that point in the history. The present class may have fields that the table does not have yet at this step, so a direct import breaks when a new database runs all migrations.

Question: What is special about AddIndexConcurrently?
Answer: It builds the index without blocking writes. It cannot run inside a transaction, so the migration sets atomic to False and holds only this operation. If it fails, an invalid index may remain and must be dropped.

## Managers, signals and model design
After some months, the condition `published_at__isnull=False, published_at__lte=now` stands in fourteen places, and in one of them somebody forgot half of it. This lesson is about where rules should live.

### Your own QuerySet

Give conditions a name, once.

```python
import django
from django.conf import settings
from django.db import connection, models

database = {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}
settings.configure(INSTALLED_APPS=["__main__"], DATABASES={"default": database})
django.setup()


class RecipeQuerySet(models.QuerySet):
    def published(self):
        return self.filter(published=True)

    def quick(self, minutes=30):
        return self.filter(minutes__lte=minutes)


class Recipe(models.Model):
    title = models.CharField(max_length=120)
    minutes = models.IntegerField()
    published = models.BooleanField(default=False)

    objects = RecipeQuerySet.as_manager()

    def __str__(self):
        return self.title


with connection.schema_editor() as editor:
    editor.create_model(Recipe)
Recipe.objects.create(title="Omelet", minutes=10, published=True)
Recipe.objects.create(title="Toast", minutes=5)
Recipe.objects.create(title="Stew", minutes=120, published=True)

print(Recipe.objects.published().quick())
print(Recipe.objects.quick(5).count())
```

Output:
```text
<RecipeQuerySet [<Recipe: Omelet>]>
1
```

The methods can be chained in any order, and they also work on relations, as in `cook.recipes.published()`. The rule for "published" now stands in one place.

You can also write a **manager** whose `get_queryset()` already filters. Be careful if you call it `objects`. The admin and many other parts of Django use the default manager, and hidden rows then seem not to exist. Keep `objects` complete, and add a second one, such as `published = PublishedManager()`.

### Where does logic go?

| Place | For |
|---|---|
| QuerySet methods | conditions and annotations on many rows |
| Model methods and properties | facts about one object: `recipe.is_quick` |
| Functions in `services.py` | steps that touch several models: place an order |
| Forms | checking and cleaning input |
| Views | reading the request, choosing the response |

A view that fills two screens is a sign that a function wants to come out. A plain function `place_order(user, cart)` can be called from a view, an API, a command and a test.

### Signals

A **signal** calls your function when something happens, for example after each save.

```python
from django.db.models.signals import post_save
from django.dispatch import receiver


@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def create_profile(sender, instance, created, raw, **kwargs):
    if created and not raw:
        Profile.objects.create(user=instance)
```

Put this in `recipes/signals.py`, and import that file in the method `ready()` of the app's configuration in `apps.py`. If nobody imports the file, nothing happens, and there is no error.

`raw` is true while `loaddata` fills the database from a file. The usual signals are `pre_save`, `post_save`, `pre_delete`, `post_delete` and `m2m_changed`.

Use signals to react to things in **code that you do not own**, such as Django's login or a package. For your own models, a direct call is better. A reader of `place_order` sees a function call, but not a signal in another file that sends a mail. Signals run in the same process and the same transaction, so a slow one makes the request slow, and an error in it breaks the save. They are not a background queue. And `update()`, `bulk_create()` and `bulk_update()` do not send save signals at all.

### Inheritance of models

- **Abstract base class**: `class Meta: abstract = True`. The parent has no table. Its fields are copied into each child. This is the usual choice, for example a `TimeStamped` with `created_at` and `updated_at`.
- **Multi-table inheritance**: a normal model as the parent. Each child gets a table of its own with a link to the parent's row. Every read needs a JOIN. Avoid it unless you need to list all kinds together.
- **Proxy model**: `proxy = True`. The same table with other Python behavior, such as another ordering or a second entry in the admin.

Often a field `kind` with choices, or a `OneToOneField` to a table with details, is simpler than any inheritance.

### Generic relations

A comment could belong to a recipe, a cook or a photo. The `contenttypes` framework offers `GenericForeignKey`, which stores the kind of model and the id. It is flexible, but the database cannot check that the target exists, and queries across it are clumsy. If there are only two or three targets, use one foreign key for each, with a check constraint that exactly one is filled.

### Indexes

A filter on a column without an index reads the whole table. Foreign keys and unique fields have one already. Add others for what you filter and sort by:

```python
class Meta:
    indexes = [
        models.Index(fields=["cook", "-created_at"], name="cook_newest"),
        models.Index(
            fields=["created_at"], condition=Q(published=False), name="drafts"
        ),
    ]
```

The first serves "the newest recipes of this cook". The order of the fields matters: it helps queries that filter by `cook`, but not those that filter only by the date. The second is a **partial index**, small and quick, for rows that match a condition. Each index makes writing slower, so look at real queries with `explain()` before you add one.

### Exercise

Every deletion of a recipe should also remove its picture from the storage. A colleague overrides `delete()` of the model. Which cases does this miss, and what do you use?

### Solution

`Recipe.objects.filter(...).delete()` and a cascade from a deleted cook do not call the `delete()` method of each object. The `post_delete` signal is sent in both cases, so it is the right tool here, though it is your own model. In the receiver, remove the file with `transaction.on_commit(...)`. If the transaction is undone, the row still exists, and the picture must be there too.

### Key points

- Named QuerySet methods keep a condition in one place and can be chained.
- Keep `objects` complete, and use a second manager for filtered views.
- Signals fit code that you do not own. Between your own parts, call a function.
- `update`, `bulk_create` and `bulk_update` send no save signals and do not call `save()`.
- Prefer abstract base classes to multi-table inheritance.

### Questions

Question: What are the drawbacks of signals?
Answer: The effect is hidden: a reader of the code that saves does not see it. They run in the same transaction, so they can slow down or break it, and bulk operations do not send them. For your own code, an explicit function call is clearer.

Question: Where do you put business logic in a Django project?
Answer: Conditions on many rows go to QuerySet methods, facts about one object to the model, and steps over several models to service functions. Views only read the request and form the response. Then the same logic serves the site, the API, commands and tests.

Question: What is the difference between abstract and multi-table inheritance?
Answer: An abstract parent has no table, and its fields are copied to each child. In multi-table inheritance, the parent has a table, and each child has another with a link to it, so reading a child needs a JOIN.

Question: Why can a filtered default manager cause trouble?
Answer: Django uses the default manager in the admin and in other places, so hidden rows appear to be missing there. A unique value of a hidden row still blocks a new one, which confuses people. Keep the default manager complete.
