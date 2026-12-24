---
title: Data, forms and the admin
level: basic
---

## Creating and reading with QuerySets
Models describe tables. To work with the rows, you use the **manager** `objects`, which every model has, and the **QuerySets** that it gives you. A QuerySet stands for a database query. Understanding when that query runs is half of the Django ORM.

### A place to try things

`python manage.py shell` opens Python with your project, and recent versions import all your models for you. The complete examples here run in one file with a database in memory. The first lines are always the same: set up Django, define models, create their tables.

```python
import django
from django.conf import settings
from django.db import connection, models

database = {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}
settings.configure(INSTALLED_APPS=["__main__"], DATABASES={"default": database})
django.setup()


class Recipe(models.Model):
    title = models.CharField(max_length=120)
    minutes = models.IntegerField()

    def __str__(self):
        return self.title


with connection.schema_editor() as editor:
    editor.create_model(Recipe)

soup = Recipe(title="Pea soup", minutes=25)
print(soup.pk)
soup.save()
Recipe.objects.create(title="Rye bread", minutes=240)
Recipe.objects.create(title="Omelet", minutes=10)
print(soup.pk, Recipe.objects.count())
print(Recipe.objects.filter(minutes__lt=60).order_by("minutes"))
print(Recipe.objects.get(title="Omelet").minutes)
```

Output:
```text
None
1 3
<QuerySet [<Recipe: Omelet>, <Recipe: Pea soup>]>
10
```

`Recipe(...)` only makes a Python object. `save()` writes the row, and after it the object has a primary key. `create()` does both. In a project, migrations create the tables, and you never use `schema_editor` yourself.

### get, filter, exclude

- `filter(...)` gives all rows that match, as a QuerySet, even if there are none.
- `exclude(...)` gives those that do not match.
- `get(...)` gives exactly one object. It raises `Recipe.DoesNotExist` for none and `MultipleObjectsReturned` for several.
- `first()` and `last()` give one object or `None`.
- `all()` gives everything.

Use `get` when the row must exist, and `filter(...).first()` when it may be missing.

### Lookups

After the field name comes `__` and a **lookup**, the kind of comparison.

| Lookup | Meaning |
|---|---|
| `title="Omelet"` or `title__exact` | equal |
| `title__iexact` | equal, large and small letters are the same |
| `title__contains`, `title__icontains` | contains, `i` ignores case |
| `title__startswith`, `title__endswith` | begins or ends with |
| `minutes__gt`, `__gte`, `__lt`, `__lte` | greater, less, with or without equal |
| `minutes__range=(10, 30)` | between, both ends included |
| `level__in=["easy", "hard"]` | one of a list |
| `published_at__isnull=True` | is NULL |
| `published_at__year=2026`, `__date=day` | a part of a date |

Several conditions in one `filter` are joined with AND.

### Lazy

A QuerySet **does not run** when you create it. You can add conditions step by step, pass it around, and give it to a template. The query runs when somebody needs the rows.

```python
import django
from django.conf import settings
from django.db import connection, models
from django.test.utils import CaptureQueriesContext

database = {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}
settings.configure(INSTALLED_APPS=["__main__"], DATABASES={"default": database})
django.setup()


class Recipe(models.Model):
    title = models.CharField(max_length=120)


with connection.schema_editor() as editor:
    editor.create_model(Recipe)
Recipe.objects.bulk_create(Recipe(title=t) for t in ("Pea soup", "Omelet", "Stew"))

with CaptureQueriesContext(connection) as log:
    recipes = Recipe.objects.exclude(title="Stew").order_by("title")
    print("built:", len(log))
    titles = [recipe.title for recipe in recipes]
    print("first loop:", len(log))
    titles = [recipe.title for recipe in recipes]
    print("second loop:", len(log))
    recipes.filter(title="Omelet").first()
    print("new filter:", len(log))
```

Output:
```text
built: 0
first loop: 1
second loop: 1
new filter: 2
```

What makes it run: a loop, `list()`, `len()`, `bool()` as in `if recipes:`, printing it, and taking one item, as in `recipes[0]`. A slice such as `recipes[:10]` does not run it. It adds a LIMIT.

After a full loop, the QuerySet **keeps its rows**, so the second loop is free. A new `filter` makes a new QuerySet, which knows nothing of these rows and asks the database again.

### Ask for what you need

- `count()` lets the database count. `len(queryset)` loads all rows first. If you need the rows anyway, `len` is better, since it saves a second query.
- `exists()` asks whether there is at least one row.
- `values("id", "title")` gives dicts, and `values_list("title", flat=True)` a flat list. Both skip building objects.
- `only("title")` and `defer("intro")` give objects without some columns. Touching a missing one causes a query.
- `iterator()` reads a huge result in pieces and does not keep it.

### Changing and deleting

```python
recipe.minutes = 30
recipe.save(update_fields=["minutes"])

Recipe.objects.filter(level="easy").update(minutes=20)
Recipe.objects.filter(published_at__isnull=True).delete()
```

`save()` writes all columns. If another request changed the title in the meantime, you overwrite it with the old value. `update_fields` writes only what you name.

`update()` changes many rows with one statement. It does **not** call `save()` of your model and sends no signals, so fields with `auto_now` do not change either.

`get_or_create(name="soup", defaults={...})` returns a pair: the object and whether it is new. `update_or_create` is its sibling. Both are safe under parallel requests only if the fields that you search by are unique in the database.

### Exercise

You see this code. How many queries does it run, and how do you make it one?

```python
recipes = Recipe.objects.filter(level="easy")
if len(recipes) > 0:
    first = recipes[0]
    for recipe in recipes:
        print(recipe.title)
```

### Solution

One. `len(recipes)` loads all rows and keeps them, and then the index and the loop use the kept rows. If you replaced `len(recipes) > 0` with `recipes.exists()`, it would become three: `exists()` asks alone, `recipes[0]` on a QuerySet without kept rows sends a query with LIMIT 1, and the loop sends a third. `exists()` is only cheaper when you do not need the rows afterwards.

### Key points

- `filter` returns a QuerySet, and `get` returns one object or raises.
- A QuerySet runs when its rows are needed, and it keeps them after a full loop.
- `count()`, `exists()` and `values()` let the database do the work.
- `update()` is one statement, without `save()` and without signals.

### Questions

Question: You write three filter calls in a row. How many queries does Django send, and when?
Answer: None while you build the QuerySet. It sends one combined query when the rows are first needed, for example in a loop, in list() or in a template.

Question: What is the difference between get() and filter()?
Answer: filter returns a QuerySet with any number of rows. get returns exactly one object and raises DoesNotExist or MultipleObjectsReturned otherwise. Use get for a unique value.

Question: Why did auto_now not change after an update() call?
Answer: update() writes SQL directly and does not call the model's save(), where auto_now does its work. Set the field yourself in the update, or save the objects one by one.

Question: When is len(queryset) better than queryset.count()?
Answer: When you need the rows anyway. len loads and keeps them, so the following loop costs nothing. count sends a separate query, which is right when only the number matters.

## Relations, Q and F
Real questions cross tables: recipes of one cook, cooks with a quick recipe, recipes that take longer than their own planned time. Django follows relations with the same double underscore that you know from lookups.

### Following relations

```python
import django
from django.conf import settings
from django.db import connection, models
from django.db.models import F, Q

database = {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}
settings.configure(INSTALLED_APPS=["__main__"], DATABASES={"default": database})
django.setup()


class Cook(models.Model):
    name = models.CharField(max_length=80)


class Recipe(models.Model):
    title = models.CharField(max_length=120)
    planned = models.IntegerField()
    real = models.IntegerField()
    cook = models.ForeignKey(Cook, models.CASCADE, related_name="recipes")


with connection.schema_editor() as editor:
    editor.create_model(Cook)
    editor.create_model(Recipe)

mina, omar = Cook.objects.bulk_create([Cook(name="Mina"), Cook(name="Omar")])
mina.recipes.create(title="Pea soup", planned=20, real=25)
mina.recipes.create(title="Omelet", planned=10, real=8)
omar.recipes.create(title="Stew", planned=90, real=120)

show = Recipe.objects.order_by("title").values_list("title", flat=True)
print(list(show.filter(cook__name="Mina")))
print(list(show.filter(Q(planned__lt=15) | Q(cook__name="Omar"))))
print(list(show.filter(real__gt=F("planned"))))
print(Cook.objects.filter(recipes__planned__lt=30).count())
print(Cook.objects.filter(recipes__planned__lt=30).distinct().count())
```

Output:
```text
['Omelet', 'Pea soup']
['Omelet', 'Stew']
['Pea soup', 'Stew']
2
1
```

- `cook__name` goes from the recipe to its cook. Django writes a JOIN.
- `recipes__planned__lt` goes the other way, from a cook to the recipes. It uses the `related_name`.
- `mina.recipes` is a manager for the recipes of one cook. It has `all`, `filter`, `create` and so on.

Look at the last two lines. Only one cook has quick recipes, but the count is 2. A JOIN gives one row for each match, and Mina has two quick recipes. `distinct()` removes repeated rows. This surprises everybody once.

### Two conditions on a many relation

These two are not the same:

```python
Cook.objects.filter(recipes__planned__lt=30, recipes__level="hard")
Cook.objects.filter(recipes__planned__lt=30).filter(recipes__level="hard")
```

The first asks for a cook with **one recipe** that is both quick and hard. The second asks for a cook with a quick recipe **and** a hard recipe, which may be two different ones. For relations to many, conditions inside one `filter` concern the same row.

### Q for OR and NOT

Arguments of `filter` are joined with AND. For anything else, use `Q` objects with `|` (or), `&` (and) and `~` (not). Put brackets around the parts. `Q` arguments must stand before normal ones: `filter(Q(a=1) | Q(b=2), level="easy")`.

You can build them step by step, which is handy for a search form:

```python
condition = Q()
for word in request.GET.get("q", "").split():
    condition &= Q(title__icontains=word) | Q(intro__icontains=word)
recipes = Recipe.objects.filter(condition)
```

An empty `Q()` matches everything. Each word must appear in the title or in the intro.

### F for columns

`F("planned")` means the value of a column in the database. It has two uses. In a filter, it compares two columns of a row. In an update, it lets the database calculate:

```python
Recipe.objects.filter(pk=pk).update(views=F("views") + 1)
```

This is not just short. The version `recipe.views += 1; recipe.save()` reads the number, adds in Python, and writes. When two requests do that at the same moment, both read 5 and both write 6, and one view is lost. With `F` the database adds, one after the other.

### Many to many

```python
class Tag(models.Model):
    name = models.CharField(max_length=40, unique=True)


class Recipe(models.Model):
    title = models.CharField(max_length=120)
    tags = models.ManyToManyField(Tag, related_name="recipes", blank=True)
```

Use `recipe.tags.add(tag)`, `remove`, `set([...])` and `clear`. They write to the table in between at once, without `save()`. The recipe must be saved before, because the row in between needs its id.

If the relation has data of its own, write the table in between yourself. A recipe needs 200 grams of flour, and the amount belongs to neither the recipe nor the flour:

```python
class Ingredient(models.Model):
    recipe = models.ForeignKey(Recipe, on_delete=models.CASCADE)
    food = models.ForeignKey(Food, on_delete=models.PROTECT)
    grams = models.PositiveIntegerField()
```

You can name it as `through="Ingredient"` in the `ManyToManyField`, so that both ways of access work.

### Looking at the SQL

`print(queryset.query)` shows the SQL, roughly as it will be sent. `queryset.explain()` shows how the database will run it. In the browser, the package Django Debug Toolbar lists all queries of a page with their times. Install it on the first day. It teaches you more about the ORM than any text.

### Raw SQL

When the ORM is not enough, use `Recipe.objects.raw("SELECT ... WHERE minutes < %s", [30])` or a cursor from `connection.cursor()`. Always give values as parameters in the list. If you put them into the text with an f-string, you open the door to **SQL injection**, where a visitor's input becomes part of the command.

### Exercise

Using `Cook` and `Recipe` from the first example, write a query for all cooks who have **no** recipe that takes more than 60 minutes in reality. A cook without recipes counts too.

### Solution

```python
Cook.objects.exclude(recipes__real__gt=60)
```

`exclude` over a many relation asks: leave out every cook for whom such a recipe exists. Mina stays, and Omar goes because of the stew. The version `Cook.objects.filter(recipes__real__lte=60)` is wrong. It finds cooks with at least one short recipe, even if they have long ones, and it misses cooks without recipes.

### Key points

- `a__b` follows a relation, in both directions, and becomes a JOIN.
- Filters over many relations can repeat rows. Use `distinct()`.
- `Q` gives OR and NOT, and `F` uses a column inside the database.
- Counters are changed with `F`, so that parallel requests lose nothing.

### Questions

Question: A list shows the same cook three times. Why?
Answer: The query filters over a relation to many, such as recipes. The JOIN gives one row per matching recipe. Add distinct(), or use a condition with Exists, which does not multiply rows.

Question: Why is F("stock") - 1 safer than product.stock -= 1?
Answer: The second reads the value, subtracts in Python and writes it back. A parallel request can do the same with the same old value, and one change is lost. With F the database calculates with its current value in one statement.

Question: What is the difference between one filter with two conditions and two chained filters over a relation to many?
Answer: In one filter, both conditions must hold for the same related row. In chained filters, each condition may be met by a different related row. For normal columns there is no difference.

Question: When do you write your own table for a many to many relation?
Answer: When the link itself has data, such as an amount, a role or a date. A plain ManyToManyField stores only the two ids.

## Forms and ModelForms
Everything in `request.POST` is text from a stranger. You must check it, convert it, show errors next to the fields, and keep what the user typed. A **form** does all four.

### A form checks data

```python
import django
from django import forms
from django.conf import settings

settings.configure(USE_I18N=False)
django.setup()


class OrderForm(forms.Form):
    guests = forms.IntegerField(min_value=1, max_value=12)
    day = forms.DateField()
    email = forms.EmailField()
    note = forms.CharField(required=False, max_length=200)

    def clean_email(self):
        return self.cleaned_data["email"].lower()

    def clean(self):
        data = super().clean()
        if data.get("guests", 0) > 8 and not data.get("note"):
            self.add_error("note", "Large groups: tell us the occasion")
        return data


good = OrderForm({"guests": "4", "day": "2026-05-04", "email": "Mina@Example.com"})
print(good.is_valid())
print(repr(good.cleaned_data["day"]), good.cleaned_data["email"])

bad = OrderForm({"guests": "10", "day": "soon", "email": "x@example.com"})
print(bad.is_valid())
for field, messages in bad.errors.items():
    print(field, list(messages))
```

Output:
```text
True
datetime.date(2026, 5, 4) mina@example.com
False
day ['Enter a valid date.']
note ['Large groups: tell us the occasion']
```

A form with data is **bound**. `is_valid()` runs the checks in this order: each field converts and checks its own value, then `clean_<field>()` runs, and at the end `clean()`, which can compare fields. The results are in `cleaned_data`, as real Python values. Read only from there, never from `request.POST`.

In `clean()`, use `data.get(...)`. A field that failed is not in `cleaned_data`, and square brackets would crash.

### ModelForm

Most forms write a model. A `ModelForm` builds the fields from it and can save.

```python
class RecipeForm(forms.ModelForm):
    class Meta:
        model = Recipe
        fields = ["title", "intro", "minutes", "level"]
        widgets = {"intro": forms.Textarea(attrs={"rows": 4})}

    def clean_title(self):
        title = self.cleaned_data["title"].strip()
        if title.isupper():
            raise forms.ValidationError("Please do not write in capitals")
        return title
```

**List the fields by name.** `fields = "__all__"` looks handy. But when somebody adds `is_featured` to the model next year, every visitor can set it without anyone noticing.

### The view

```python
@login_required
def recipe_edit(request, pk):
    recipe = get_object_or_404(Recipe, pk=pk, cook=request.user)
    form = RecipeForm(request.POST or None, request.FILES or None, instance=recipe)
    if form.is_valid():
        form.save()
        messages.success(request, "Recipe saved")
        return redirect(recipe)
    return render(request, "recipes/form.html", {"form": form})
```

`instance` is the object to change. Without it, `save()` creates a new one. `request.POST or None` makes an unbound form for GET, since `POST` is then empty. With errors, the same page appears again with the messages and the typed values. `redirect(recipe)` uses `get_absolute_url`.

A new recipe needs a cook, which the form must not ask for:

```python
recipe = form.save(commit=False)
recipe.cook = request.user
recipe.save()
form.save_m2m()
```

`commit=False` gives the object without saving it. Afterwards `save_m2m()` stores many to many fields such as tags, which could not be stored before the recipe had an id. It is easy to forget, and then the tags are lost without an error.

### The template

```html
<form method="post" enctype="multipart/form-data">
  {% csrf_token %}
  {{ form.non_field_errors }}
  {{ form.as_div }}
  <button>Save</button>
</form>
```

`as_div` prints all fields with labels, help texts and errors. For full control, write each field: `{{ form.title.label_tag }} {{ form.title }} {{ form.title.errors }}`. `enctype` is needed for file uploads. Without it `request.FILES` stays empty.

### The CSRF token

You are signed in, and your browser sends the session cookie with each request to the site. Another page could contain a hidden form that sends a POST to your site in your name. This is **cross-site request forgery**. Django demands a secret token in each POST, which the foreign page cannot know. If it is missing, the answer is 403 "CSRF verification failed".

Put `{% csrf_token %}` into every POST form. JavaScript sends it in the header `X-CSRFToken`. Do not switch the protection off with `csrf_exempt` just because of an error. Do not put the token into a form that sends to another site, or you give it away.

### Several rows at once

A **formset** handles many equal forms on one page, for example ten ingredients. `inlineformset_factory(Recipe, Ingredient, fields=["food", "grams"], extra=2)` makes one for the rows that belong to a recipe. The template must print `{{ formset.management_form }}`, which holds the number of forms.

### Uploads

A `FileField` in the model stores the file under `MEDIA_ROOT` and its path in the database. Check the size and the kind in `clean_<field>()`, and do not trust the name or the content type that the browser reports. `ImageField` needs the package Pillow and opens the picture to check it.

### Exercise

Write a form with `start` and `end`, both dates. `end` must not be before `start`. The error should appear at the field `end`. What happens in your code if `start` is missing?

### Solution

```python
import django
from django import forms
from django.conf import settings

settings.configure(USE_I18N=False)
django.setup()


class StayForm(forms.Form):
    start = forms.DateField()
    end = forms.DateField()

    def clean(self):
        data = super().clean()
        start, end = data.get("start"), data.get("end")
        if start and end and end < start:
            self.add_error("end", "The end is before the start")
        return data


print(StayForm({"start": "2026-05-04", "end": "2026-05-01"}).errors.as_json())
print(list(StayForm({"end": "2026-05-01"}).errors))
```

Output:
```text
{"end": [{"message": "The end is before the start", "code": ""}]}
['start']
```

If `start` is missing, `data.get` gives `None` and the comparison is skipped. The user sees only the message that `start` is required.

### Key points

- `is_valid()` fills `cleaned_data` with checked Python values. Use nothing else.
- `clean_<field>` checks one field, and `clean` compares several.
- A ModelForm lists its fields by name, and never uses `"__all__"` for visitors.
- After `save(commit=False)`, set the missing values, save, and call `save_m2m()`.
- Every POST form needs the CSRF token.

### Questions

Question: Why should a ModelForm list its fields?
Answer: Every field in the form can be set by the user. With "__all__", a field that is added to the model later, such as is_staff or price, becomes editable without a warning. A list keeps the decision in your hands.

Question: What does commit=False do, and what do you have to remember?
Answer: save(commit=False) returns the object without writing it, so you can set values such as the owner. Then call save() on the object, and save_m2m() on the form if it has many to many fields.

Question: What is CSRF, and how does Django prevent it?
Answer: A foreign page makes the browser of a signed-in user send a request to your site, with the user's cookies. Django requires a secret token in each POST that the foreign page cannot read. The template tag csrf_token adds it.

Question: Where do you check a rule that concerns two fields?
Answer: In the clean() method of the form. It runs after all single fields. Read values with get, because a field that failed is missing, and attach the message with add_error.

## The admin
Somebody must be able to correct a title or remove a bad comment. Django gives you a complete staff area for that. It reads your models and builds lists, search and forms. A few lines are enough.

### Register a model

First make a user with `python manage.py createsuperuser`. Then write in `recipes/admin.py`:

```python
from django.contrib import admin

from .models import Ingredient, Recipe


class IngredientInline(admin.TabularInline):
    model = Ingredient
    extra = 1
    autocomplete_fields = ["food"]


@admin.register(Recipe)
class RecipeAdmin(admin.ModelAdmin):
    list_display = ["title", "cook", "level", "minutes", "is_published"]
    list_filter = ["level", "published_at"]
    list_select_related = ["cook"]
    search_fields = ["title", "cook__username"]
    date_hierarchy = "created_at"
    readonly_fields = ["created_at"]
    prepopulated_fields = {"slug": ["title"]}
    inlines = [IngredientInline]

    @admin.display(boolean=True, ordering="published_at")
    def is_published(self, recipe):
        return recipe.published_at is not None
```

Open `/admin/`. You get a list with these columns, a filter at the side and a search field. The form for one recipe shows its ingredients below, because of the **inline**.

| Option | Effect |
|---|---|
| `list_display` | columns: fields, methods of the model or of this class |
| `list_filter` | filters at the side |
| `search_fields` | where the search looks, `=name` means exact |
| `readonly_fields` | shown, but not editable |
| `fieldsets` | group the fields of the form under headings |
| `autocomplete_fields` | a search box instead of a list with 10 000 entries |
| `raw_id_fields` | only the id with a search button |
| `list_editable` | edit directly in the list |

For `autocomplete_fields = ["food"]`, the admin of `Food` must have `search_fields`.

### Actions

An **action** works on the rows that you tick in the list.

```python
@admin.action(description="Publish the selected recipes")
def publish(modeladmin, request, queryset):
    count = queryset.filter(published_at=None).update(published_at=timezone.now())
    modeladmin.message_user(request, f"{count} recipes published")
```

Add `actions = [publish]` to the class. Note that `update()` skips the `save()` of your model. If important things happen there, loop over the rows.

### Rights

- `is_staff` lets a user into the admin at all.
- `is_superuser` allows everything.
- For others, each model has four permissions: add, change, delete and view. Give them to a group such as "Editors", and put users into it.

To limit what a person sees, change the QuerySet, and to fill in values, override `save_model`:

```python
class RecipeAdmin(admin.ModelAdmin):
    def get_queryset(self, request):
        rows = super().get_queryset(request)
        return rows if request.user.is_superuser else rows.filter(cook=request.user)

    def save_model(self, request, obj, form, change):
        if not change:
            obj.cook = request.user
        super().save_model(request, obj, form, change)
```

The admin writes a history of who changed what, which you see behind the button "History".

### Slow lists

A list with 100 rows and the cook in each may need 101 queries. `list_select_related = ["cook"]` joins them. Your own column methods, such as "number of reviews", cause one query per row as well. Add the number in `get_queryset` with `annotate`, which a later lesson explains. For tables with millions of rows, counting all of them for the page numbers is slow. Setting `show_full_result_count = False` saves one of the counts.

### Is the admin your back office?

The admin is for **trusted staff** who think in tables. It is excellent for that, and it saves weeks at the start of a project. It is not meant for customers. When you need a process with several steps, or a page that a person without knowledge of the data can use, write normal views. Bending the admin with large overrides costs more than a page of your own.

### Protect it

- Use strong passwords and, if you can, a second factor through a package.
- Give people only the permissions that they need. Few should be superusers.
- Move it from `/admin/` to another path. This stops simple robots, not a serious attacker.
- Allow it only from the company network, if possible.

### Commands of your own

For work that nobody should click, write a **management command**. It has the whole project at hand and can run from a schedule.

```python
# recipes/management/commands/remove_drafts.py
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from recipes.models import Recipe


class Command(BaseCommand):
    help = "Delete drafts that are older than some days"

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=90)

    def handle(self, *args, **options):
        limit = timezone.now() - timedelta(days=options["days"])
        old = Recipe.objects.filter(published_at=None, created_at__lt=limit)
        self.stdout.write(f"{old.count()} drafts deleted")
        old.delete()
```

`python manage.py remove_drafts --days 30` runs it. The folders `management` and `commands` each need an `__init__.py` in some setups, and it does no harm to add it.

### Exercise

Staff complain that the list of reviews in the admin needs eight seconds. It shows the recipe title, the user name and the rating of 100 reviews. The form of a single review is also slow, because it loads all 40 000 recipes for a drop-down list. Which two options help?

### Solution

```python
@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ["recipe", "user", "rating"]
    list_select_related = ["recipe", "user"]
    autocomplete_fields = ["recipe", "user"]
```

`list_select_related` turns about 200 extra queries into a JOIN. `autocomplete_fields` replaces the large list with a search that loads a few matches. The admin classes for `Recipe` and for the user must define `search_fields`.

### Key points

- Registering a model gives a list, search, filters and forms for staff.
- Inlines edit related rows on the same page, and actions change many rows.
- Use `list_select_related` and `autocomplete_fields` for large tables.
- The admin is for trusted staff, not for customers.
- Management commands do scheduled and repeated work.

### Questions

Question: When would you not use the Django admin?
Answer: For customers, for processes with several steps and for pages that need special design or rules. The admin shows tables to trusted staff. Large overrides are harder to maintain than normal views.

Question: An admin list is slow. What do you look at?
Answer: The number of queries. Columns with related objects need list_select_related, and calculated columns need an annotation in get_queryset. Large drop-down lists in the form are replaced with autocomplete_fields.

Question: What is the difference between is_staff and is_superuser?
Answer: is_staff only lets the user sign in to the admin, where the permissions decide what is visible. is_superuser has every permission without them being listed.
