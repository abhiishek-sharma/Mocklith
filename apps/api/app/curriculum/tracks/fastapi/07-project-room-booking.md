---
title: Project, a room booking service
level: advanced
---

## Project part one: rules, tables and the service
You build a service in which employees book meeting rooms. It is small, but it has what real services have: a rule that two users can break at the same time, users who may only touch their own data, times in different zones, and tests. In this lesson you write the inside, and in the next one the HTTP part.

### What it must do

1. A signed-in user books a room for a time from 15 minutes to 8 hours.
2. Two bookings of one room never overlap. One may begin when the other ends.
3. A user sees and cancels only their own bookings.
4. All times are stored in UTC. A time without a zone is refused.

Write such a list before any code. Each point becomes at least one test.

```text
desk/
  app/
    main.py  router.py  auth.py  tokens.py  settings.py
    db.py  models.py  schemas.py  service.py
  tests/
    conftest.py  test_bookings.py
  migrations/
  Dockerfile
```

`db.py` holds the engine, `SessionLocal`, `Base` and `SessionDep`, as in the lesson about SQLAlchemy sessions, with the address read from the setting `DESK_DATABASE_URL`.

### Tables

```python
class Room(Base):
    __tablename__ = "rooms"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)
    seats: Mapped[int]


class Booking(Base):
    __tablename__ = "bookings"
    __table_args__ = (
        CheckConstraint("ends_at > starts_at", name="ends_after_start"),
        Index("ix_bookings_room_start", "room_id", "starts_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey("rooms.id"))
    user_id: Mapped[int]
    title: Mapped[str] = mapped_column(String(120))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
```

The check constraint is a last guard. Even a script that goes around the API cannot store an end before the start. The index helps the question that we ask most: which bookings does this room have around this time?

### Input and output

```python
UtcTime = Annotated[AwareDatetime, AfterValidator(lambda t: t.astimezone(UTC))]
Title = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]


class BookingIn(BaseModel):
    room_id: int
    title: Title
    starts_at: UtcTime
    ends_at: UtcTime

    @model_validator(mode="after")
    def check_times(self) -> Self:
        length = self.ends_at - self.starts_at
        if not timedelta(minutes=15) <= length <= timedelta(hours=8):
            raise ValueError("a booking lasts from 15 minutes to 8 hours")
        return self


class BookingOut(BaseModel):
    id: int
    room_id: int
    title: str
    starts_at: datetime
    ends_at: datetime
```

`AwareDatetime` refuses `2026-05-04T09:00:00`, because nobody knows which zone is meant, and `UtcTime` converts the rest. There is no `user_id` in the input. The user comes from the token, so nobody can book in another name.

### When do two bookings overlap?

Beginners write four conditions with many `or`. It is easier to ask when they do **not** overlap: one ends before the other begins. The opposite of that is one line.

```python
def overlap(a, b):
    return a[0] < b[1] and a[1] > b[0]


taken = (9, 10)
for wish in [(8, 9), (10, 11), (8, 11), (9.25, 9.75), (9.5, 10.5)]:
    print(wish, overlap(taken, wish))
```

Output:
```text
(8, 9) False
(10, 11) False
(8, 11) True
(9.25, 9.75) True
(9.5, 10.5) True
```

Because of `<` and not `<=`, a booking may begin exactly when the other ends.

### The service

The service knows the rules and nothing about HTTP. Its errors carry a status and a code, so that one handler can translate all of them.

```python
class BookingError(Exception):
    status = 400
    code = "booking_error"


class RoomNotFound(BookingError):
    status = 404
    code = "room_not_found"


class BookingNotFound(BookingError):
    status = 404
    code = "booking_not_found"


class RoomTaken(BookingError):
    status = 409
    code = "room_taken"


def book_room(session: Session, user_id: int, data: BookingIn) -> Booking:
    room = session.get(Room, data.room_id, with_for_update=True)
    if room is None:
        raise RoomNotFound
    clash = select(Booking.id).where(
        Booking.room_id == room.id,
        Booking.starts_at < data.ends_at,
        Booking.ends_at > data.starts_at,
    )
    if session.scalar(clash.limit(1)) is not None:
        raise RoomTaken
    booking = Booking(user_id=user_id, **data.model_dump())
    session.add(booking)
    session.commit()
    return booking
```

The most important word is `with_for_update`. Without it, two requests for the same room could both look, both find nothing and both insert. It locks the row of the **room**. The second request waits at this line until the first has committed. Then it looks and finds the booking. Requests for other rooms are not held up.

A unique constraint cannot express "no overlap". PostgreSQL has an **exclusion constraint** that can, and it would be an even stronger guard, since it also covers code that forgets the lock. SQLite has no row locks and ignores `with_for_update`, so this protection can only be tested on the real database.

```python
def cancel(session: Session, user_id: int, booking_id: int) -> None:
    booking = session.get(Booking, booking_id)
    if booking is None or booking.user_id != user_id:
        raise BookingNotFound
    session.delete(booking)
    session.commit()
```

A foreign booking and a missing one give the same error, so nobody learns which ids exist.

### Exercise

New rule: a user may hold at most 5 bookings that end in the future. Where does the check go, and how can two parallel requests break it?

### Solution

It belongs in `book_room`, as a query that counts the user's bookings with `ends_at > now`, and it raises a new `TooManyBookings` with the status 409. Two parallel requests for **different** rooms lock different rows, so both can count 4 and both insert, which gives 6. If the limit must be exact, lock something that both share, such as the row of the user. If one too many does no harm, leave it. Decide this on purpose, and write it down.

### Key points

- Write the rules as a list first. Each becomes a test.
- Two ranges overlap when each begins before the other ends.
- Lock a shared row before you look, or two requests can both find the room free.
- The owner comes from the token and never from the request body.

### Questions

Question: How do you prevent double bookings when two requests arrive together?
Answer: Lock a row that both need, here the room, with SELECT FOR UPDATE, then check for an overlap and insert in the same transaction. The second request waits and then sees the first booking. In PostgreSQL an exclusion constraint on room and time range is an even stronger guard.

Question: Why is there no user_id field in the input model?
Answer: The client could put any number there and book in the name of someone else. The identity comes from the checked token.

Question: Why does the API refuse times without a time zone?
Answer: 9:00 means different moments in different places. A guess would be wrong for some users. With an offset the time is exact, and the server can convert it to UTC and compare it safely.

Question: What does the check constraint add if the model already checks the times?
Answer: The model guards only the API. Scripts, migrations and bugs can write to the table too. The constraint holds for every writer.

## Project part two: endpoints, tests and shipping
The rules are done. Now the service gets its HTTP side, tests that prove the four rules, and a way to production.

### Who is calling?

```python
bearer = HTTPBearer(auto_error=False)
Credentials = Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]


def current_user_id(credentials: Credentials) -> int:
    user_id = read_token(credentials.credentials) if credentials else None
    if user_id is None:
        raise HTTPException(
            401, "Please sign in", headers={"WWW-Authenticate": "Bearer"}
        )
    return user_id


UserId = Annotated[int, Depends(current_user_id)]
```

The company's login service issues the tokens, and we only check them. `HTTPBearer` reads the header `Authorization: Bearer ...` and adds the login button to the docs. `auto_error=False` lets us give our own answer. The check lives in its own file, so it can change without touching the rest:

```python
def read_token(token: str) -> int | None:
    secret = get_settings().token_secret.get_secret_value()
    options = {"require": ["exp", "sub"]}
    try:
        claims = jwt.decode(token, secret, algorithms=["HS256"], options=options)
        return int(claims["sub"])
    except (jwt.InvalidTokenError, ValueError):
        return None
```

`require` refuses a token without an end time, which would be valid forever.

### Endpoints

```python
router = APIRouter(prefix="/bookings", tags=["bookings"])


@router.post("", status_code=201, response_model=BookingOut)
def create(data: BookingIn, user: UserId, session: SessionDep, response: Response):
    booking = service.book_room(session, user, data)
    response.headers["Location"] = f"/bookings/{booking.id}"
    return booking


@router.get("", response_model=list[BookingOut])
def list_mine(
    user: UserId,
    session: SessionDep,
    after: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
):
    query = select(Booking).where(Booking.user_id == user, Booking.id > after)
    return session.scalars(query.order_by(Booking.id).limit(limit)).all()


@router.delete("/{booking_id}", status_code=204)
def cancel(booking_id: int, user: UserId, session: SessionDep) -> None:
    service.cancel(session, user, booking_id)
```

Each endpoint is short: read the input, call the service, form the answer. They are `def`, because the session blocks. The list uses a cursor, `after`, and it filters by the user inside the query.

### The app

```python
app = FastAPI(title="Room booking")
app.include_router(router)


@app.exception_handler(BookingError)
async def booking_error(request: Request, exc: BookingError) -> JSONResponse:
    return JSONResponse({"code": exc.code}, status_code=exc.status)


@app.get("/health/live", include_in_schema=False)
def live():
    return {"status": "ok"}


@app.get("/health/ready", include_in_schema=False)
def ready(session: SessionDep):
    session.execute(text("SELECT 1"))
    return {"status": "ok"}
```

A new error class needs no new handler, since the handler catches all subclasses of `BookingError`.

### Tests

The fixtures `session` and `client` follow the lesson on testing: a new SQLite database in memory with one room, and overrides for the session and for the user, who is number 7. Then the first two rules fit into one table:

```python
def booking(start, end, room=1):
    day = "2026-05-04T"
    return {
        "room_id": room,
        "title": "Planning",
        "starts_at": f"{day}{start}:00Z",
        "ends_at": f"{day}{end}:00Z",
    }


@pytest.mark.parametrize(
    ("start", "end", "status"),
    [
        ("08:00", "09:00", 201),
        ("10:00", "11:00", 201),
        ("08:30", "09:30", 409),
        ("09:15", "09:45", 409),
        ("08:00", "11:00", 409),
        ("09:30", "09:00", 422),
    ],
)
def test_second_booking(client, start, end, status):
    first = client.post("/bookings", json=booking("09:00", "10:00"))
    second = client.post("/bookings", json=booking(start, end))
    assert (first.status_code, second.status_code) == (201, status)
```

And the third rule:

```python
def test_only_the_owner_can_cancel(client):
    first = client.post("/bookings", json=booking("09:00", "10:00"))
    place = first.headers["Location"]
    app.dependency_overrides[current_user_id] = lambda: 8
    assert client.get("/bookings").json() == []
    assert client.delete(place).status_code == 404
    app.dependency_overrides[current_user_id] = lambda: 7
    assert client.delete(place).status_code == 204


def test_login_is_needed(client):
    del app.dependency_overrides[current_user_id]
    assert client.get("/bookings").status_code == 401
```

One test is missing on purpose: two bookings at the same moment. It needs PostgreSQL and two threads that start together. Run ten rounds in which both ask for the same time, and check that exactly one gets 201 each time. Remove `with_for_update` once and see the test fail. A test that has never failed proves little.

### Ship it

1. `alembic revision --autogenerate -m "rooms and bookings"`. Read the file, and commit it.
2. The build runs the linter, the type checker and the tests, with a PostgreSQL container for the test of the lock.
3. Build the image as in the deployment lesson, and give it the version of the commit as its tag.
4. The deployment runs `alembic upgrade head` once, and then starts the new containers. They get requests when `/health/ready` answers 200.
5. Watch the number of 409 and 5xx answers and the slowest requests after the release.

### Make it better

These are good next steps, and good talking points in an interview: moving a booking with PATCH, rooms that need approval, repeating bookings, a reminder through a queue, a list of free rooms for a time, and a limit of requests per user.

### Exercise

Add `GET /rooms/free?starts_at=...&ends_at=...`, which lists the rooms with no booking in that time. Write the query.

### Solution

```python
@router.get("/free", response_model=list[RoomOut])
def free_rooms(
    starts_at: UtcTime, ends_at: UtcTime, user: UserId, session: SessionDep
):
    clash = select(Booking.id).where(
        Booking.room_id == Room.id,
        Booking.starts_at < ends_at,
        Booking.ends_at > starts_at,
    )
    query = select(Room).where(~clash.exists()).order_by(Room.name)
    return session.scalars(query).all()
```

The rule for an overlap is the same as in the service, here inside `NOT EXISTS`. The answer is only a hint. Someone else may take the room a second later, so `book_room` must check again.

### Key points

- Endpoints read input, call the service and form the answer, nothing more.
- One exception handler for a base class covers all business errors.
- A table of cases tests the borders of the time rule.
- Test locks on the real database, and see the test fail once without the lock.

### Questions

Question: Why are the endpoints of this project def and not async def?
Answer: They use a normal SQLAlchemy session, which blocks. In an async function each query would stop the event loop. As def functions they run in the thread pool, which is safe.

Question: How do you test that two parallel requests cannot both book a room?
Answer: With the real database product, two threads and a barrier, so that both start together. Repeat it several times and check that exactly one succeeds. Remove the lock once to see that the test can fail.

Question: A list of free rooms was shown, but booking gives 409. Is that a bug?
Answer: No. Time passes between the list and the booking, and someone else was faster. The list is a hint, and the check with the lock decides. The client should show a message and load the list again.
