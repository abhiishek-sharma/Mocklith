---
title: Data and system services
level: intermediate
---

## Call a web API
Most apps talk to a server with HTTP and JSON. On Android, the network must not be used on the main thread; the system throws a `NetworkOnMainThreadException`. With a good library and coroutines, you get a suspend function and need not think about threads.

### Retrofit, OkHttp and serialization

**OkHttp** sends requests. **Retrofit** sits on top and turns an interface into real calls. **kotlinx.serialization** turns JSON into Kotlin objects. The manifest needs the permission `INTERNET`, which the user is not asked for.

```kotlin
@Serializable
data class ParcelDto(
    val id: String,
    val sender: String,
    @SerialName("eta_day") val day: String? = null,
)

@Serializable
data class NewParcel(val code: String)

interface ParcelApi {
    @GET("parcels")
    suspend fun parcels(@Query("page") page: Int = 1): List<ParcelDto>

    @GET("parcels/{id}")
    suspend fun parcel(@Path("id") id: String): ParcelDto

    @POST("parcels")
    suspend fun add(@Body parcel: NewParcel): ParcelDto
}
```

`@Path` fills a part of the address, `@Query` adds `?page=1`, and `@Body` sends an object as JSON. `DTO` means data transfer object, the type that matches the server. A field that the server may leave out needs a default value, or decoding fails.

```kotlin
val json = Json { ignoreUnknownKeys = true }

val client = OkHttpClient.Builder()
    .connectTimeout(10, TimeUnit.SECONDS)
    .readTimeout(20, TimeUnit.SECONDS)
    .addInterceptor { chain ->
        val request = chain.request().newBuilder()
            .header("Accept-Language", Locale.getDefault().toLanguageTag())
            .build()
        chain.proceed(request)
    }
    .build()

val api: ParcelApi = Retrofit.Builder()
    .baseUrl("https://api.example.com/v1/")
    .client(client)
    .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
    .build()
    .create(ParcelApi::class.java)
```

- `ignoreUnknownKeys` keeps old apps working when the server adds a field. Users do not update at once, so an app must accept answers that are newer than itself.
- An **interceptor** sees every request and answer. It is the place for headers and logs. Never log tokens or full bodies in a released app.
- `baseUrl` must end with a slash.
- Create the client once. It holds a pool of connections.

**Ktor Client** is another good library. It works in multiplatform projects too.

### What can go wrong

| Problem | What you get |
|---|---|
| no connection, timeout | `IOException` |
| the server answers 4xx or 5xx | `HttpException` with a `code()` |
| JSON does not fit the type | `SerializationException` |
| the user leaves the screen | `CancellationException`, let it pass |

Turn these into types of your app in one place.

```kotlin
sealed interface DataError {
    data object Offline : DataError
    data object SignedOut : DataError
    data object Server : DataError
}

fun Throwable.toDataError(): DataError = when (this) {
    is HttpException if code() == 401 -> DataError.SignedOut
    is HttpException, is SerializationException -> DataError.Server
    is IOException -> DataError.Offline
    else -> throw this
}
```

The guard with `if` needs Kotlin 2.2 or newer. Unknown exceptions are thrown on, so bugs and cancellation are not hidden. The screen then chooses a text for each case: "You are offline" helps the user more than "Error".

Do not ask the system if the phone is online before each request. The answer can be wrong a moment later. Send the request and handle the failure. Use `ConnectivityManager` only to show a hint or to try again when the network returns.

### Repeat with care

A request may fail for a moment, so trying again helps. Wait longer each time, for example 1, 2 and 4 seconds with a small random part, and stop after a few attempts. Repeat only requests that are safe to repeat. A `GET` changes nothing. A `POST` that creates an order may have arrived even though the answer was lost. Send a unique key with it, so the server can recognize the second one.

### Sign-in tokens

After sign-in, the server gives a short-lived access token and often a refresh token. An interceptor adds the access token to each request. When the server answers 401, OkHttp calls an `Authenticator`, which can get a new token and return the request to send again. Make sure that ten requests that fail at once cause only one refresh, for example with a lock, and give up after one try. The security lesson covers where to store tokens.

### Exercise

Write a function `safeCall` that runs a suspend block and returns `Outcome.Success` or `Outcome.Failure` with a `DataError`. Cancellation must not be caught.

### Solution

```kotlin
sealed interface Outcome<out T> {
    data class Success<T>(val value: T) : Outcome<T>
    data class Failure(val error: DataError) : Outcome<Nothing>
}

suspend fun <T> safeCall(block: suspend () -> T): Outcome<T> =
    try {
        Outcome.Success(block())
    } catch (e: IOException) {
        Outcome.Failure(e.toDataError())
    } catch (e: HttpException) {
        Outcome.Failure(e.toDataError())
    } catch (e: SerializationException) {
        Outcome.Failure(e.toDataError())
    }
```

Only the three expected kinds are caught. A `CancellationException` belongs to none of them, so it passes through, and the coroutine stops as it should.

### Key points

- Retrofit turns an interface into HTTP calls, and suspend functions keep the main thread free.
- Set `ignoreUnknownKeys` and defaults, because old apps meet new servers.
- Turn exceptions into a small set of app errors in one place, and let cancellation pass.
- Do not check for a connection first; handle the failure.
- Repeat only requests that are safe to repeat, with growing pauses.

### Questions

Question: How do you handle errors from the network in a clean way?
Answer: The data layer catches the expected exceptions, such as IOException, HttpException and SerializationException, and turns them into a sealed type of the app. The view model maps each case to a state of the screen. Cancellation and unknown exceptions are not swallowed.

Question: Why is checking the connection before a request not enough?
Answer: The network can fail between the check and the request, and a connected Wi-Fi may have no internet. The request can fail in any case, so that must be handled, and then the check adds nothing.

Question: What does an OkHttp interceptor do?
Answer: It sits between your code and the network and can read or change each request and response. Typical uses are adding headers and logging. An Authenticator is a related part that runs only after a 401 answer.

Question: The server adds a new field and old apps crash. What was missing?
Answer: The JSON parser was strict. With ignoreUnknownKeys, unknown fields are skipped. Fields that may be missing also need a default value in the class.

## Store data with Room
A phone is often offline, and loading everything again at each start is slow. **SQLite** is a database inside Android. **Room** is the library that makes it pleasant: you write SQL, and Room checks it while the app is built and turns rows into objects.

### Three parts

An **entity** is a table, a **DAO** (data access object) holds the queries, and the database class joins them.

```kotlin
@Entity(tableName = "parcels", indices = [Index("day")])
data class ParcelEntity(
    @PrimaryKey val id: String,
    val sender: String,
    val day: String?,
    @ColumnInfo(defaultValue = "0") val archived: Boolean = false,
)

@Dao
interface ParcelDao {
    @Query("SELECT * FROM parcels WHERE archived = 0 ORDER BY day")
    fun observeAll(): Flow<List<ParcelEntity>>

    @Query("SELECT * FROM parcels WHERE sender LIKE '%' || :text || '%'")
    suspend fun search(text: String): List<ParcelEntity>

    @Upsert
    suspend fun upsertAll(parcels: List<ParcelEntity>)

    @Query("UPDATE parcels SET archived = 1 WHERE id = :id")
    suspend fun archive(id: String): Int

    @Query("DELETE FROM parcels")
    suspend fun clear()

    @Transaction
    suspend fun replaceAll(parcels: List<ParcelEntity>) {
        clear()
        upsertAll(parcels)
    }
}

@Database(entities = [ParcelEntity::class], version = 1)
abstract class AppDatabase : RoomDatabase() {
    abstract fun parcelDao(): ParcelDao
}
```

- `:text` is a **bound parameter**. Room passes the value apart from the SQL, so input cannot change the query.
- `@Upsert` inserts a row or updates it if the key exists.
- `archive` returns the number of changed rows.
- If a column name in the SQL is wrong, the build fails. This is the greatest benefit of Room.

Create the database once, as in the lesson on dependency injection. Room refuses queries on the main thread. Suspend functions and flows already run on a background thread.

### Observe changes

A query that returns a `Flow` sends the result at once and again after each change of its tables. The screen then updates by itself after a refresh, a delete or a sync in the background. Room looks at tables, not at rows, so the query also runs when an unrelated row changes. `distinctUntilChanged` drops equal results.

### Transactions

`@Transaction` makes several statements one unit: all of them happen or none. Without it, `replaceAll` could stop between `clear` and `upsertAll`, and the list would be empty. A collector would also see the empty list for a moment, and the screen would flicker.

### Relations

SQLite stores rows, not nested objects. Room can fill a nested object from two tables.

```kotlin
@Entity(
    tableName = "events",
    foreignKeys = [ForeignKey(
        entity = ParcelEntity::class,
        parentColumns = ["id"],
        childColumns = ["parcelId"],
        onDelete = ForeignKey.CASCADE,
    )],
    indices = [Index("parcelId")],
)
data class EventEntity(
    @PrimaryKey(autoGenerate = true) val eventId: Long = 0,
    val parcelId: String,
    val text: String,
)

data class ParcelWithEvents(
    @Embedded val parcel: ParcelEntity,
    @Relation(parentColumn = "id", entityColumn = "parcelId")
    val events: List<EventEntity>,
)
```

A DAO function with `@Transaction` and `@Query("SELECT * FROM parcels WHERE id = :id")` can return `ParcelWithEvents`. Room runs a second query for the events. `CASCADE` deletes the events with their parcel. Watch out: replacing a parcel with `REPLACE` deletes the old row first, and the cascade then deletes its events. `@Upsert` does not have this problem.

For a type that SQLite does not know, such as a date, write two functions with `@TypeConverter` and list the class in `@TypeConverters`.

### Migrations

Users have old databases on their phones. When you change an entity, raise `version` and tell Room how to get from the old form to the new one. If you forget, the app crashes at the start of the updated version.

```kotlin
val MIGRATION_1_2 = object : Migration(1, 2) {
    override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL("ALTER TABLE parcels ADD COLUMN note TEXT NOT NULL DEFAULT ''")
    }
}
```

Pass it with `.addMigrations(MIGRATION_1_2)`. For simple changes, `autoMigrations = [AutoMigration(from = 1, to = 2)]` lets Room write it. This needs the exported schema files, so set a schema folder in the build and keep the files in version control. They also let you test a migration with `MigrationTestHelper`. `fallbackToDestructiveMigration` deletes all data instead. It is fine only for a cache that can be loaded again.

### Exercise

Users want to mark parcels as favorites. List the steps from the entity to the released app.

### Solution

1. Add `@ColumnInfo(defaultValue = "0") val favorite: Boolean = false` to the entity.
2. Raise the version from 1 to 2.
3. Add an auto migration or `ALTER TABLE parcels ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0`.
4. Add the queries to the DAO: `UPDATE parcels SET favorite = :value WHERE id = :id`.
5. Test the migration from version 1 with old rows, then install the old app with data and update it.

SQLite has no boolean type, so Room stores 0 and 1. The default is needed because old rows have no value for the new column. Also check `refresh`: if it replaces all rows with data from the server, the favorites are lost. Keep them in their own table or join them before writing.

### Key points

- Entities are tables, DAOs hold queries, and Room checks the SQL during the build.
- A `Flow` query sends a new result after every change to its tables.
- Use a transaction when several changes belong together.
- Raise the version and give a migration for each change of the schema, and test it.

### Questions

Question: What does Room add to plain SQLite?
Answer: It checks queries during the build, turns rows into objects, offers suspend functions and flows, watches tables for changes and organizes migrations. The database below is still SQLite.

Question: What happens if you change an entity but not the version?
Answer: Room compares a fingerprint of the schema with the one in the database file and throws an exception when they differ. You must raise the version and provide a migration.

Question: Why use a transaction for replacing all rows of a table?
Answer: If the app stops after the delete, the table stays empty without it. With a transaction, both steps count or neither. Observers also never see the empty state in between.

Question: Why did child rows disappear when a parent row was inserted with the REPLACE strategy?
Answer: REPLACE deletes the old parent row and inserts a new one. With a foreign key and cascade, the delete also removes the children. Use Upsert, which updates the existing row.

## Preferences, files and offline first apps
Not all data needs a database. This lesson shows the simple stores and then joins the pieces to an app that works without a connection.

### Which store for what

| Data | Store |
|---|---|
| a few settings, such as the theme | DataStore |
| lists, searches, relations | Room |
| pictures and documents of the app | files in `context.filesDir` |
| things that can be loaded again | files in `context.cacheDir` |
| files that the user wants to keep and share | the document picker or `MediaStore` |
| tokens and keys | encrypted, with a key from the Keystore |

Files in `filesDir` belong to the app alone and are deleted with it. The system may empty `cacheDir` when space is low. Files that should survive must go where the user chooses.

### DataStore

**DataStore** keeps small settings. It replaces the older `SharedPreferences`, which can block the main thread and hides errors when writing.

```kotlin
private val Context.dataStore by preferencesDataStore(name = "settings")

class SettingsStore(private val context: Context) {
    private val wifiOnly = booleanPreferencesKey("wifi_only")

    val wifiOnlyFlow: Flow<Boolean> =
        context.dataStore.data.map { it[wifiOnly] ?: false }

    suspend fun setWifiOnly(value: Boolean) {
        context.dataStore.edit { it[wifiOnly] = value }
    }
}
```

Reading is a flow, and writing is a suspend function that runs as one step. Create one DataStore for each file, at the top level of a file. Two of them for one file throw an exception. For structured settings, a typed DataStore stores a whole object with a serializer.

### Offline first

In an **offline first** app, the screen reads only from the local database. The network fills the database. The user sees data at once, and the app works in a tunnel.

```text
screen <- view model <- repository <- Room  <- sync <- server
```

```kotlin
class OfflineParcelRepository(
    private val api: ParcelApi,
    private val dao: ParcelDao,
) {
    val parcels: Flow<List<Parcel>> =
        dao.observeAll().map { rows -> rows.map { it.toParcel() } }

    suspend fun refresh(): Outcome<Unit> = safeCall {
        val fresh = api.parcels()
        dao.replaceAll(fresh.map { it.toEntity() })
    }
}
```

`refresh` returns only whether it worked. The new data reaches the screen through the flow. If it fails, the old list stays visible with a small hint. An empty screen with an error should appear only if there has never been any data.

### Changes made offline

Reading offline is easy. Writing is harder. A common design has these parts.

1. Save the change in the local table at once, and mark the row as not yet sent. The user sees it immediately.
2. A background job sends the marked rows when there is a network. The next lessons show WorkManager for this.
3. Each change has a unique id, made on the phone, so the server can ignore one that arrives twice.
4. When the server accepts it, remove the mark.

If two devices change the same item, you have a **conflict**. The simplest rule is that the last write wins, and one change is lost. A better way is a version number: the server refuses a change based on an old version, and the app loads the new one and asks the user or joins the fields. Choose the rule with the people who know the business.

### Long lists in pages

A list with 50,000 items should not be loaded at once. **Paging** is a Jetpack library that loads more pages while the user scrolls.

```kotlin
class ArchivePagingSource(
    private val api: ParcelApi,
) : PagingSource<Int, ParcelDto>() {
    override suspend fun load(params: LoadParams<Int>): LoadResult<Int, ParcelDto> {
        val page = params.key ?: 1
        return try {
            val items = api.parcels(page)
            LoadResult.Page(
                data = items,
                prevKey = if (page == 1) null else page - 1,
                nextKey = if (items.isEmpty()) null else page + 1,
            )
        } catch (e: IOException) {
            LoadResult.Error(e)
        }
    }

    override fun getRefreshKey(state: PagingState<Int, ParcelDto>): Int? = null
}
```

A `Pager(PagingConfig(pageSize = 30)) { ArchivePagingSource(api) }.flow` gives the data. Add `cachedIn(viewModelScope)`, so that a rotation does not load again. The screen uses `collectAsLazyPagingItems()`. Room can create a paging source for a query by itself. For a few hundred rows you need no paging.

### Exercise

A note app saves with `api.save(note)` and shows a spinner until the answer comes. Users in trains lose notes. Redesign the save step.

### Solution

Write the note to Room first, with `pending = true` and an id made with `UUID.randomUUID()`. The screen closes at once, because the note is safe on the phone. Then start a background job with the condition "network available". It reads all pending notes, sends them with their ids and clears the mark. The list shows a small cloud icon for pending notes. The server uses the id to recognize a note that it already has, so sending twice does no harm.

### Key points

- DataStore for settings, Room for lists, files for documents, and the user's own folders for what should survive.
- Offline first means that the screen reads only the database, and the network fills it.
- Save changes locally, mark them and send them later with a unique id.
- Decide on a rule for conflicts before you build the sync.
- Paging loads long lists step by step.

### Questions

Question: What does offline first mean?
Answer: The local database is the source that the screen reads. Requests only update the database, and the screen changes through the observed query. So the app shows data at once and keeps working without a connection.

Question: Why does DataStore replace SharedPreferences?
Answer: SharedPreferences can block the main thread on the first read and when pending writes are finished, and it reports no errors. DataStore reads through a flow, writes with a suspend function as one step, and passes errors on.

Question: How do you make a change that was created offline safe to send twice?
Answer: Give it a unique id on the device. If the answer to the first try got lost, the server sees the same id again and does not create a second item.

Question: When do you need the Paging library?
Answer: When a list is too long to load or keep at once, or when the server delivers pages. For a few hundred rows, a normal query and a lazy list are simpler.

## Permissions and notifications
Apps may not use the camera, the location or the contacts without asking. Permissions protect the user, and an app that asks at the wrong moment is refused or removed. Notifications also need a permission, so both belong together.

### Kinds of permissions

| Kind | Examples | How you get it |
|---|---|---|
| normal | internet, vibrate | declared in the manifest, granted at install |
| runtime | camera, location, contacts, notifications | declared, and the user is asked |
| special | exact alarms, drawing over other apps | the user turns it on in the settings |

The best permission is the one you do not need. The photo picker, the document picker and the camera app return exactly what the user chose and need none.

### Ask at the right moment

```kotlin
@Composable
fun ScanButton(onScan: () -> Unit) {
    val context = LocalContext.current
    val activity = LocalActivity.current
    var explain by remember { mutableStateOf(false) }
    val launcher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted -> if (granted) onScan() else explain = true }

    Button(onClick = {
        val state = ContextCompat.checkSelfPermission(
            context, Manifest.permission.CAMERA,
        )
        when {
            state == PackageManager.PERMISSION_GRANTED -> onScan()
            activity?.shouldShowRequestPermissionRationale(
                Manifest.permission.CAMERA,
            ) == true -> explain = true
            else -> launcher.launch(Manifest.permission.CAMERA)
        }
    }) { Text("Scan code") }

    if (explain) CameraReasonDialog(onDismiss = { explain = false })
}
```

- Check each time. The user can take a permission back, and the system can remove it when the app is not used for months.
- Ask when the user taps the function, not at the start of the app. Then the reason is clear.
- `shouldShowRequestPermissionRationale` is true after the user refused once. Explain why you need it, then ask again.
- After a second refusal, the system shows no dialog any more. Offer a button to the settings of the app, and keep the rest working. Typing a code must be possible without the camera.

Location has more steps. The user can choose approximate or exact, and "only this time". Location in the background is a separate permission, which you ask for later and only if the app cannot work without it. The store reviews this strictly.

### Show a notification

Since Android 13, `POST_NOTIFICATIONS` is a runtime permission. Since Android 8, every notification belongs to a **channel**. The user can switch off or change each channel, so make one for each kind, such as "Deliveries" and "Offers". If you mix them, a user who is tired of offers also turns off the deliveries.

```kotlin
const val CHANNEL_DELIVERY = "delivery"

fun createChannel(context: Context) {
    val channel = NotificationChannel(
        CHANNEL_DELIVERY,
        context.getString(R.string.channel_delivery),
        NotificationManager.IMPORTANCE_DEFAULT,
    )
    context.getSystemService(NotificationManager::class.java)
        .createNotificationChannel(channel)
}

@SuppressLint("MissingPermission")
fun notifyDelivery(context: Context, parcel: Parcel) {
    val manager = NotificationManagerCompat.from(context)
    if (!manager.areNotificationsEnabled()) return
    val open = Intent(context, MainActivity::class.java)
        .setAction(Intent.ACTION_VIEW)
        .setData("https://example.com/parcels/${parcel.id}".toUri())
    val pending = PendingIntent.getActivity(
        context, parcel.id.hashCode(), open,
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    val notification = NotificationCompat.Builder(context, CHANNEL_DELIVERY)
        .setSmallIcon(R.drawable.ic_box)
        .setContentTitle("Arrives today")
        .setContentText(parcel.sender)
        .setContentIntent(pending)
        .setAutoCancel(true)
        .build()
    manager.notify(parcel.id.hashCode(), notification)
}
```

Create the channel when the app starts; doing it again changes nothing. The number in `notify` is the id. The same id replaces the old notification, so an update does not make a second one. The tap opens the deep link of the parcel. The small icon must be a white shape on a transparent background.

A bug worth knowing: two pending intents that differ only in their extras count as the same. Then all notifications open the last parcel. Different request codes, as here, or different data addresses solve it.

### Push messages

To tell the user something when the app is not running, a server sends a **push message**. On most phones, the service Firebase Cloud Messaging delivers it. The app gets a token that names this installation and sends it to your server. The token can change, so send it again in `onNewToken`. A message can carry a notification that the system shows, or only data that your code handles in `onMessageReceived` within a few seconds. Do not put private content in a push message. Send an id and load the rest.

Messages can come late, or not at all. A push is a hint to look, not a safe store of data.

### Exercise

An app asks for notifications, location and contacts on its first screen. Many users refuse everything. Write a better plan.

### Solution

Ask for nothing at the first start. Notifications: ask after the user has added the first parcel, with a line such as "Get a message when it arrives". Location: ask when the user taps "Find a shop near me", and offer to type a city as well. Contacts: remove the permission and use the contact picker of the system, which returns one chosen contact. Each request now follows from an action, and each refusal leaves a way to go on.

### Key points

- Prefer pickers that need no permission.
- Declare a runtime permission, check it at each use and ask when the user needs the function.
- A refusal must not break the app, and after two refusals only the settings help.
- Notifications need a permission and a channel for each kind.
- A push message can be late or lost, so it only tells the app to look for new data.

### Questions

Question: When is the right time to ask for a permission?
Answer: When the user starts the function that needs it, so the reason is clear. Asking for everything at the first start leads to refusals, and after two of them the system no longer shows the dialog.

Question: What does shouldShowRequestPermissionRationale tell you?
Answer: It is true when the user has refused once and can still be asked. Then you explain the reason before asking again. It is false before the first request and also after a final refusal, so you cannot tell those two apart from this value alone.

Question: What are notification channels for?
Answer: They group notifications by kind, and the user controls each group. The app sets the first importance, and later only the user can change it. So the user can stop offers and keep delivery messages.

Question: All notifications open the same detail screen. What is the likely mistake?
Answer: The pending intents are treated as equal, because extras are not compared. The last one replaces the others. Use a different request code or a different data address for each.

## Background work
Some work must go on when the user has left: an upload, a nightly sync, music. Android limits this strongly, because background work costs battery. You have to say what kind of work it is, and the system decides when it runs.

### Pick the right tool

| Work | Tool |
|---|---|
| only while the screen is there | `viewModelScope` |
| must finish, also after a restart, can wait a little | WorkManager |
| the user notices it now, such as music or navigation | foreground service |
| at an exact time that the user set, such as an alarm clock | `AlarmManager` |
| starts because of an event on the server | push message, then WorkManager |

A normal thread or coroutine is not enough. When the app goes to the background, the process may be ended at any time.

### WorkManager

You describe the work in a class, and WorkManager runs it when the conditions fit. It stores the request in its own database, so it survives a restart of the phone.

```kotlin
class SyncWorker(
    context: Context,
    params: WorkerParameters,
    private val repository: ParcelRepository,
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result = try {
        repository.sendPending()
        repository.refresh()
        Result.success()
    } catch (e: IOException) {
        if (runAttemptCount < 5) Result.retry() else Result.failure()
    }
}
```

`doWork` runs in the background. `retry` means "again later", with a growing pause. `failure` ends the work. The extra parameter `repository` needs a factory; Hilt has `@HiltWorker` for it.

```kotlin
fun scheduleSync(context: Context) {
    val manager = WorkManager.getInstance(context)
    val constraints = Constraints.Builder()
        .setRequiredNetworkType(NetworkType.CONNECTED)
        .build()

    val once = OneTimeWorkRequestBuilder<SyncWorker>()
        .setConstraints(constraints)
        .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
        .build()
    manager.enqueueUniqueWork("sync", ExistingWorkPolicy.KEEP, once)

    val daily = PeriodicWorkRequestBuilder<SyncWorker>(12, TimeUnit.HOURS)
        .setConstraints(constraints)
        .build()
    manager.enqueueUniquePeriodicWork(
        "daily-sync", ExistingPeriodicWorkPolicy.KEEP, daily,
    )
}
```

- **Constraints** name conditions: network, charging, battery not low. If a condition ends while the work runs, the work is stopped and tried again later.
- **Unique work** has a name. `KEEP` ignores a new request while one waits or runs, and `REPLACE` cancels the old one. Without a name, ten taps start ten syncs.
- The shortest period for repeated work is 15 minutes, and the moment is not exact. The system groups work of many apps to save battery.
- Work may run more than once, for example when the phone switches off just before the end. So it must be safe to repeat.

You can pass small input with `workDataOf("id" to id)`, up to about 10 KB, build chains with `beginWith(a).then(b)`, and watch the state as a flow with `getWorkInfoByIdFlow`. For urgent work that should start at once, add `setExpedited`.

### Foreground services

A **foreground service** runs work that the user is aware of. It must show a notification, and the system then avoids ending the process. Since Android 14, it must declare a type, such as `mediaPlayback`, `location` or `dataSync`, with a matching permission in the manifest, and the store asks for a reason.

```xml
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission
    android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />

<service
    android:name=".PlayerService"
    android:foregroundServiceType="mediaPlayback"
    android:exported="false" />
```

An app in the background may normally not start one. Start it while the user is in the app. For music, the Media3 library brings a ready service. If the work can wait, use WorkManager.

### Doze and app standby

When a phone lies still with its screen off, it enters **Doze**. Network access and jobs are then collected into short windows with longer and longer pauses. Apps that are seldom used get fewer chances to run. Many phone makers add their own limits. The result is that background work can be hours late. Design for it: sync again when the user opens the app, and never promise an exact time for a sync.

For an alarm clock or a calendar reminder, `AlarmManager.setExactAndAllowWhileIdle` works in Doze, but exact alarms need a special permission. If a few minutes do not matter, `setWindow` needs none.

### Test it

`adb shell dumpsys jobscheduler` shows waiting jobs. The Background Task Inspector in Android Studio lists all WorkManager jobs with their states. In a test, `TestListenableWorkerBuilder` runs one worker directly.

### Exercise

Choose a tool and give a reason: (a) send a chat message that the user typed without a connection, (b) record a running route, (c) load search results, (d) remind the user at 7:00 to take medicine.

### Solution

(a) WorkManager with a network constraint, because the message must arrive even if the app is closed. Unique work keeps the order. (b) A foreground service of the type `location`, because it runs for a long time and the user knows it. (c) `viewModelScope`, because the result is useless when the user has left. (d) `AlarmManager` with an exact alarm, because the time matters. After a restart of the phone, alarms are gone, so a receiver for `BOOT_COMPLETED` sets them again.

### Key points

- `viewModelScope` ends with the screen, and WorkManager survives the app and a restart.
- Use constraints and unique names, and write workers that can safely run twice.
- A foreground service is for work that the user notices, and it needs a type and a notification.
- Doze can delay background work by hours, so sync again when the app is opened.

### Questions

Question: Why not start an upload in viewModelScope?
Answer: The scope is cancelled when the user leaves the screen, and the process can be ended in the background. WorkManager stores the job, waits for the network and tries again, also after a restart.

Question: Why must a worker be safe to run twice?
Answer: WorkManager promises that the work is done at least once. If the process ends just before success is saved, it runs again. Use unique ids or overwrite the same row, so that a second run changes nothing.

Question: What is the difference between a foreground service and WorkManager?
Answer: A foreground service runs now, is visible to the user through a notification and suits music or navigation. WorkManager runs when the system finds it suitable, needs no notification for normal jobs and suits work that can wait.

Question: A sync that is planned for every hour sometimes runs only after five hours. Is this a bug?
Answer: Probably not. Doze and app standby delay jobs of idle phones and of apps that are seldom used. Periodic work has no exact time. Sync also when the app opens, and use a push message if something is urgent.
