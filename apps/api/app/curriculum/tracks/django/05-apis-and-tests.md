---
title: REST APIs and tests
level: intermediate
---

## Serializers in Django REST framework
A phone app or a JavaScript front end wants JSON, not HTML. You can write views with `JsonResponse`, but then you check input, build errors, page lists and check rights by hand. **Django REST framework**, short DRF, does this in the style of Django's forms and class views. Install it with `pip install djangorestframework`, and add `"rest_framework"` to `INSTALLED_APPS`.

### What a serializer does

A **serializer** works in two directions. From object to JSON it chooses and converts fields. From JSON to object it checks the input, like a form.

```python
from rest_framework import serializers


class RecipeSerializer(serializers.ModelSerializer):
    cook = serializers.StringRelatedField()
    is_quick = serializers.SerializerMethodField()

    class Meta:
        model = Recipe
        fields = [
            "id", "title", "minutes", "level", "cook", "is_quick", "created_at"
        ]
        read_only_fields = ["created_at"]

    def get_is_quick(self, recipe):
        return recipe.minutes <= 30
```

`RecipeSerializer(recipe).data` gives a dict. `RecipeSerializer(recipes, many=True).data` gives a list. The result might look like this:

```json
{
  "id": 5,
  "title": "Pea soup",
  "minutes": 25,
  "level": "easy",
  "cook": "mina",
  "is_quick": true,
  "created_at": "2026-05-04T09:00:00Z"
}
```

As with a `ModelForm`, list the fields by name. `"__all__"` publishes each future column.

### Checking input

```python
serializer = RecipeSerializer(data=request.data)
serializer.is_valid(raise_exception=True)
recipe = serializer.save(cook=request.user)
```

`is_valid(raise_exception=True)` answers 400 with all errors in one body, sorted by field:

```json
{"minutes": ["Ensure this value is greater than or equal to 1."],
 "title": ["This field is required."]}
```

`save(cook=...)` adds values that the client must not choose. To change an object, pass it first: `RecipeSerializer(recipe, data=request.data, partial=True)`. With `partial=True`, missing fields are allowed, which is what PATCH needs.

Your own rules look like those of forms:

```python
def validate_title(self, value):
    if value.isupper():
        raise serializers.ValidationError("Please do not write in capitals")
    return value.strip()


def validate(self, data):
    if data.get("level") == "easy" and data.get("minutes", 0) > 120:
        raise serializers.ValidationError("An easy recipe takes less time")
    return data
```

In a PATCH, `data` holds only what was sent. A rule about two fields must look at the stored object for the other: `data.get("level", getattr(self.instance, "level", None))`. Forgetting this lets a client break the rule in two steps.

### Relations

| Field | Shows |
|---|---|
| `PrimaryKeyRelatedField` | the id, the default |
| `StringRelatedField` | the text of `__str__`, only for reading |
| `SlugRelatedField(slug_field="name")` | one unique field, also for writing |
| a serializer as a field | the whole related object, nested |

```python
class RecipeDetailSerializer(serializers.ModelSerializer):
    steps = StepSerializer(many=True)

    class Meta:
        model = Recipe
        fields = ["id", "title", "steps"]

    @transaction.atomic
    def create(self, validated_data):
        steps = validated_data.pop("steps")
        recipe = Recipe.objects.create(**validated_data)
        Step.objects.bulk_create(Step(recipe=recipe, **step) for step in steps)
        return recipe
```

Reading nested data works by itself. For **writing** it, you must write `create` and `update` yourself, because DRF cannot know what should happen with steps that are missing in an update. Use a transaction, so that no recipe is stored without its steps.

A related id in the input is also a door: with the default, a client can name any existing collection. Limit the choices by giving `PrimaryKeyRelatedField` a queryset of the user's own objects, for example by overriding `get_queryset` of the field, which can read the request from `self.context["request"]`.

### The hidden queries

Every relation in the output is loaded when the serializer touches it. A list of 50 recipes with cook, tags and steps runs more than 150 queries, if the view does not load them. The serializer does not do it for you. Prepare the QuerySet in the view:

```python
Recipe.objects.select_related("cook").prefetch_related("tags", "steps")
```

A `SerializerMethodField` that runs a query, such as `recipe.reviews.count()`, does so for each row. Put the number in with `annotate`, and show it with `serializers.IntegerField(read_only=True)`.

### Several serializers for one model

A list needs few fields, a detail page needs many, and the input is different from both. Write one serializer for each purpose. One class with many `if` lines is harder to read, and one day it shows the wrong field to the wrong person.

Plain `serializers.Serializer` has no model. Use it for input such as a search or a password change, and list the fields by hand.

### Exercise

Users may rate a recipe. The client sends `{"recipe": 5, "rating": 4}`. The user comes from the login. The rating is 1 to 5, and nobody may rate their own recipe. Write the serializer.

### Solution

```python
class RatingSerializer(serializers.ModelSerializer):
    class Meta:
        model = Rating
        fields = ["id", "recipe", "rating"]
        extra_kwargs = {"rating": {"min_value": 1, "max_value": 5}}

    def validate_recipe(self, recipe):
        if recipe.cook == self.context["request"].user:
            raise serializers.ValidationError("You cannot rate your own recipe")
        return recipe
```

The view calls `serializer.save(user=request.user)`. The field `user` is not in the list, so a client cannot rate in another name. A unique constraint on user and recipe prevents a second rating. Catch its error, or check it before, so that the client gets a clean answer and not a 500.

### Key points

- A serializer turns objects into JSON and checks JSON input like a form.
- List the fields by name, and pass server-side values to `save(...)`.
- Nested output is easy, but nested input needs your own `create` and `update`.
- The view must load relations, or the serializer causes N+1 queries.

### Questions

Question: What is a serializer, compared with a Django form?
Answer: Both check input and give cleaned data or errors by field. A form also draws HTML. A serializer turns objects into plain data for JSON and back, and it can contain related objects.

Question: How do you set the owner of a new object without trusting the client?
Answer: Leave the owner out of the serializer's fields, and pass it in the view with serializer.save(cook=request.user). Whatever the client sends for it is ignored.

Question: Why must you write create() yourself for nested input?
Answer: DRF does not know how the nested rows relate to existing ones, especially in an update: replace, add or delete. You decide, and you put the writes into one transaction.

Question: A list endpoint runs hundreds of queries. Where do you repair it?
Answer: In the QuerySet of the view, with select_related, prefetch_related and annotate, for everything that the serializer reads. A test with assertNumQueries keeps it repaired.

## API views, viewsets and permissions
Serializers handle the data. Views decide which objects are concerned, who may do what, and how a list is cut into pages. DRF offers three levels, from full control to very little code.

### Three levels

```python
from rest_framework.decorators import api_view
from rest_framework.response import Response


@api_view(["GET"])
def recipe_count(request):
    return Response({"count": Recipe.objects.published().count()})
```

`request.data` holds the parsed body, whatever the format, and `Response` is turned into JSON. If you open the address in a browser, DRF shows a page on which you can try the endpoint.

The middle level is the generic class, such as `ListCreateAPIView` or `RetrieveUpdateDestroyAPIView`. The highest is the **viewset**, one class for all actions on a resource:

```python
from rest_framework import permissions, routers, viewsets
from rest_framework.decorators import action


class RecipeViewSet(viewsets.ModelViewSet):
    serializer_class = RecipeSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly, IsCookOrReadOnly]
    filterset_fields = ["level"]
    search_fields = ["title"]
    ordering_fields = ["created_at", "minutes"]

    def get_queryset(self):
        return Recipe.objects.visible_to(self.request.user).select_related("cook")

    def perform_create(self, serializer):
        serializer.save(cook=self.request.user)

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        recipe = self.get_object()
        recipe.publish()
        return Response(self.get_serializer(recipe).data)


router = routers.DefaultRouter()
router.register("recipes", RecipeViewSet, basename="recipe")
urlpatterns = [path("api/", include(router.urls))]
```

The **router** makes the addresses:

| Method and path | Action |
|---|---|
| `GET /api/recipes/` | `list` |
| `POST /api/recipes/` | `create` |
| `GET /api/recipes/5/` | `retrieve` |
| `PUT /api/recipes/5/` | `update` |
| `PATCH /api/recipes/5/` | `partial_update` |
| `DELETE /api/recipes/5/` | `destroy` |
| `POST /api/recipes/5/publish/` | your own action |

`ModelViewSet` offers all of them. If you need only reading, use `ReadOnlyModelViewSet`. Do not open an action just because it was free. For different serializers by action, override `get_serializer_class` and look at `self.action`.

### Who is calling?

**Authentication classes** find the user. `SessionAuthentication` uses the normal Django login and demands the CSRF token for changes. It fits a front end on the same site. `TokenAuthentication` reads `Authorization: Token abc...`. For signed tokens with an end time, there are packages, such as Simple JWT.

### What may they do?

```python
class IsCookOrReadOnly(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        return obj.cook_id == request.user.pk
```

`has_permission` runs for each request, before anything is loaded. `has_object_permission` runs only when the view calls `self.get_object()`. If you load the object yourself with `Recipe.objects.get(...)`, the check is **silently skipped**, unless you call `self.check_object_permissions(request, obj)`.

It also does not run for lists. A list shows whatever the QuerySet holds. So the filter in `get_queryset` is the first line of defense, and the permission class is the second.

Set a safe default for the whole project, and open single views on purpose:

```python
REST_FRAMEWORK = {
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 50,
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_THROTTLE_CLASSES": ["rest_framework.throttling.UserRateThrottle"],
    "DEFAULT_THROTTLE_RATES": {"user": "1000/day"},
}
```

Without this setting, DRF's own default is `AllowAny`.

### Pages, filters, limits

- `PageNumberPagination` gives `?page=3` and an object with `count`, `next`, `previous` and `results`.
- `CursorPagination` gives links with a mark of the position. It is stable and quick for long, growing lists.
- The filters above allow `?level=easy&search=soup&ordering=-minutes`. The first needs the package `django-filter`. Always name the allowed `ordering_fields`.
- **Throttling** limits the number of requests. Its counters are in the cache, so with several servers you need a shared one.

### Errors

DRF turns `ValidationError` into 400, `NotAuthenticated` into 401, `PermissionDenied` into 403 and `Http404` into 404. The bodies have different forms: by field for the first, and `{"detail": "..."}` for the others. To unify them, set your own function in `EXCEPTION_HANDLER`.

One detail puzzles people. With `SessionAuthentication` first in the list, a caller without a login gets 403 and not 401. A 401 must name a way to sign in through a header, and the session has none.

### Documentation

The package drf-spectacular builds an OpenAPI description from serializers and views. Check it in the build, so that a changed field is noticed before a client breaks.

### DRF or something else?

DRF is the usual choice for APIs in Django projects. Django Ninja is an alternative with type hints and Pydantic. If a service has no admin, no templates and no Django models, FastAPI may fit better.

### Exercise

`RecipeViewSet` has `queryset = Recipe.objects.all()` and `permission_classes = [IsAuthenticated, IsCookOrReadOnly]`. Drafts must be visible only to their cook. A test shows that strangers can see drafts in the list and by id. Why does the permission class not prevent it, and what is the smallest repair?

### Solution

For the list, object permissions never run. For the single draft, the method GET is in `SAFE_METHODS`, so `IsCookOrReadOnly` says yes. The repair is the QuerySet:

```python
def get_queryset(self):
    own = Q(cook=self.request.user)
    return Recipe.objects.filter(own | Q(published_at__isnull=False))
```

Drafts of others now do not exist for the caller: they are missing in the list and give 404 by id.

### Key points

- A viewset plus a router gives all standard addresses for a resource.
- `get_queryset` decides what a caller can see at all, also in lists.
- Object permissions run only through `get_object()`, and never for lists.
- Change the default permission from `AllowAny` to `IsAuthenticated`.

### Questions

Question: What is the difference between has_permission and has_object_permission?
Answer: has_permission is asked for every request before an object is loaded. has_object_permission is asked for one object, and only when the view uses get_object or calls the check itself. Lists never use it.

Question: How do you make sure that users see only their own objects in a list?
Answer: Override get_queryset and filter by the user. This covers the list, the single object, changes and deletion at once, because all of them start from this QuerySet.

Question: When would you use an APIView or a function instead of a ModelViewSet?
Answer: When the endpoint is not a set of actions on one model, such as a report, a search over several tables or a payment. Forcing that into a viewset hides what happens.

Question: Why does an API with SessionAuthentication need the CSRF token?
Answer: The browser sends the session cookie on its own, also for requests that a foreign page started. The token proves that the request came from your page. A token in the Authorization header is not sent by the browser alone, so it does not need this.

## Testing Django code
Django has its own test tools on top of Python's `unittest`. They make a separate database, clean it after each test, and can call your site without a server.

### A first test class

```python
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

from recipes.models import Recipe


class RecipeEditTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.mina = users.create_user("mina", "mina@example.com", "pw")
        cls.omar = users.create_user("omar", "omar@example.com", "pw")
        cls.soup = Recipe.objects.create(title="Soup", minutes=20, cook=cls.mina)
        cls.address = reverse("recipes:edit", args=[cls.soup.pk])

    def test_visitor_is_sent_to_login(self):
        response = self.client.get(self.address)
        self.assertRedirects(response, f"/accounts/login/?next={self.address}")

    def test_stranger_gets_404(self):
        self.client.force_login(self.omar)
        self.assertEqual(self.client.get(self.address).status_code, 404)

    def test_owner_can_change_the_title(self):
        self.client.force_login(self.mina)
        data = {"title": "Pea soup", "minutes": 20, "level": "easy", "intro": ""}
        response = self.client.post(self.address, data)
        self.assertRedirects(response, self.soup.get_absolute_url())
        self.soup.refresh_from_db()
        self.assertEqual(self.soup.title, "Pea soup")
```

`python manage.py test` creates a database named `test_...`, runs the migrations and then the tests, and deletes the database. `--keepdb` keeps it for the next run, and `--parallel` uses all processor cores.

- `setUpTestData` runs once per class, and `setUp` before each test. Use the first for data that no test destroys. It is much faster.
- `self.client` is a browser without a screen. `force_login` skips the password.
- After a POST, your Python object still has the old values. `refresh_from_db()` loads the new ones.

### Which class?

| Class | Database | Use |
|---|---|---|
| `SimpleTestCase` | forbidden | pure functions, forms without a model, URLs |
| `TestCase` | each test in a transaction, undone at the end | nearly everything |
| `TransactionTestCase` | tables emptied after each test, slow | real commits, locks |
| `LiveServerTestCase` | with a running server | a real browser |

`TestCase` never commits, so functions given to `on_commit` do not run. Catch them:

```python
with self.captureOnCommitCallbacks(execute=True):
    self.client.post("/orders/", {"recipe": 5})
self.assertEqual(len(mail.outbox), 1)
```

During tests, mails are not sent but collected in `django.core.mail.outbox`.

### Useful checks

- `assertContains(response, "Pea soup")` checks the status 200 and the text.
- `assertTemplateUsed(response, "recipes/detail.html")`
- `response.context["form"].errors` reads what the view gave to the template.
- `assertFormError(form, "minutes", "...")`
- `assertNumQueries(3)` guards against N+1.

The next program runs a small test by itself, so you can see the parts work:

```python
import django
from django.conf import settings
from django.http import HttpResponse
from django.test import SimpleTestCase
from django.test.runner import DiscoverRunner
from django.urls import path

settings.configure(ROOT_URLCONF="__main__", ALLOWED_HOSTS=["testserver"])
django.setup()


def double(request, number):
    return HttpResponse(str(number * 2))


urlpatterns = [path("double/<int:number>/", double)]


class DoubleTests(SimpleTestCase):
    def test_doubles(self):
        self.assertContains(self.client.get("/double/21/"), "42")

    def test_text_is_not_found(self):
        self.assertEqual(self.client.get("/double/abc/").status_code, 404)


suite = DiscoverRunner().test_loader.loadTestsFromTestCase(DoubleTests)
result = DiscoverRunner(verbosity=0).run_suite(suite)
print("ran", result.testsRun, "failed", len(result.failures))
```

Output:
```text
ran 2 failed 0
```

### Making objects

A test that needs an order needs a user, a recipe and a cook first. Write small helper functions, or use the package factory_boy, which fills in all fields that the test does not care about. Name in each test only the values that matter for it. Large files of **fixtures** in JSON break with every change of a model.

### Time and other services

Replace the clock with `mock.patch("django.utils.timezone.now", return_value=...)` or a package such as time-machine. Never call real services from a test. Replace the function that calls them, at the place where it is **used**, for example `mock.patch("orders.services.charge_card")`.

`override_settings(DEBUG=False)` changes a setting for a test or a class.

### pytest

Many teams use pytest with the plugin pytest-django: plain functions, plain `assert`, fixtures named `client`, `admin_client` and `django_assert_num_queries`. A test that needs the database has the mark `@pytest.mark.django_db`. Classes with `TestCase` run there unchanged, so you can move over slowly.

### APIs

DRF has `APITestCase` and `APIClient`. `self.client.force_authenticate(user)` signs in, `self.client.post(url, data, format="json")` sends JSON, and `response.data` is the Python data before it became JSON.

### What is worth a test?

Your rules: rights, calculations, states, borders. Not Django itself: you need no test that `CharField` stores text. If you have time for only one kind, test the pages from outside with the client. These tests find the most and break the least.

### Exercise

The view for `/recipes/` shows only published recipes, newest first. Which data do you create, and what do you check?

### Solution

Three recipes: one published yesterday, one published today, and one draft. Then `titles = [r.title for r in response.context["recipe_list"]]` must equal `["Today", "Yesterday"]`. This single comparison checks the filter and the order. Create the older one last, so that a view without any sorting, which would return them by id, fails. A second test with ten more recipes and `assertNumQueries` shows that the number of queries does not grow.

### Key points

- `TestCase` runs each test in a transaction and undoes it.
- `setUpTestData` for shared data, `force_login` for the user, `refresh_from_db` after changes.
- `on_commit` functions need `captureOnCommitCallbacks` in tests.
- Test from outside with the client, and include the callers who must be refused.

### Questions

Question: What is the difference between TestCase and TransactionTestCase?
Answer: TestCase wraps each test in a transaction that is rolled back, which is fast, but nothing is ever committed. TransactionTestCase really commits and empties the tables afterwards. You need it for locks and for behavior across several connections.

Question: A test posts a form successfully, but the object still has the old title. Why?
Answer: The view changed the row through another Python object. The object in the test keeps its old values. Call refresh_from_db() before you compare.

Question: How do you test that a mail is sent after an order?
Answer: Post the order inside captureOnCommitCallbacks with execute=True, because the mail is started in on_commit. Then look at django.core.mail.outbox, where the test runner collects mails, and check the receiver and the subject.

Question: Tests take ten minutes. What do you try first?
Answer: Move common data from setUp to setUpTestData, use SimpleTestCase where no database is needed, run with --parallel and --keepdb, and use a fast password hasher in the test settings, because creating users is slow on purpose.
