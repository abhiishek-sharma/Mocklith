---
title: Project, a help desk
level: advanced
---

## Help desk part one: models and services
You build a help desk. Customers open tickets, agents answer them. It is small enough for a weekend, and it contains what interviews ask about: rights per object, two people who act at once, work after the commit, and tests.

### Rules first

1. A customer opens a ticket with a subject and a first message, and sees only their own tickets.
2. An agent sees all tickets and can take one that nobody has. Two agents can never get the same one.
3. Both write messages. An agent can mark the ticket as solved. If the customer writes again, it is open again.
4. The customer gets a mail for each answer.

Two apps are enough: `accounts` with the user model, and `tickets` with everything else. Set `AUTH_USER_MODEL = "accounts.User"` before the first migration.

### Models

```python
class TicketQuerySet(models.QuerySet):
    def visible_to(self, user):
        if user.has_perm("tickets.handle_ticket"):
            return self
        return self.filter(customer=user)

    def waiting(self):
        return self.filter(status=Ticket.Status.OPEN, agent=None)
```

`visible_to` is rule 1 in code. Every page will start from it. The ticket itself uses this QuerySet as its manager:

```python
class Ticket(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "Open"
        TAKEN = "taken", "In progress"
        SOLVED = "solved", "Solved"

    subject = models.CharField(max_length=120)
    status = models.CharField(
        max_length=10, choices=Status, default=Status.OPEN, editable=False
    )
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="tickets"
    )
    agent = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="handled_tickets",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    objects = TicketQuerySet.as_manager()

    class Meta:
        ordering = ["-created_at", "-pk"]
        permissions = [("handle_ticket", "Can work on tickets of customers")]
        indexes = [
            models.Index(fields=["status", "-created_at"], name="ticket_queue")
        ]

    def __str__(self):
        return f"#{self.pk} {self.subject}"

    def get_absolute_url(self):
        return reverse("tickets:detail", args=[self.pk])
```

```python
class Message(models.Model):
    ticket = models.ForeignKey(
        Ticket, on_delete=models.CASCADE, related_name="messages"
    )
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    text = models.TextField(max_length=5000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "pk"]
```

Look at the decisions.

- `editable=False` keeps the status out of all forms. It changes only through the services below.
- When an agent leaves the company, the tickets stay (`SET_NULL`). A customer with tickets cannot be deleted (`PROTECT`). Ask the company whether this fits its duty to delete personal data. Often the account is made anonymous instead.
- The first message is not a field of the ticket. It is an ordinary message, so the page needs only one loop.
- The permission `handle_ticket` is given to a group "Agents". No code asks for the name of the group.

### Services

```python
class TicketError(Exception):
    pass


@transaction.atomic
def open_ticket(customer, subject, text):
    ticket = Ticket.objects.create(customer=customer, subject=subject)
    Message.objects.create(ticket=ticket, author=customer, text=text)
    return ticket


def take_ticket(agent, ticket_id):
    changed = Ticket.objects.waiting().filter(pk=ticket_id).update(
        agent=agent, status=Ticket.Status.TAKEN
    )
    if not changed:
        raise TicketError("Somebody else has taken this ticket")
```

`open_ticket` writes two rows. Without `atomic`, a failure in between would leave a ticket without a message.

`take_ticket` is rule 2. The usual version loads the ticket, looks at `agent is None`, and saves. Two agents who click in the same second would both pass. Here, the condition and the change are **one** UPDATE statement. The database lets one of them win, and the other changes 0 rows.

```python
@transaction.atomic
def add_message(author, ticket_id, text, solve=False):
    ticket = Ticket.objects.select_for_update().get(pk=ticket_id)
    message = Message.objects.create(ticket=ticket, author=author, text=text)
    if author == ticket.customer:
        if ticket.status == Ticket.Status.SOLVED:
            has_agent = ticket.agent_id is not None
            ticket.status = Ticket.Status.TAKEN if has_agent else Ticket.Status.OPEN
    else:
        if solve:
            ticket.status = Ticket.Status.SOLVED
        transaction.on_commit(lambda: notify_customer.enqueue(message.pk))
    ticket.save(update_fields=["status"])
    return message
```

The new status depends on the old one, so the row is locked first. If an agent solves the ticket while the customer writes, the two actions run one after the other, and the result is one of the two correct ones.

The parameter `solve` has an effect only for agents. Even if a customer sends it, the `if` on the author protects the rule. The form will hide it too, but the form is not the guard.

### The mail

```python
@task()
def notify_customer(message_id):
    message = Message.objects.select_related("ticket__customer").get(pk=message_id)
    ticket = message.ticket
    send_mail(
        subject=f"New answer: {ticket}",
        message=message.text,
        from_email=None,
        recipient_list=[ticket.customer.email],
    )
```

It gets an id, loads the present state and sends. `from_email=None` uses `DEFAULT_FROM_EMAIL`. The task starts only after the commit, so there is never a mail about an answer that was not stored.

### Exercise

New rule: an agent may hold at most ten tickets in progress. Extend `take_ticket`. Must it be exact?

### Solution

Count before the update: `if Ticket.objects.filter(agent=agent, status="taken").count() >= 10: raise TicketError(...)`. This is not exact. If the same agent clicks two tickets in two windows at once, both counts give 9, and the agent holds 11. For a limit that only keeps work balanced, this is fine. If it must be exact, lock the row of the agent first with `User.objects.select_for_update().get(pk=agent.pk)` inside `atomic`, then count, then update. Then two actions of the same agent run one after the other.

### Key points

- Write the rules down, and give each one a place in the code.
- One conditional `update` decides who gets a ticket, without a lock in Python.
- Lock the row when the new state depends on the old one.
- Mails start with `on_commit`, and the task gets only an id.

### Questions

Question: How do you make sure that two agents cannot take the same ticket?
Answer: One UPDATE with the condition that the ticket has no agent. The database runs the two statements one after the other, so the second changes no row. The return value of update tells which one lost.

Question: Why is the status not editable in forms?
Answer: Status changes have rules and side effects, such as a mail. If a form or the admin could set it freely, those would be skipped. Only the service functions change it.

Question: Why does add_message lock the ticket?
Answer: It reads the status and writes a new one that depends on it. Without the lock, a parallel change could be overwritten with a value that was calculated from the old state.

## Help desk part two: pages, tests and release
The rules live in the services. The views now only translate between HTTP and these functions.

### Forms and views

```python
class NewTicketForm(forms.Form):
    subject = forms.CharField(max_length=120)
    text = forms.CharField(max_length=5000, widget=forms.Textarea)


class MessageForm(forms.Form):
    text = forms.CharField(max_length=5000, widget=forms.Textarea)
    solve = forms.BooleanField(required=False, label="This solves the ticket")

    def __init__(self, *args, is_agent, **kwargs):
        super().__init__(*args, **kwargs)
        if not is_agent:
            del self.fields["solve"]
```

These are plain forms and not model forms, because the services create the objects. A field that is removed from the form cannot get into `cleaned_data`, whatever the browser sends.

```python
class TicketList(LoginRequiredMixin, ListView):
    paginate_by = 25

    def get_queryset(self):
        tickets = Ticket.objects.visible_to(self.request.user)
        if self.request.GET.get("show") == "waiting":
            tickets = tickets.waiting()
        return tickets.select_related("customer", "agent")


@login_required
def ticket_detail(request, pk):
    visible = Ticket.objects.visible_to(request.user)
    ticket = get_object_or_404(visible.select_related("customer", "agent"), pk=pk)
    is_agent = request.user.has_perm("tickets.handle_ticket")
    form = MessageForm(request.POST or None, is_agent=is_agent)
    if form.is_valid():
        services.add_message(request.user, ticket.pk, **form.cleaned_data)
        return redirect(ticket)
    context = {
        "ticket": ticket,
        "thread": ticket.messages.select_related("author"),
        "form": form,
        "is_agent": is_agent,
    }
    return render(request, "tickets/ticket_detail.html", context)


@require_POST
@permission_required("tickets.handle_ticket", raise_exception=True)
def ticket_take(request, pk):
    try:
        services.take_ticket(request.user, pk)
    except services.TicketError as error:
        messages.error(request, str(error))
    return redirect("tickets:detail", pk=pk)
```

The list is a standard page, so it is a class. The detail page shows a ticket and accepts a message, and a function tells this story better. The variable is called `thread` and not `messages`, since that name belongs to the messages framework in every template.

An agent who loses the race sees a sentence and the ticket with its new owner, not an error page.

### The template

```html
{% extends "base.html" %}

{% block content %}
  <h1>{{ ticket }}</h1>
  <p>{{ ticket.get_status_display }}, {{ ticket.agent|default:"nobody yet" }}</p>
  {% if is_agent and not ticket.agent %}
    <form method="post" action="{% url 'tickets:take' ticket.pk %}">
      {% csrf_token %}<button>Take this ticket</button>
    </form>
  {% endif %}
  {% for message in thread %}
    <article>
      <h2>{{ message.author }}, {{ message.created_at|date:"j M Y H:i" }}</h2>
      {{ message.text|linebreaks }}
    </article>
  {% endfor %}
  <form method="post">{% csrf_token %}{{ form.as_div }}<button>Send</button></form>
{% endblock %}
```

`linebreaks` makes paragraphs from empty lines and escapes the text first, so a script in a message is only shown.

### Tests that follow the rules

```python
class TicketTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.mina = users.create_user("mina", "mina@example.com")
        cls.omar = users.create_user("omar", "omar@example.com")
        cls.ada = users.create_user("ada", "ada@example.com")
        right = Permission.objects.get(codename="handle_ticket")
        cls.ada.user_permissions.add(right)
        cls.ticket = services.open_ticket(cls.mina, "No heating", "It is cold")

    def test_who_sees_the_ticket(self):
        address = self.ticket.get_absolute_url()
        self.assertEqual(self.client.get(address).status_code, 302)
        for user, status in [(self.omar, 404), (self.mina, 200), (self.ada, 200)]:
            with self.subTest(user=user.username):
                self.client.force_login(user)
                self.assertEqual(self.client.get(address).status_code, status)

    def test_only_one_agent_gets_it(self):
        services.take_ticket(self.ada, self.ticket.pk)
        with self.assertRaises(services.TicketError):
            services.take_ticket(self.omar, self.ticket.pk)

    def test_answer_solves_and_sends_mail(self):
        self.client.force_login(self.ada)
        data = {"text": "Fixed", "solve": "on"}
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post(self.ticket.get_absolute_url(), data)
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.status, Ticket.Status.SOLVED)
        self.assertEqual(mail.outbox[0].to, ["mina@example.com"])

    def test_customer_cannot_solve_but_reopens(self):
        services.add_message(self.ada, self.ticket.pk, "Fixed", solve=True)
        self.client.force_login(self.mina)
        data = {"text": "Still cold", "solve": "on"}
        self.client.post(self.ticket.get_absolute_url(), data)
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.status, Ticket.Status.OPEN)
```

Each rule from the first page has a test. The last one also sends the forbidden field, as an attacker would. Add one more that creates ten tickets and guards the list with `assertNumQueries(6)`: the session, the user, two for permissions, one count and one for the tickets.

### Admin and release

Register `Ticket` with `readonly_fields = ["status"]`, `list_select_related`, `search_fields` and an inline for messages. The staff can look things up, while the rules stay in the services.

Then go through the lessons on security and deployment: settings from the environment, `check --deploy`, PostgreSQL, a worker for the tasks, static files, one `migrate` per release. For the first real users, create the group "Agents" in a data migration, so every installation has it.

### Next steps

- Attachments, in private storage, checked by a view.
- An API with DRF for a phone app. `get_queryset` returns `Ticket.objects.visible_to(self.request.user)`, and `perform_create` calls `open_ticket`. The rules need not be written again.
- Internal notes that customers must never see. Think of every door: the page, the mail, the API and the search.
- A report: the median time until the first answer, with a `Subquery`.

### Exercise

You add internal notes as `Message.is_internal`. Which places must change so that no note ever reaches a customer?

### Solution

The thread on the page, the mail task, the API, exports, the search, and the admin if customers could enter it. Instead of six filters, write one method `MessageQuerySet.visible_to(user)` that leaves out internal ones for people without the permission, and use it everywhere. In `add_message`, a note must not send a mail and must not change the status. Add a test that writes a note with a special word, and then checks as the customer that the word appears in no page and in no mail.

### Key points

- Views read input, call a service and choose the response.
- Every page starts from the QuerySet of visible objects.
- Tests follow the list of rules, and also send what is forbidden.
- With rules in services and QuerySets, an API or a command can reuse them.

### Questions

Question: Why does the project use service functions instead of putting the logic into the views?
Answer: The same rules are needed by pages, an API, commands and tests. In functions they stand once and can be tested without HTTP. The views stay short and only translate.

Question: How would you add a REST API to this project without repeating rules?
Answer: The viewset takes its objects from Ticket.objects.visible_to(user), and its write actions call the same services. Serializers only describe the input and output.

Question: The test for the mail needs captureOnCommitCallbacks. Why?
Answer: TestCase wraps each test in a transaction that is never committed, so on_commit functions would never run. The helper collects them and runs them at the end of the block.
