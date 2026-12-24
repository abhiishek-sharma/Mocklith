---
title: Views, users and rights
level: intermediate
---

## Class-based views
Most pages of a data site are alike: a list, one object, a form to create, a form to change, a question before deleting. Written as functions, they repeat the same ten lines. Django has classes for these patterns, in which you fill in only what differs.

### The simplest class

```python
import django
from django.conf import settings
from django.http import HttpResponse
from django.test import Client
from django.urls import path
from django.views import View

settings.configure(ROOT_URLCONF="__main__", ALLOWED_HOSTS=["testserver"])
django.setup()


class GreetingView(View):
    word = "Hello"

    def get(self, request, name):
        return HttpResponse(f"{self.word} {name}")

    def post(self, request, name):
        return HttpResponse("saved", status=201)


urlpatterns = [
    path("en/<name>/", GreetingView.as_view()),
    path("da/<name>/", GreetingView.as_view(word="Hej")),
]

client = Client()
print(client.get("/en/Mina/").text, "/", client.get("/da/Mina/").text)
print(client.post("/en/Mina/").status_code, client.delete("/en/Mina/").status_code)
```

Output:
```text
Hello Mina / Hej Mina
201 405
```

`as_view()` gives a function for the URL list. For each request, this function makes a **new object** of the class and calls `dispatch`, which chooses `get`, `post` and so on by the method. A method without a function gives 405. Because the object is new each time, you may store things on `self`.

### Generic views

```python
from django.views.generic import CreateView, DetailView, ListView


class RecipeList(ListView):
    model = Recipe
    paginate_by = 20

    def get_queryset(self):
        recipes = Recipe.objects.published().select_related("cook")
        words = self.request.GET.get("q", "")
        return recipes.filter(title__icontains=words) if words else recipes


class RecipeDetail(DetailView):
    queryset = Recipe.objects.published().prefetch_related("tags")


class RecipeCreate(LoginRequiredMixin, CreateView):
    model = Recipe
    form_class = RecipeForm

    def form_valid(self, form):
        form.instance.cook = self.request.user
        return super().form_valid(form)
```

The classes choose names by convention. `RecipeList` renders `recipes/recipe_list.html` with the variables `object_list` and `recipe_list`. `RecipeDetail` reads `pk` or `slug` from the address and renders `recipes/recipe_detail.html` with `recipe`. `RecipeCreate` and `UpdateView` use `recipes/recipe_form.html`. After success, they redirect to `get_absolute_url` of the object, or to `success_url`.

| Method to override | When |
|---|---|
| `get_queryset` | which objects may appear here |
| `get_context_data` | more values for the template |
| `get_form_kwargs` | give the form something, such as the user |
| `form_valid` | what happens with good data |
| `get_success_url` | where to go afterwards |
| `dispatch` | something before every method |

For extra values:

```python
def get_context_data(self, **kwargs):
    context = super().get_context_data(**kwargs)
    context["tags"] = Tag.objects.all()
    return context
```

Do not forget `super()`. It fills in the object and the form.

### Pages in lists

With `paginate_by`, the template gets `page_obj`. Show `page_obj.object_list` and links from `page_obj.has_next` and `page_obj.next_page_number`. Keep the search words in the links. Recent versions have the tag `{% querystring page=page_obj.next_page_number %}` for that. In function views, use `Paginator(queryset, 20).get_page(number)`, which survives nonsense in the number. A list needs a fixed order, or rows jump between pages.

### Mixins

A **mixin** is a small class with one ability that you put **before** the main class. Python looks for methods from left to right. `class RecipeCreate(LoginRequiredMixin, CreateView)` checks the login first. In the opposite order, `CreateView` handles the request and the check never runs. Nobody gets an error, but the page is open. This is a security hole that you do not see.

Your own mixin can hold what several views share:

```python
class OwnRecipesMixin(LoginRequiredMixin):
    model = Recipe

    def get_queryset(self):
        return super().get_queryset().filter(cook=self.request.user)


class RecipeUpdate(OwnRecipesMixin, UpdateView):
    form_class = RecipeForm


class RecipeDelete(OwnRecipesMixin, DeleteView):
    success_url = reverse_lazy("recipes:list")
```

Both views find only the recipes of the signed-in user. For others the answer is 404. `reverse_lazy` is needed because the class is read before the URL list is loaded.

### Class or function?

Both are good Django. Function views show the whole way from top to bottom, and they fit pages with their own logic. Class views save much for standard pages, but you must know which method is called when. When you override more than three methods and fight with the order, write a function. For reading the parents of a class, `RecipeCreate.__mro__` shows the order.

Decorators work on classes with `@method_decorator(cache_page(60), name="dispatch")`.

### Exercise

What is wrong in this view? It should show the drafts of the signed-in user.

```python
class Drafts(ListView, LoginRequiredMixin):
    queryset = Recipe.objects.filter(cook=request.user, published_at=None)
```

### Solution

Two things. The mixin stands behind the view, so the login is not checked. And `request` does not exist when Python reads the class, which gives a `NameError`. Anything that depends on the request belongs in a method:

```python
class Drafts(LoginRequiredMixin, ListView):
    def get_queryset(self):
        return Recipe.objects.filter(cook=self.request.user, published_at=None)
```

### Key points

- `as_view()` returns a function that makes a new object for each request.
- Generic views need a model and a few overrides, mostly `get_queryset` and `form_valid`.
- Mixins stand before the main class, or a login check may silently not run.
- Use a function when the page does not fit the pattern.

### Questions

Question: What does as_view() do?
Answer: It returns a function that Django can call. For each request the function creates a new object of the class, stores the request on it, and calls dispatch, which picks the method get, post or another.

Question: Why must LoginRequiredMixin come first in the list of base classes?
Answer: Python searches methods from left to right. The mixin overrides dispatch and must run before the view's own dispatch. If it stands last, the view answers without the check.

Question: How do you limit an UpdateView to objects of the current user?
Answer: Override get_queryset and filter by self.request.user. The view then finds only these objects and answers 404 for all others, for GET as well as for POST.

Question: When would you write a function view instead of a class?
Answer: When the page has its own flow, such as two forms or several steps. A function shows it in one place. Generic classes pay off when the page is a standard list, detail or form.

## Middleware, sessions and messages
Some things concern every request: security headers, the login, measuring time. Django keeps them in a chain of layers around your views, the **middleware**. Two of these layers give you sessions and messages.

### Writing one

A middleware is a function that takes the next layer and returns a function for requests.

```python
import django
from django.conf import settings
from django.http import HttpResponse
from django.test import Client
from django.urls import path


def outer(get_response):
    def layer(request):
        print("outer: before")
        response = get_response(request)
        print("outer: after", response.status_code)
        return response

    return layer


def closed_at_night(get_response):
    def layer(request):
        if request.headers.get("X-Hour") == "3":
            return HttpResponse("We sleep", status=503)
        response = get_response(request)
        response["X-Kitchen"] = "open"
        return response

    return layer


def home(request):
    print("view")
    return HttpResponse("Welcome")


urlpatterns = [path("", home)]
settings.configure(
    ROOT_URLCONF="__main__",
    ALLOWED_HOSTS=["testserver"],
    MIDDLEWARE=["__main__.outer", "__main__.closed_at_night"],
)
django.setup()
client = Client()
print(client.get("/").headers["X-Kitchen"])
client.get("/", headers={"X-Hour": "3"})
```

Output:
```text
outer: before
view
outer: after 200
open
outer: before
outer: after 503
```

The list `MIDDLEWARE` is read from top to bottom on the way in, and from bottom to top on the way out. A layer may answer itself, and then neither the inner layers nor the view run. The outer function runs once at the start of the server, and the inner one for each request.

Errors from the view do not come through as exceptions. Django turns them into responses before your layer sees them. To react to an exception, write the middleware as a class with a method `process_exception(self, request, exception)`.

### Why the order matters

| Layer | Must stand |
|---|---|
| `SecurityMiddleware` | first, so redirects to HTTPS come before any work |
| `SessionMiddleware` | before the login, which reads the session |
| `CommonMiddleware` | handles missing slashes |
| `CsrfViewMiddleware` | before views that change data |
| `AuthenticationMiddleware` | after the session, sets `request.user` |
| `MessageMiddleware` | after the session |

`request.user` is loaded lazily. If no code touches it, no query runs.

A middleware runs for every request, so a query in it costs on every page. If only some views need the work, use a decorator or a mixin.

### Sessions

HTTP forgets: each request stands alone. A **session** remembers something about one visitor. Django stores the data on the server, by default in the table `django_session`, and gives the browser a cookie with a random key.

```python
def add_to_list(request, pk):
    chosen = request.session.get("shopping", [])
    chosen.append(pk)
    request.session["shopping"] = chosen
    return redirect("recipes:list")
```

The assignment in the third line is important. Django saves the session when you set a key. If you only change an object inside, as with `request.session["shopping"].append(pk)`, Django does not notice, unless you set `request.session.modified = True`.

Sessions store JSON, so use numbers, texts, lists and dicts. Store ids, not whole objects, which grow old.

- `SESSION_COOKIE_AGE` sets the lifetime, two weeks by default.
- `SESSION_ENGINE` selects the place: the database, the cache, or both (`cached_db`), which is quick and survives a restart of the cache.
- The engine `signed_cookies` puts the data into the cookie. It cannot be changed by the visitor, but it can be read, and you cannot delete it from the server.
- `clearsessions` removes old rows. Run it daily.

At login, Django changes the session key. That stops **session fixation**, an attack in which someone gives a victim a known key and waits for the login.

### Messages

After a redirect you want to say "Recipe saved". The view that did the work is over, and the next page is a new request. The messages framework keeps the text in between.

```python
from django.contrib import messages

messages.success(request, "Recipe saved")
messages.error(request, "The picture is too large")
```

```html
{% for message in messages %}
  <p class="{{ message.tags }}">{{ message }}</p>
{% endfor %}
```

Reading them in the template removes them, so each appears once. Put the loop into `base.html`.

### Other hooks around a view

- **Decorators** wrap single views: `login_required`, `require_POST`, `cache_page`, `never_cache`.
- **Context processors** add values for templates only.
- **The setting `handler404`** and its siblings replace error views.

### A request id

A very useful middleware for production gives each request an id and puts it into the logs and the response. Store it in a `contextvars.ContextVar`, not in a global variable. A server with threads or async code works on many requests at once, and a global would mix them up. A log filter reads the variable and adds it to each line.

### Exercise

Write a middleware that adds the header `X-Queries` with the number of database queries of the request. Django keeps them in `connection.queries` while `DEBUG` is on. Where in the list do you put it?

### Solution

```python
from django.db import connection


def count_queries(get_response):
    def layer(request):
        before = len(connection.queries)
        response = get_response(request)
        response["X-Queries"] = str(len(connection.queries) - before)
        return response

    return layer
```

Put it first, so that it also counts the queries for the session and the user. Use it only during development, because Django records queries only with `DEBUG = True`.

### Key points

- Middleware wraps all views. The first in the list is the outermost.
- A layer can answer without calling the view.
- Session data is on the server, and the browser has only a random key.
- Assign to a session key again after changing a list inside it.
- Messages survive one redirect and are shown once.

### Questions

Question: In which order do middleware layers run?
Answer: From top to bottom of the list for the request, and in the opposite order for the response, like layers of an onion. So the session layer must stand before the authentication layer, which needs the session.

Question: You append to a list in request.session, but the change is lost. Why?
Answer: Django saves the session when a key is set or deleted. Changing the list inside does not count. Assign the list to the key again, or set request.session.modified to True.

Question: Where does Django store session data, and what does the browser get?
Answer: By default in a database table, or in a cache or files depending on the setting. The browser gets a cookie with a random key only. With the signed cookie engine the data itself is in the cookie, readable but protected against changes.

Question: When is a middleware the wrong tool?
Answer: When only a few views need the work, or when it costs a query on every request. Then a decorator, a mixin or a context processor is better, because it runs only where it is needed.

## Users and login
Django has a complete user system: a table, safe passwords, login, logout, password reset, groups. You decide on three things: which user model, which pages, and which extra checks.

### Your own user model, on day one

Before the first `migrate`, create your own user class, even if it is empty:

```python
from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    email = models.EmailField(unique=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["username"]
```

And in the settings: `AUTH_USER_MODEL = "accounts.User"`.

Why so early? Other tables point to the user table. If you change the model after a year, you must rewrite foreign keys in a live database by hand. An empty class on the first day costs a minute.

`USERNAME_FIELD` is what people type at login, here the email. `AbstractUser` brings the name, the password, the flags and the groups. `AbstractBaseUser` has only the password and the last login, and then you write the rest, including the manager. Take it only if `AbstractUser` really does not fit.

Never import `User` directly. Write `settings.AUTH_USER_MODEL` in foreign keys, and `get_user_model()` in other code. Then a reusable app works with any user class.

### Passwords

```python
import django
from django.conf import settings

settings.configure(
    PASSWORD_HASHERS=["django.contrib.auth.hashers.PBKDF2PasswordHasher"]
)
django.setup()

from django.contrib.auth.hashers import check_password, make_password

stored = make_password("correct horse")
print(stored.split("$")[0], len(stored.split("$")))
print(check_password("correct horse", stored), check_password("horse", stored))
print(stored == make_password("correct horse"))
```

Output:
```text
pbkdf2_sha256 4
True False
False
```

Django stores the method, the number of rounds, a random salt and the hash, divided by `$`. The two hashes of one password differ because of the salt. If you raise the number of rounds or move to Argon2, old passwords are hashed again at the next login, since only then the plain text is known.

So never write `user.password = "abc"`. Use `user.set_password("abc")` and `user.save()`, or `User.objects.create_user(...)`. With a plain `create`, the password is stored as text, and nobody can sign in.

### Login pages

Django has views for the whole process. Include them and write the templates:

```python
urlpatterns = [
    path("accounts/", include("django.contrib.auth.urls")),
]
```

This gives `login`, `logout`, `password_change` and `password_reset` with their steps. The templates live in `registration/`, for example `registration/login.html`. Set `LOGIN_REDIRECT_URL`, `LOGOUT_REDIRECT_URL` and `LOGIN_URL` in the settings. Logout must be a POST, so put a small form with a button into the menu and not a link.

Registration is not included, since every site wants something else. `UserCreationForm` is a good base for the form.

The password reset sends a link with a token that is made from the user's data and the time. It works once, because a new password changes that data, and it ends after a while. The page says the same for unknown addresses, so nobody can find out who has an account.

### Login in code

```python
from django.contrib.auth import authenticate, login

user = authenticate(request, username=email, password=password)
if user is not None:
    login(request, user)
```

`authenticate` checks and returns the user or `None`. `login` puts the user into the session. From the next request on, `request.user` is this user. For visitors without a login, it is an `AnonymousUser`, so test `request.user.is_authenticated`. This is a property without brackets.

`authenticate` asks each **backend** in `AUTHENTICATION_BACKENDS`. For a login through your company's directory or another service, add a backend, usually from a package.

### Protecting views

`@login_required` on functions and `LoginRequiredMixin` on classes send visitors to the login page and back afterwards, with `?next=/the/page/`. If you use `next` yourself, check it with `url_has_allowed_host_and_scheme`. Otherwise a link such as `?next=https://evil.example.net` leads your users to a copy of your site.

On sites where nearly everything needs a login, turn it around. `LoginRequiredMiddleware` (since Django 5.1) protects every view, and you mark the open ones with `@login_not_required`. A forgotten mark then closes a page and does not open one.

### More data about a user

A few fields go into your own user class. For larger parts that only some users have, make a `Profile` with a `OneToOneField`. Create it together with the user in your registration code.

### Exercise

A colleague wrote `User.objects.create(username="mina", password="secret-tea-7")`, and Mina cannot sign in. Explain, and give the right line. What do you do with the row that exists already?

### Solution

`create` writes the text into the password column. At login, Django expects a hash with a method and a salt, so the check fails. The plain password also stands in the database now, which is a leak. Right is `User.objects.create_user(username="mina", password="secret-tea-7")`. For the row: `user.set_password(...)` with a new password, then `user.save()`, and send a reset link, because the old one was exposed.

### Key points

- Define your own user model before the first migration.
- Refer to it with `settings.AUTH_USER_MODEL` and `get_user_model()`.
- Passwords are stored as salted hashes. Use `create_user` and `set_password`.
- `authenticate` checks, and `login` starts the session.
- For closed sites, protect everything and mark the exceptions.

### Questions

Question: Why should a new project start with a custom user model?
Answer: Many tables get foreign keys to the user table, so changing the model later means manual work on a live database. An empty subclass of AbstractUser costs nothing and keeps all options open.

Question: What is the difference between authenticate and login?
Answer: authenticate checks the given data against the backends and returns a user or None. login stores the user's id in the session, so later requests know who it is.

Question: How does Django store passwords, and what happens when you change the hashing method?
Answer: As method, rounds, salt and hash in one text. New passwords use the first hasher in the settings. An old one is still accepted, and at the next successful login it is hashed again with the new method.

Question: What is an open redirect?
Answer: A page that sends the visitor to an address taken from the request without a check, such as next after a login. Attackers use it to lead people from a trusted link to a false site. Allow only your own hosts.

## Permissions and ownership
A login tells you who somebody is. The next question is what this person may do. Two kinds of rules exist: rules by **role**, such as "editors may publish", and rules by **object**, such as "you may edit your own recipes".

### Permissions by model

For each model, Django creates four permissions: `recipes.add_recipe`, `recipes.change_recipe`, `recipes.delete_recipe` and `recipes.view_recipe`. Add your own in the model:

```python
class Meta:
    permissions = [("publish_recipe", "Can publish recipes")]
```

Give permissions to **groups**, and put users into groups. A group "Editors" is easier to keep in order than forty users with single rights.

```python
import django
from django.conf import settings
from django.core.management import call_command

database = {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}
settings.configure(
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
    DATABASES={"default": database},
)
django.setup()
call_command("migrate", verbosity=0)

from django.contrib.auth.models import Group, Permission, User

editors = Group.objects.create(name="Editors")
editors.permissions.add(Permission.objects.get(codename="change_group"))
mina = User.objects.create_user("mina")
print(mina.has_perm("auth.change_group"))
mina.groups.add(editors)
print(mina.has_perm("auth.change_group"))
mina = User.objects.get(pk=mina.pk)
print(mina.has_perm("auth.change_group"), mina.has_perm("auth.delete_group"))
```

Output:
```text
False
False
True False
```

The second line surprises people. The object keeps its permissions after the first check, so a change is seen only on a freshly loaded user. In the next request everything is right. In tests, load the user again.

### Asking in views and templates

```python
from django.contrib.auth.decorators import permission_required


@permission_required("recipes.publish_recipe", raise_exception=True)
def publish(request, pk): ...
```

With `raise_exception=True`, a signed-in user without the right gets 403. Without it, Django sends the user to the login page, which makes no sense for someone who is signed in already. For classes there is `PermissionRequiredMixin`, and for any other condition `UserPassesTestMixin` with a method `test_func`.

In templates, `{% if perms.recipes.publish_recipe %}` hides a button. **Hiding is not protecting.** The address still works for anyone who types it. The view must check as well.

A superuser passes every `has_perm`. An inactive user fails every one.

### Rules by object

This is where most real holes are:

```python
@login_required
def recipe_edit(request, pk):
    recipe = get_object_or_404(Recipe, pk=pk)
```

Every signed-in user can edit every recipe by changing the number in the address. This is known as **insecure direct object reference** or broken object level authorization. The login check makes the code look safe.

Start the query from the user:

```python
recipe = get_object_or_404(Recipe, pk=pk, cook=request.user)
recipe = get_object_or_404(request.user.recipes, pk=pk)
```

For foreign recipes the answer is 404, which does not even tell that they exist. If several roles may edit, put the rule into the QuerySet once:

```python
class RecipeQuerySet(models.QuerySet):
    def editable_by(self, user):
        if user.has_perm("recipes.change_recipe"):
            return self
        return self.filter(cook=user)
```

Then `get_object_or_404(Recipe.objects.editable_by(request.user), pk=pk)` works in views, in the API and in the admin.

Django's own backends do not answer questions about single objects. `user.has_perm("recipes.change_recipe", recipe)` returns `False` for normal users. If each object has its own list of people, use a package such as django-guardian, which stores rights per object, or one that lets you write rules as functions.

### Think of all doors

A rule must hold at every place where the object can be reached:

- the page, the form and the delete button
- lists, search and exports, which also show data
- related objects: a step of a foreign recipe under `/steps/12/edit/`
- the API and downloads of files
- foreign keys in a form: the choice "collection" must offer only the user's own

The last point is often forgotten. A `ModelForm` accepts any existing collection id by default. Limit the field in the form's `__init__`:

```python
def __init__(self, *args, user, **kwargs):
    super().__init__(*args, **kwargs)
    self.fields["collection"].queryset = user.collections.all()
```

### Private files

Uploaded files are usually served by the web server or by object storage, without asking Django. Whoever knows the address can load them. For private files, keep them in a private storage. A view checks the right and then redirects to a signed address that is valid for some minutes.

### Testing rights

For each protected page, test four callers: nobody (redirect or 401), a stranger (404), the owner (200) and an editor (200). It takes a few lines with a loop, and it is the most valuable security test that you can have.

### Exercise

`/collections/<int:collection_id>/recipes/<int:pk>/remove/` removes a recipe from a collection. The view checks that the collection belongs to the user, and then calls `Recipe.objects.get(pk=pk).delete()`. Name two mistakes.

### Solution

First, the recipe is never connected to the collection or the user. With a collection of one's own and the number of a foreign recipe, a user deletes the recipe of someone else. Second, "remove from the collection" should not delete the recipe at all. Right is `collection.recipes.remove(recipe)`, after `recipe = get_object_or_404(collection.recipes, pk=pk)`. It should also accept only POST.

### Key points

- Give permissions to groups, and ask with `permission_required(..., raise_exception=True)`.
- Hiding a button is not a check.
- Start queries from the user, so foreign objects are never found.
- Check every door: lists, exports, the API, files and foreign keys in forms.

### Questions

Question: A view has login_required and loads an invoice by the id in the address. What is missing?
Answer: The check that the invoice belongs to this user. Otherwise every signed-in user can read all invoices by changing the number. Filter the query by the user, so that foreign ones give 404.

Question: Why does has_perm still return False right after you added the user to a group?
Answer: The user object caches its permissions after the first check. Load the user again from the database. In the next request this happens on its own.

Question: Does Django support permissions for single objects?
Answer: The interface accepts an object, but the built-in backend returns False for it. Common rules, such as ownership, are written as filters on the QuerySet. For lists of people per object, a package adds a backend.

Question: Why is it not enough to hide the delete button in the template?
Answer: The address of the view still exists, and anyone can send a request to it without the page. The template only makes the page tidy. The view must check the right itself.
