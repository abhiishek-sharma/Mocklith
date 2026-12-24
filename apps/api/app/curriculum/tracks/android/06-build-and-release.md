---
title: Views, builds and release
level: advanced
---

## The older view system and how it meets Compose
Before Compose, screens were written in XML files and changed from code. Many apps still have such screens, and many jobs ask for them. You do not need every detail, but you should be able to read this code, repair it and mix it with Compose.

### A layout and its code

```xml
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:orientation="vertical"
    android:padding="16dp">

    <TextView
        android:id="@+id/title"
        android:layout_width="match_parent"
        android:layout_height="wrap_content" />

    <Button
        android:id="@+id/refresh"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="@string/refresh" />
</LinearLayout>
```

`match_parent` takes the size of the parent, and `wrap_content` takes what the content needs. The common containers are `LinearLayout`, `FrameLayout` and `ConstraintLayout`, which places views relative to each other and avoids deep nesting. At run time the XML is turned into objects. This is called **inflating**.

**View binding** creates a class for each layout, so you do not need `findViewById`:

```kotlin
class DetailFragment : Fragment(R.layout.fragment_detail) {
    private var binding: FragmentDetailBinding? = null
    private val viewModel: DetailViewModel by viewModels()

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        val b = FragmentDetailBinding.bind(view).also { binding = it }
        b.refresh.setOnClickListener { viewModel.refresh() }

        viewLifecycleOwner.lifecycleScope.launch {
            viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
                viewModel.parcel.collect { b.title.text = it?.sender.orEmpty() }
            }
        }
    }

    override fun onDestroyView() {
        super.onDestroyView()
        binding = null
    }
}
```

Here you change the views yourself: the code sets `title.text` each time. This is the **imperative** style.

### Fragments

A **fragment** is a part of a screen with its own lifecycle, hosted by an activity. The trap is that a fragment has **two** lifecycles. When the user opens the next screen, the view of the fragment is destroyed, but the fragment object stays on the back stack. So:

- Collect flows with `viewLifecycleOwner`, not with the fragment itself. Otherwise you get a second collector each time the user comes back.
- Set the binding to null in `onDestroyView`, or the old views stay in memory.
- A fragment needs an empty constructor, because the system creates it again. Pass values through its `arguments` bundle.

`repeatOnLifecycle(STARTED)` starts the block when the screen becomes visible and cancels it when it is hidden. `collectAsStateWithLifecycle` does the same for Compose.

### RecyclerView

`RecyclerView` is the list of the view system. It creates enough row views for the screen and **reuses** a row that scrolls out for one that scrolls in.

```kotlin
class ParcelAdapter(private val onOpen: (String) -> Unit) :
    ListAdapter<Parcel, ParcelAdapter.Holder>(Diff) {

    class Holder(val row: RowParcelBinding) : RecyclerView.ViewHolder(row.root)

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int) = Holder(
        RowParcelBinding.inflate(
            LayoutInflater.from(parent.context), parent, false,
        ),
    )

    override fun onBindViewHolder(holder: Holder, position: Int) {
        val parcel = getItem(position)
        holder.row.sender.text = parcel.sender
        holder.row.root.setOnClickListener { onOpen(parcel.id) }
    }

    object Diff : DiffUtil.ItemCallback<Parcel>() {
        override fun areItemsTheSame(a: Parcel, b: Parcel) = a.id == b.id
        override fun areContentsTheSame(a: Parcel, b: Parcel) = a == b
    }
}
```

`onBindViewHolder` must set **every** property. If you set a red color only for late parcels and do not reset it for others, a reused row shows red in the wrong place. This is the best known RecyclerView bug. `ListAdapter` compares the old and new list in the background and updates only what changed. The keys of a lazy list in Compose have the same purpose as `areItemsTheSame`.

### Mix both worlds

You can move an app step by step.

- **Compose in a view screen**: put a `ComposeView` into the XML and call `setContent` on it.
- **A view in Compose**: use `AndroidView`, for example for a map or a video player.

```kotlin
@Composable
fun RatingView(stars: Float, modifier: Modifier = Modifier) {
    AndroidView(
        modifier = modifier,
        factory = { context -> RatingBar(context).apply { numStars = 5 } },
        update = { view -> view.rating = stars },
    )
}
```

`factory` runs once and creates the view. `update` runs after it and again when a state that it reads changes. In a fragment, set `ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed` on the `ComposeView`, so the composition ends with the view.

A good order for a move is: new screens in Compose, then small shared parts, then whole old screens when they change anyway. View models and repositories stay the same if they do not know about views.

### Exercise

A list with RecyclerView loads pictures. While the user scrolls fast, wrong pictures appear for a moment and then change. Explain it, and say why Compose has less of this problem.

### Solution

A row is reused while the request for its old item is still running. The old picture stays visible, or arrives after the new item was set. In `onBindViewHolder`, the old request must be cancelled and a placeholder set; image libraries do both when you give them the view. In Compose, the state of a row belongs to its key. When the row leaves, its effects are cancelled, and a new item starts with its own state.

### Key points

- View screens are XML plus code that changes the views, and view binding connects them.
- A fragment outlives its view, so use `viewLifecycleOwner` and clear the binding.
- RecyclerView reuses rows, so each bind must set everything.
- `ComposeView` and `AndroidView` let you mix both systems and move step by step.

### Questions

Question: Why should a fragment collect flows with viewLifecycleOwner?
Answer: The view of a fragment can be destroyed and created again while the fragment lives on. With the lifecycle of the fragment, the old collector stays and a second one starts, and it may touch views that are gone. The lifecycle of the view ends at the right time.

Question: A RecyclerView shows a red mark on wrong rows after scrolling. What is the cause?
Answer: Rows are reused. The mark was set for one item and not reset when the row was bound to another. onBindViewHolder must set every property for both cases.

Question: How do you use an existing custom view in a Compose screen?
Answer: Wrap it in AndroidView. The factory creates the view once, and the update block passes new values to it whenever the state changes.

Question: How would you move a large app from views to Compose?
Answer: Step by step. New screens are written in Compose, shared parts become composables, and old screens follow when they change. Both can live in one activity through ComposeView and AndroidView, and view models stay as they are.

## Gradle, build variants, modules and R8
Every Android build runs through **Gradle**. When something goes wrong, for example a missing class or two versions of one library, you need to understand what it does. The setup file of a typical app is worth reading line by line once.

### The build file of the app

```kotlin
plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.ksp)
    alias(libs.plugins.hilt)
}

android {
    namespace = "com.example.parcels"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.example.parcels"
        minSdk = 26
        targetSdk = 36
        versionCode = 14
        versionName = "1.4.0"
    }

    buildTypes {
        debug { applicationIdSuffix = ".debug" }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
    }

    buildFeatures { compose = true }
}

dependencies {
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.material3)
    implementation(libs.room.runtime)
    ksp(libs.room.compiler)
    testImplementation(libs.junit)
}
```

- `namespace` is the package of the generated `R` class, and `applicationId` is the name of the app in the store. They are often equal, but they need not be.
- `versionCode` is a number that must grow with every upload. `versionName` is what users see.
- The Compose plugin has the same version as Kotlin. Older projects also list the plugin `org.jetbrains.kotlin.android`; newer versions of the Android plugin bring Kotlin support themselves.
- **KSP** runs tools that write code during the build, such as those of Room and Hilt. It replaces the slower `kapt`.
- A **BOM** (bill of materials) fixes versions of all Compose libraries that fit together, so the single lines need none.

### The version catalog

`libs.versions.toml` holds all versions in one place. Every module uses the same names.

```toml
[versions]
room = "2.7.0"

[libraries]
room-runtime = { module = "androidx.room:room-runtime", version.ref = "room" }
room-compiler = { module = "androidx.room:room-compiler", version.ref = "room" }
```

`room-runtime` becomes `libs.room.runtime` in the build file.

### Types, flavors and variants

A **build type** says how to build: `debug` or `release`. A **product flavor** is a version of the product, such as `free` and `paid`, or `staging` and `production`. Both combined make **build variants**: `stagingDebug`, `productionRelease` and so on. Each can have its own source folder and values.

```kotlin
android {
    buildFeatures { buildConfig = true }
    flavorDimensions += "server"
    productFlavors {
        create("staging") {
            dimension = "server"
            buildConfigField("String", "API", "\"https://staging.example.com/\"")
        }
        create("production") {
            dimension = "server"
            buildConfigField("String", "API", "\"https://api.example.com/\"")
        }
    }
}
```

The code reads `BuildConfig.API`. Use flavors sparingly, because each one multiplies the number of builds to test.

### Modules

| Kind | Result |
|---|---|
| application module | an app that can be installed |
| Android library | code with resources, used by other modules |
| Kotlin library | plain code without Android, fast to build and test |

`implementation` hides a dependency from modules that use yours, and `api` passes it on. Prefer `implementation`. If a hidden library changes, fewer modules must be compiled again. Repeated settings go into **convention plugins**, your own small Gradle plugins, so that twenty modules do not copy the same block.

### R8: smaller and faster

In a release build, **R8** removes code that is never used, makes names short and optimizes the code. This makes the app smaller and often faster. The risk is code that is found by its **name** at run time, through reflection. R8 cannot see this use and removes or renames it. The app then crashes only in the release build.

```text
-keep class com.example.parcels.plugins.** { <init>(); }
-keepattributes SourceFile,LineNumberTable
```

A **keep rule** protects classes. Most libraries bring their own rules. Keep yours narrow, because a rule such as `-keep class com.example.** { *; }` switches the benefit off. Names in a crash report look like `a.b.c`. The file `mapping.txt` of the same build turns them back into real names, so keep it for every release. The store does this for you if you upload it.

### Find problems in the build

```bash
./gradlew :app:dependencies --configuration releaseRuntimeClasspath
./gradlew :app:dependencyInsight --dependency okhttp \
    --configuration releaseRuntimeClasspath
./gradlew assembleRelease --stacktrace
./gradlew lint
```

When two libraries want different versions of a third, Gradle takes the higher one. `dependencyInsight` shows who asked for which. For speed, switch on the build cache, the configuration cache and parallel builds in `gradle.properties`. `lint` finds mistakes such as calls that are newer than `minSdk`, and missing translations.

### Exercise

The release build crashes with "class not found" in a function that creates classes from names in a JSON file. Debug works. Explain, and give a quick and a lasting repair.

### Solution

R8 sees no use of these classes, because their names stand only in data. So it removed or renamed them. Quick repair: a keep rule for this package with the constructors. Lasting repair: remove the reflection. A map from text to a function, `mapOf("map" to ::MapPlugin)`, uses the classes in normal code, so R8 keeps exactly what is needed, and a spelling mistake is found earlier. Test the release build on a device before each release.

### Key points

- `applicationId` names the app, `versionCode` must grow, and the BOM and the catalog keep versions together.
- Build types and flavors combine to variants.
- Prefer `implementation` to `api`, and plain Kotlin modules where Android is not needed.
- R8 removes and renames code, so reflection needs narrow keep rules.
- Keep `mapping.txt` of every release to read crash reports.

### Questions

Question: What is the difference between a build type and a product flavor?
Answer: A build type describes how the app is built, such as debug or release with shrinking and signing. A flavor describes which version of the product it is, such as staging or production. Together they form the build variants.

Question: An app works in debug and crashes in release. What do you check first?
Answer: R8 is usually active only in release. I look for code found through reflection, JSON classes or names in files, read the crash with the mapping file, and add a narrow keep rule or remove the reflection.

Question: What is the difference between implementation and api?
Answer: With implementation, a dependency is used inside the module and hidden from those who use the module. With api, it becomes visible to them. Hidden dependencies mean fewer modules to compile again after a change.

Question: What does KSP do?
Answer: It lets tools read Kotlin code during the build and write new code. Room creates the code for DAOs with it, and Hilt the code that connects objects. It is faster than kapt, which first had to make Java stubs.

## Sign, test and release an app
A finished app must be signed, tested by others, uploaded and watched. Mistakes here reach all users, so work with a fixed list of steps.

### Signing

Android installs only signed packages, and an update must be signed with the same key. There are two keys when you use Google Play.

| Key | Who holds it | Used for |
|---|---|---|
| app signing key | Google Play | signs what users install |
| upload key | you | proves that an upload comes from you |

If you lose the upload key, it can be replaced. If you manage the signing key yourself and lose it, you can never update the app again. Create a key once:

```bash
keytool -genkeypair -v -keystore upload.jks -alias upload \
  -keyalg RSA -keysize 2048 -validity 10000
```

Never commit the file or its passwords. The build reads them from variables of the CI system:

```kotlin
signingConfigs {
    create("release") {
        storeFile = file(System.getenv("KEYSTORE_PATH") ?: "missing.jks")
        storePassword = System.getenv("KEYSTORE_PASSWORD")
        keyAlias = "upload"
        keyPassword = System.getenv("KEY_PASSWORD")
    }
}
```

### APK and app bundle

An **APK** is a package that a phone can install. An **Android App Bundle** (`.aab`) is what you upload. The store makes a fitting APK for each device from it, with only the needed screen sizes, languages and processor types. Downloads are smaller. `./gradlew bundleRelease` builds it. With the tool `bundletool` you can test on your own device what the store would deliver.

### Before the upload

1. Raise `versionCode`.
2. Run all tests and `lint`.
3. Install the **release** build on a real device. Also install the version from the store first and update it, so that migrations are tested.
4. Test without a network, with a large font, in dark mode and with rotation.
5. Look at the size and at new permissions, which some libraries add. Android Studio shows the merged manifest.

### Tracks and staged rollout

The store offers tracks: **internal testing** for your team within minutes, **closed testing** for invited people, **open testing** for everyone who wants it, and **production**. In production, use a **staged rollout**: 5 percent of users get the new version, then 20, then all. Watch crashes and ANRs at each step. You can stop the rollout.

You cannot take back a version that users have installed, and the store accepts no lower `versionCode`. To go back, you publish the old code again with a higher number. So put risky functions behind a **remote flag** that you can turn off from the server. And think about the database: old code cannot read a newer schema.

Some users never update. The server must keep supporting old versions for a time. For emergencies, build in a check of the lowest supported version early, together with the in-app update library.

### Policies and the store page

Reviews check that permissions have a reason, that the form about collected data is true, and that accounts can be deleted. The store also asks for a recent `targetSdk`, and raises the limit each year. An app that does not follow it can no longer publish updates. So plan one day per year for the new version: read the list of behavior changes, raise `targetSdk`, and test.

Since 2025, apps with native code must also support memory pages of 16 KB for new Android versions. If you use only Kotlin, check the native libraries that your dependencies bring.

### Automate it

```yaml
name: android
on: [push]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with: { distribution: temurin, java-version: 21 }
      - uses: gradle/actions/setup-gradle@v4
      - run: ./gradlew lint testDebugUnitTest
      - run: ./gradlew bundleRelease
        if: github.ref == 'refs/heads/main'
        env:
          KEYSTORE_PATH: ${{ runner.temp }}/upload.jks
          KEYSTORE_PASSWORD: ${{ secrets.KEYSTORE_PASSWORD }}
          KEY_PASSWORD: ${{ secrets.KEY_PASSWORD }}
```

A real job also writes the key file from a secret before the last step, and uploads the bundle with a tool such as fastlane or a Gradle plugin. A machine that builds every release the same way is safer than one laptop.

### After the release

Read the vitals and the crash reports for two or three days. Sort by version. A new crash that affects many users means: stop the rollout, repair, raise the number and release again. Answer reviews that describe a problem, because they often contain the steps to repeat it.

### Exercise

Version 2.0 is at 20 percent. Crashes for users who come from 1.9 rise, but new installs are fine. What do you suspect, what do you do now, and how do you avoid it next time?

### Solution

The difference is the old data, so I suspect a missing or wrong Room migration, or a changed format in DataStore. First, I stop the rollout, so that nobody else gets the version. Then I read the crash and repeat it: install 1.9, create data, update to 2.0. I repair the migration, publish it as 2.0.1 with a higher `versionCode` and start again with a small group. For the future, I add a migration test with a saved schema and the update from the store version to the checklist.

### Key points

- Updates need the same signing key, and with Play signing you only hold an upload key.
- Upload an app bundle, and test the release build as an update of the store version.
- Roll out in steps and watch crashes, because an installed version cannot be taken back.
- Raise `targetSdk` every year and read the behavior changes.
- Build releases on a CI machine with secrets outside the repository.

### Questions

Question: What is the difference between an APK and an app bundle?
Answer: An APK is installed on a device. A bundle is uploaded to the store and contains everything for all devices. The store creates small APKs from it that fit each device, so the download is smaller.

Question: How do you undo a bad release?
Answer: Stop the staged rollout first. Installed versions cannot be taken back, so I publish a repaired or older code with a higher versionCode. If the bad function is behind a remote flag, I switch it off at once from the server.

Question: Why should you test an update and not only a new installation?
Answer: Users have old data. Migrations, changed preferences and saved states run only when an old version is updated. A fresh install never touches that code.

Question: Where do signing passwords belong?
Answer: In the secret store of the CI system or a password manager, never in the repository. The build file reads them from environment variables. With Play signing, a leaked upload key can be replaced.
