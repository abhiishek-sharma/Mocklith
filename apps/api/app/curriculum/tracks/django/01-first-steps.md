---
title: First steps
level: basic
---

## Your first project and page
Nearly every website with data needs the same parts: addresses, pages, a database, forms, users, an area for staff. You could collect a library for each and connect them yourself. **Django** brings them all, made to fit together. That is what people mean by "batteries included". This course builds a recipe site step by step.

### Setup

```bash
mkdir kitchen && cd kitchen
python -m venv .venv
source .venv/bin/activate
pip install django
django-admin startproject config .
python manage.py startapp recipes
python manage.py migrate
python manage.py runserver
```

On Windows, the third line is `.venv\Scripts\activate`. The dot after `config` puts the project into the present folder. `migrate` creates the first tables, for users and sessions. `runserver` starts a small server for development at `http://127.0.0.1:8000/` and restarts when you change the code. It is not made for real visitors.

### Project and app

```text
kitchen/
  manage.py            runs commands for this project
  config/
    settings.py        all settings
    urls.py            the first list of addresses
    wsgi.py, asgi.py   entry points for a real server
  recipes/
    models.py          tables as Python classes
    views.py           functions that answer requests
    admin.py           the staff area
    apps.py            the name and setup of the app
    tests.py           tests
    migrations/        steps that change the database
```

A **project** is the whole site with its settings. An **app** is a part with one subject, such as recipes or accounts. A small site needs only a few apps. Do not make one for each table.

Django does not know the new app yet. Add it to `INSTALLED_APPS` in `settings.py`:

```python
INSTALLED_APPS = [
    "recipes",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]
```

If you forget this, Django finds neither its models nor its templates. It is the most common mistake of the first day.

### The first page

A **view** is a function that gets a request and returns a response. Write in `recipes/views.py`:

```python
from django.http import HttpResponse


def home(request):
    return HttpResponse("Welcome to the kitchen")
```

And connect it to an address in `config/urls.py`:

```python
from django.contrib import admin
from django.urls import path

from recipes import views

urlpatterns = [
    path("admin/", admin.site.urls),
    path("", views.home, name="home"),
]
```

Open the browser at the address of the server, and you see the text.

### What happens to a request

1. The server gives the request to Django, which builds a `request` object.
2. Layers called **middleware** look at it: security, session, user.
3. Django compares the path with `urlpatterns` and takes the first match.
4. The view runs. It often asks **models** for data and fills a **template**, which makes the HTML.
5. The response goes back through the middleware to the browser.

Models, templates and views are the three main parts, so people speak of **MTV**. It is close to the well-known MVC pattern. The names differ: what others call the controller is the view in Django, and their view is the template.

### Django in one file

Projects have many files, which is right for real work but long for a book. Django can also run in a single file, if you give it the settings in code. The complete examples in this course do so, and you can copy and start them.

```python
import django
from django.conf import settings
from django.http import HttpResponse
from django.test import Client
from django.urls import path

settings.configure(ROOT_URLCONF="__main__", ALLOWED_HOSTS=["testserver"])
django.setup()


def home(request):
    return HttpResponse("Welcome to the kitchen")


urlpatterns = [path("", home)]

response = Client().get("/")
print(response.status_code, response.text)
```

Output:
```text
200 Welcome to the kitchen
```

`settings.configure` takes the place of `settings.py`. `__main__` is Python's name for the file that you started, so Django looks for `urlpatterns` right here. `Client` is Django's test client, which calls the site without a server.

### Commands you will use daily

| Command | What it does |
|---|---|
| `python manage.py runserver` | start the development server |
| `python manage.py makemigrations` | write a file with the changes of your models |
| `python manage.py migrate` | apply such files to the database |
| `python manage.py createsuperuser` | make a user for the staff area |
| `python manage.py shell` | Python with your project loaded |
| `python manage.py test` | run the tests |
| `python manage.py check` | look for mistakes in the setup |

### Exercise

Add a page at `/about/` that shows the text "Recipes from our family" and test it in one file as above. What does `/about` without the slash answer?

### Solution

```python
import django
from django.conf import settings
from django.http import HttpResponse
from django.test import Client
from django.urls import path

settings.configure(
    ROOT_URLCONF="__main__",
    ALLOWED_HOSTS=["testserver"],
    MIDDLEWARE=["django.middleware.common.CommonMiddleware"],
)
django.setup()
about = HttpResponse("Recipes from our family")
urlpatterns = [path("about/", lambda request: about)]

client = Client()
print(client.get("/about/").text)
print(client.get("/about").status_code, client.get("/about")["Location"])
```

Output:
```text
Recipes from our family
301 /about/
```

The common middleware, which every new project has, sees that the address with a slash exists and redirects to it. This is the setting `APPEND_SLASH`. Without the middleware, the answer is 404.

### Key points

- A project is the site, and an app is a part of it with one subject. Add each app to `INSTALLED_APPS`.
- A request goes through middleware, the URL list and a view, and back.
- Models hold data, templates make HTML, and views connect them.
- `runserver` is only for development.

### Questions

Question: What is the difference between a project and an app in Django?
Answer: The project is the whole site: settings, the main URL list and the entry points for the server. An app is a package for one subject with its own models, views and migrations. A project has several apps, and an app can be used in several projects.

Question: Describe the way of a request through Django.
Answer: The server calls Django through WSGI or ASGI. The middleware handles the request from the outside in, then the URL list picks a view. The view reads data through models and returns a response, often made from a template. The response passes the middleware in the opposite order.

Question: You wrote a model in a new app, but makemigrations says "No changes detected". Why?
Answer: The app is probably missing in INSTALLED_APPS, so Django does not see its models. Another reason is a missing migrations package in the app folder. Naming the app in the command, as in `makemigrations recipes`, shows the problem at once.

## URLs, views and responses
A view is an ordinary Python function with one rule: it gets a request and returns a response. This lesson shows how an address finds its view, what the request holds, and which responses you can give.

### Patterns with values

```python
from django.urls import path

from . import views

app_name = "recipes"
urlpatterns = [
    path("", views.recipe_list, name="list"),
    path("new/", views.recipe_create, name="create"),
    path("<int:pk>/", views.recipe_detail, name="detail"),
    path("tag/<slug:tag>/", views.recipe_list, name="by-tag"),
]
```

`<int:pk>` accepts digits and passes them to the view as the argument `pk`, already as a number. The other converters are `str` (anything without a slash, the default), `slug` (letters, digits, hyphens and underscores), `uuid` and `path` (with slashes). For anything unusual there is `re_path` with a regular expression.

This list belongs into `recipes/urls.py`. The main list includes it under a prefix:

```python
from django.urls import include, path

urlpatterns = [path("recipes/", include("recipes.urls"))]
```

Django tries the patterns from top to bottom, and the first that fits wins. The query string, everything after `?`, plays no part here.

### Names instead of addresses

Never write `/recipes/5/` in your code. Ask for the address by its name. If the path changes later, all links follow. `app_name` gives a **namespace**, so `recipes:detail` cannot clash with `blog:detail`.

```python
import django
from django.conf import settings
from django.http import HttpResponse, JsonResponse
from django.test import Client
from django.urls import path, reverse

settings.configure(ROOT_URLCONF="__main__", ALLOWED_HOSTS=["testserver"])
django.setup()


def detail(request, pk):
    if request.GET.get("format") == "json":
        return JsonResponse({"id": pk})
    return HttpResponse(f"Recipe {pk}, method {request.method}")


urlpatterns = [path("recipes/<int:pk>/", detail, name="detail")]

client = Client()
address = reverse("detail", args=[5])
print(address)
print(client.get(address).text)
print(client.get(address, {"format": "json"}).json())
print(client.get("/recipes/soup/").status_code)
```

Output:
```text
/recipes/5/
Recipe 5, method GET
{'id': 5}
404
```

In a template the same is `{% url "recipes:detail" recipe.pk %}`. If a name or an argument is wrong, you get `NoReverseMatch`, whose message lists what was tried.

### What the request holds

| Attribute | Content |
|---|---|
| `request.method` | `"GET"`, `"POST"` and so on, in capital letters |
| `request.GET` | the query string, for every method |
| `request.POST` | the fields of a form that was sent |
| `request.FILES` | uploaded files |
| `request.body` | the raw bytes, for example JSON |
| `request.headers` | the headers, in any case |
| `request.user` | the signed-in user, or an `AnonymousUser` |
| `request.session` | data that you keep for this visitor |

`request.GET` and `request.POST` are like dicts, but one name can have several values. `request.GET["tag"]` gives the last value, and `request.GET.getlist("tag")` gives all. Use `.get("page", "1")`, because a missing key raises an error. All values are text and come from outside, so check them before use.

### Responses

- `render(request, "recipes/detail.html", {"recipe": recipe})` fills a template. This is the most common one.
- `redirect("recipes:detail", pk=5)` sends the browser to another address.
- `JsonResponse(data)` sends JSON. A list at the top needs `safe=False`.
- `FileResponse(open(path, "rb"))` sends a file in pieces.
- `HttpResponse(text, status=403)` gives you full control.

`get_object_or_404(Recipe, pk=pk)` loads one object or ends the view with a 404. You can also `raise Http404("No such recipe")` or `raise PermissionDenied`, which becomes a 403.

### One address, two methods

A page with a form uses GET to show it and POST to receive it. The usual shape is:

```python
def recipe_create(request):
    if request.method == "POST":
        form = RecipeForm(request.POST)
        if form.is_valid():
            recipe = form.save()
            return redirect("recipes:detail", pk=recipe.pk)
    else:
        form = RecipeForm()
    return render(request, "recipes/form.html", {"form": form})
```

Forms get their own lesson. Look at the redirect: after a successful POST, always redirect. If you render a page directly, a reload of the browser sends the form again and creates a second recipe.

Limit the methods with a decorator, and others get a 405:

```python
from django.views.decorators.http import require_POST


@require_POST
def recipe_delete(request, pk):
    get_object_or_404(Recipe, pk=pk).delete()
    return redirect("recipes:list")
```

A GET must never change data. Search engines and browsers call links on their own, and one of them would delete your recipes.

### Error pages

With `DEBUG = True`, Django shows a detailed page with the code and all variables. In production, with `DEBUG = False`, visitors see simple pages. Put your own `404.html` and `500.html` into the main template folder. The 500 page should not use the database, because that may be the thing that failed.

> With `DEBUG = False` you must fill `ALLOWED_HOSTS` with your host names. Otherwise every request gets a 400.

### Exercise

Write a view for `/convert/<int:grams>/` that answers JSON such as `{"grams": 500, "ounces": 17.6}` (one ounce is 28.35 grams). With `?digits=0` it rounds to whole ounces. A value for `digits` that is not a number gives 400.

### Solution

```python
import django
from django.conf import settings
from django.http import HttpResponseBadRequest, JsonResponse
from django.test import Client
from django.urls import path

settings.configure(ROOT_URLCONF="__main__", ALLOWED_HOSTS=["testserver"])
django.setup()


def convert(request, grams):
    try:
        digits = int(request.GET.get("digits", "1"))
    except ValueError:
        return HttpResponseBadRequest("digits must be a number")
    return JsonResponse({"grams": grams, "ounces": round(grams / 28.35, digits)})


urlpatterns = [path("convert/<int:grams>/", convert)]
client = Client()
print(client.get("/convert/500/").json())
print(client.get("/convert/500/?digits=0").json())
print(client.get("/convert/500/?digits=few").status_code)
```

Output:
```text
{'grams': 500, 'ounces': 17.6}
{'grams': 500, 'ounces': 18.0}
400
```

The converter takes care of `grams`, but nobody checks the query string for you. For more than one such value, use a form also for GET data.

### Key points

- `path("<int:pk>/", view, name="detail")` converts the value and gives the address a name.
- Build links with `reverse` or `{% url %}`, never by hand.
- `request.GET` and `request.POST` hold text from outside. Check it.
- Redirect after a successful POST, and never change data in a GET.

### Questions

Question: Why should you link to a URL by its name?
Answer: The path then stands in one place. If you change it in urls.py, every link that is built from the name follows. With paths written into templates, some would be forgotten and break.

Question: What is the difference between request.GET and a GET request?
Answer: request.GET holds the query string of any request, also of a POST. The method is in request.method. So a POST to /search?page=2 has page in request.GET and its form fields in request.POST.

Question: Why do you redirect after a POST?
Answer: If the view renders a page directly, the browser's last request is the POST. A reload would send the form again and create a second record. After a redirect the last request is a harmless GET.

Question: After you set DEBUG to False, every page answers 400. What is missing?
Answer: ALLOWED_HOSTS. Django checks the Host header against this list, which protects against forged hosts. Add the real domain names of the site.

## Templates
You could build HTML with Python strings, but it would soon be unreadable, and one forgotten step would let visitors put scripts into your page. A **template** is an HTML file with places for values and a few simple commands.

### Values, tags and filters

```python
import django
from django.conf import settings
from django.template import Context, Template

settings.configure(
    TEMPLATES=[{"BACKEND": "django.template.backends.django.DjangoTemplates"}]
)
django.setup()

page = Template("""<h1>{{ recipe.title|upper }}</h1>
<p>{{ recipe.minutes }} minutes{% if recipe.minutes < 30 %}, quick!{% endif %}</p>
{% for item in recipe.needs %}{{ forloop.counter }}. {{ item }}
{% empty %}Nothing needed
{% endfor %}<p>{{ comment }} {{ missing }}</p>""")

recipe = {"title": "Pea soup", "minutes": 25, "needs": ["peas", "salt"]}
comment = "<script>steal()</script>"
print(page.render(Context({"recipe": recipe, "comment": comment})))
```

Output:
```text
<h1>PEA SOUP</h1>
<p>25 minutes, quick!</p>
1. peas
2. salt
<p>&lt;script&gt;steal()&lt;/script&gt; </p>
```

- `{{ value }}` prints a value. The dot finds dict keys, attributes and list positions, and it calls methods without arguments.
- `{% tag %}` does something: `if`, `for`, `url`, `include`.
- `|filter` changes a value for display: `date:"j M Y"`, `default:"none"`, `length`, `truncatewords:20`, `floatformat:2`.
- A missing value prints nothing, without an error. That is friendly to visitors and hard for you, since a spelling mistake just shows an empty place.

### Escaping

Look at the last line of the output. The comment came from a visitor, and Django changed `<` to `&lt;`. So the browser shows the text and does not run it. This stops **cross-site scripting** (XSS), an attack in which foreign code runs in your visitors' pages. Escaping is on by default.

The filter `|safe` turns it off. Never use it on text from users. To build small pieces of HTML in Python, use `format_html("<b>{}</b>", name)`, which escapes the parts that you insert.

Escaping protects HTML text and quoted attributes. It does not make a value safe inside a `<script>` block. Pass data to JavaScript with `{{ data|json_script:"recipe-data" }}`.

### One frame for all pages

All pages share a head, a menu and a footer. **Inheritance** keeps them in one file.

```html
<!-- templates/base.html -->
<!doctype html>
<html lang="en">
  <head>
    <title>{% block title %}Kitchen{% endblock %}</title>
  </head>
  <body>
    <nav><a href="{% url 'recipes:list' %}">Recipes</a></nav>
    {% block content %}{% endblock %}
  </body>
</html>
```

```html
<!-- recipes/templates/recipes/detail.html -->
{% extends "base.html" %}

{% block title %}{{ recipe.title }}{% endblock %}

{% block content %}
  <h1>{{ recipe.title }}</h1>
  {% include "recipes/_steps.html" with steps=recipe.steps.all %}
{% endblock %}
```

The child fills the blocks of the parent. `extends` must be the first tag in the file, and text outside of blocks is dropped without a word. `{{ block.super }}` adds what the parent had in the block. `include` puts in another template, good for pieces that repeat.

### Where templates live

Django looks in the folders listed in `DIRS` of the `TEMPLATES` setting, and then in the folder `templates` of each app. The file path has the app name twice, as in `recipes/templates/recipes/detail.html`. This looks odd but has a reason: all these folders are searched as one. If two apps both had `templates/detail.html`, the first would win and the other app would show the wrong page.

For your own `templates/base.html` at the top of the project, set `"DIRS": [BASE_DIR / "templates"]`.

### Logic belongs elsewhere

The template language has no function calls with arguments and no real calculations, on purpose. If you miss them, prepare the value in the view, or add a method or property to the model. A template that decides who may see what is hard to test.

When a filter of your own would help in many places, write one in `recipes/templatetags/kitchen.py`:

```python
from django import template

register = template.Library()


@register.filter
def hours(minutes):
    return f"{minutes // 60}:{minutes % 60:02d}"
```

Load it with `{% load kitchen %}` and write `{{ recipe.minutes|hours }}`. The folder `templatetags` needs an `__init__.py`, and the server a restart.

Values that every page needs, such as the site's name, come from a **context processor**: a function that takes the request and returns a dict, listed in the `TEMPLATES` setting. It runs for every page, so do no expensive query in it.

### Static files

CSS, JavaScript and logos are **static files**. Put them into `recipes/static/recipes/site.css` and refer to them by name:

```html
{% load static %}
<link rel="stylesheet" href="{% static 'recipes/site.css' %}">
```

During development, `runserver` delivers them. In production, `python manage.py collectstatic` copies them all into one folder, and a web server or the package WhiteNoise serves that. **Media files** are something else: they are uploaded by users and live in `MEDIA_ROOT`.

### Exercise

Write a template that lists `cooks`, each a dict with `name` and `count`. It shows `Mina: 1 recipe`, `Omar: 3 recipes`, and for an empty list `No cooks yet`. Use the filter `pluralize`, which adds an `s` when the number is not 1.

### Solution

```python
import django
from django.conf import settings
from django.template import Context, Template

settings.configure(
    TEMPLATES=[{"BACKEND": "django.template.backends.django.DjangoTemplates"}]
)
django.setup()

page = Template(
    "{% for cook in cooks %}{{ cook.name }}: {{ cook.count }} "
    "recipe{{ cook.count|pluralize }}\n{% empty %}No cooks yet{% endfor %}"
)
cooks = [{"name": "Mina", "count": 1}, {"name": "Omar", "count": 3}]
print(page.render(Context({"cooks": cooks})))
print(page.render(Context({"cooks": []})))
```

Output:
```text
Mina: 1 recipe
Omar: 3 recipes

No cooks yet
```

`{% empty %}` saves an extra `if` around the loop.

### Key points

- `{{ }}` prints, `{% %}` acts, and `|` filters a value.
- Django escapes values by default. `|safe` on user text is a security hole.
- `extends` and blocks give all pages one frame.
- Put app templates into `templates/<app>/`, so names cannot clash.
- Static files belong to the code, and media files are uploaded by users.

### Questions

Question: How does Django protect templates against cross-site scripting?
Answer: It escapes characters such as < and quotes in every value, so text from users is shown and not run. The protection ends where somebody uses the safe filter, mark_safe, or puts values into a script block.

Question: What is the difference between extends and include?
Answer: extends makes the page a child that fills the blocks of a parent, for the common frame. include puts a small template into the present place, for pieces that repeat, such as a card or a form field.

Question: Why is an app's template stored in templates/recipes/ and not directly in templates/?
Answer: Django searches the template folders of all apps as one list and takes the first file with that name. The extra folder works as a namespace, so two apps can both have a list.html.

Question: A value does not show up on the page, and there is no error. What do you check?
Answer: Missing names print nothing. So check the spelling, whether the view passes the value in the context, and whether the text stands inside a block when the template extends another.

## Models and migrations
A **model** is a Python class that describes a database table. Each attribute is a column, and each object is a row. This layer is called the **ORM**, the object relational mapper. You write Python, and Django writes the SQL.

### Describing data

```python
from django.conf import settings
from django.db import models
from django.urls import reverse


class Recipe(models.Model):
    class Level(models.TextChoices):
        EASY = "easy", "Easy"
        HARD = "hard", "Hard"

    title = models.CharField(max_length=120)
    intro = models.TextField(blank=True)
    minutes = models.PositiveSmallIntegerField(help_text="Time in minutes")
    level = models.CharField(max_length=10, choices=Level, default=Level.EASY)
    cook = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="recipes"
    )
    published_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["title", "pk"]

    def __str__(self):
        return self.title

    def get_absolute_url(self):
        return reverse("recipes:detail", args=[self.pk])
```

Django adds a primary key `id` that counts up. `__str__` decides how the object looks in the admin and in the shell. `get_absolute_url` tells the rest of Django where the object has its page. `Meta.ordering` sets the usual order.

| Field | For |
|---|---|
| `CharField(max_length=...)` | short text |
| `TextField` | long text |
| `IntegerField`, `PositiveIntegerField` | whole numbers |
| `DecimalField(max_digits, decimal_places)` | money, exact numbers |
| `BooleanField` | true or false |
| `DateField`, `DateTimeField` | dates and moments |
| `EmailField`, `URLField`, `SlugField` | text with a check |
| `FileField`, `ImageField` | the path of an uploaded file |
| `JSONField` | free structure, when columns do not fit |
| `UUIDField` | random ids |

### null and blank

These two confuse everybody. `null=True` concerns the **database**: the column may be NULL. `blank=True` concerns **forms**: the field may be left empty. For text, use only `blank=True`. An empty text is then stored as `""`, and you do not have two kinds of "nothing". For dates and numbers that may be missing, use both.

### Relations

- `ForeignKey`: many recipes belong to one cook. The column `cook_id` holds the id.
- `ManyToManyField`: a recipe has many tags, and a tag has many recipes. Django makes a table in between.
- `OneToOneField`: exactly one, for example a profile for each user.

`on_delete` says what happens to the recipes when the cook is deleted. `CASCADE` deletes them too. `PROTECT` refuses the deletion. `SET_NULL` keeps them without a cook and needs `null=True`. Choose with care: `CASCADE` on invoices could erase your accounts.

`related_name="recipes"` names the way back, so `user.recipes.all()` works. Without it, the name is `recipe_set`.

### Migrations

Changing the class does not change the database. That takes two steps:

```bash
python manage.py makemigrations
python manage.py migrate
```

`makemigrations` compares your models with the earlier migration files and writes a new file with the difference. `migrate` runs all files that this database has not seen. It notes them in a table of its own, `django_migrations`.

```python
class Migration(migrations.Migration):
    dependencies = [("recipes", "0001_initial")]

    operations = [
        migrations.AddField(
            model_name="recipe",
            name="servings",
            field=models.PositiveSmallIntegerField(default=2),
        ),
    ]
```

If you add a required field to a table with rows, `makemigrations` asks what to put into the old rows. Give a default, or allow NULL first.

Good habits:

- Commit migration files with the code that needs them.
- Read each file before you commit it. `python manage.py sqlmigrate recipes 0002` shows its SQL.
- `python manage.py showmigrations` lists what has run.
- Never edit a file that others have run. Make a new one.
- `python manage.py migrate recipes 0001` goes back to that state.

### Time

With `USE_TZ = True`, the default, Django stores moments in UTC and works with times that know their zone. Use `timezone.now()` from `django.utils`, not `datetime.now()`. The latter has no zone, and Django warns about it. Templates convert to the current time zone when they show a time. `auto_now_add` sets the moment of creation, and `auto_now` the moment of each `save()`.

### Exercise

Write a model `Review` for recipes: a rating from 1 to 5, a text that may be empty, the user, the recipe and the creation time. When a recipe is deleted, its reviews go too. When a user is deleted, the reviews stay without a user.

### Solution

```python
class Review(models.Model):
    recipe = models.ForeignKey(
        Recipe, on_delete=models.CASCADE, related_name="reviews"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="reviews",
    )
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    text = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
```

`SET_NULL` needs `null=True`, or Django reports an error at the check. The validators run in forms, but not in `save()`. A later lesson adds a constraint, which the database itself enforces.

### Key points

- A model class is a table, and `makemigrations` plus `migrate` bring the database to its state.
- `null` is about the database, and `blank` is about forms. Text needs only `blank`.
- `on_delete` decides what happens to the rows that point to a deleted object.
- Migration files belong in Git, and files that have run are never edited.

### Questions

Question: What is the difference between null=True and blank=True?
Answer: null allows NULL in the database column. blank allows an empty value in forms and validation. For text fields use only blank, so that nothing is always the empty string. For an optional date you need both.

Question: You add a field to a model, and the page fails with "no such column". What did you forget?
Answer: The database was not changed. Run makemigrations to write the migration and migrate to apply it. In production, the deployment must run migrate before the new code starts.

Question: Which on_delete would you choose for the customer of an invoice?
Answer: PROTECT. Deleting a customer must not remove invoices, which the law may require you to keep. The deletion then fails with a clear error, and the program can offer to deactivate the customer instead.

Question: Why use timezone.now() instead of datetime.now()?
Answer: With USE_TZ on, Django works with moments that carry a time zone. datetime.now() has none, so comparisons fail or are wrong by some hours, and Django warns when you save it.
