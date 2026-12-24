---
title: Inside the engine, performance and production
level: advanced
---

## How Unity works inside
Many odd facts about Unity have one cause: there are two worlds. The engine itself is written in C++. Your code is C#. Every GameObject lives in both.

### Two halves of each object

A `Transform` or a `Rigidbody` consists of a native object in the engine, which does the work, and a small C# object, which points to it. When you read `transform.position`, the call crosses the border. This costs little, but not nothing. In a loop over thousands of objects, read a value once and keep it.

This design explains the strange `null`. After `Destroy(enemy)`, the native half is gone. The C# half stays as long as some variable points to it. So Unity redefines `==` for its objects: a C# object without its native half compares equal to `null`.

```csharp
Destroy(enemy);
// in the next frame:
bool a = enemy == null;              // true, the native half is gone
bool b = enemy is null;              // false, the C# object still exists
bool c = ReferenceEquals(enemy, null); // false
enemy?.Attack();                     // runs, fails when it uses the engine
```

The operators `?.`, `??` and `is null` do not know Unity's rule. They check only the C# reference. So for everything that inherits from `UnityEngine.Object`, write `if (enemy != null) enemy.Attack();` or simply `if (enemy)`. For your own plain classes, `?.` is fine.

### Serialization

When you save a scene, Unity writes the values of all components into a file. When it opens the scene, it creates the objects and fills in the values. This is **serialization**. The Inspector shows exactly what is serialized, and `Instantiate` copies it.

| Serialized | Not serialized |
|---|---|
| public fields, private with `[SerializeField]` | properties, static fields, `readonly` |
| numbers, text, enums, vectors, colors | dictionaries |
| references to Unity objects | interfaces and base types, as plain fields |
| classes with `[Serializable]` | events and delegates |
| arrays and lists of the above | lists of lists |

Consequences that you will meet:

- If you rename a field, its values in all scenes and prefabs are lost. Put `[FormerlySerializedAs("oldName")]` on it.
- A serialized class field is never `null` in the Inspector. Unity creates an empty object.
- A list of a base class with `[Serializable]` loses the parts of the derived classes. The attribute `[SerializeReference]` keeps them.

Scenes, prefabs and assets are text files in a form of YAML. Two people who change the same scene get conflicts that are hard to solve. So split large scenes and use prefabs.

### Domain reload

When you press Play, the editor can load all C# code anew. Static fields then start fresh. This takes time, so a project setting turns it off. Check which way your project is set. Without the reload, static fields **keep their values** from the last run. A static counter goes on, and a static event still has dead listeners. Reset them yourself:

```csharp
[RuntimeInitializeOnLoadMethod(
    RuntimeInitializeLoadType.SubsystemRegistration)]
private static void ResetStatics() => count = 0;
```

### Mono and IL2CPP

The C# compiler creates an intermediate language. There are two ways to run it in a finished game.

- **Mono** translates it to machine code while the game runs. Builds are quick to make.
- **IL2CPP** translates it to C++ first and then compiles that for the device. The build takes longer, but the game usually runs faster and is harder to read for others. iOS, consoles and the web require it, because they do not allow or support creating code at run time.

With IL2CPP, unused code is removed. This is **stripping**. Code that is found only by its name through reflection looks unused, and then it is missing in the build, although all was well in the editor. Mark it with `[Preserve]` or name it in a `link.xml` file. Libraries for JSON are a frequent victim.

### Memory and the garbage collector

C# objects live in the **managed heap**. When it is full, the **garbage collector** looks for objects that nobody uses. Unity's collector is not divided into generations, so each full run goes through everything. By default, it works incrementally, in small pieces over several frames. Still, the best garbage is the one that you do not make.

Textures, meshes and sounds are on the native side. The collector does not free them. A texture that you created with `new Texture2D` stays until you call `Destroy` on it. Assets of an old scene are freed when a new scene is loaded in the normal way, or with `Resources.UnloadUnusedAssets()`.

### Exercise

A teammate wrote a pool of enemies and gets a `MissingReferenceException` from this method: `Enemy Next() => free.Pop() ?? Create();`. Enemies are sometimes destroyed by a level change. Explain and correct it.

### Solution

```csharp
private Enemy Next()
{
    while (free.Count > 0)
    {
        Enemy enemy = free.Pop();
        if (enemy != null) return enemy;
    }
    return Create();
}
```

The stack still holds C# halves of destroyed enemies. `??` sees an existing object and returns it, and the first access fails. Unity's own `!=` recognizes them as destroyed, and the loop throws them away. The check of `Count` also prevents the error of `Pop` on an empty stack.

### Key points

- Unity objects have a native and a C# half, and `== null` is also true when the native half is destroyed.
- Do not use `?.` and `??` with Unity objects.
- Serialization decides what the Inspector shows and what a scene keeps. Renaming a field needs `FormerlySerializedAs`.
- IL2CPP compiles ahead of time and removes code that seems unused.

### Questions

Question: Why can a destroyed GameObject compare equal to null although the variable still holds something?
Answer: The C# object is only a handle to a native object. Destroy removes the native part. Unity overloads the == operator so that such a handle counts as null. The C# object itself is freed later, when nobody refers to it.

Question: Why is the ?. operator dangerous with Unity objects?
Answer: It checks only whether the C# reference is null and does not use Unity's overloaded comparison. For a destroyed object, the check passes and the call fails with an exception. Use an explicit comparison with null.

Question: What is the difference between Mono and IL2CPP?
Answer: Mono translates the intermediate code to machine code while the game runs, which gives quick builds. IL2CPP converts it to C++ and compiles it before, which takes longer to build but usually runs faster and is required where creating code at run time is not possible, as on iOS.

Question: A feature works in the editor but not in the IL2CPP build. What do you suspect?
Answer: Code stripping may have removed classes that are used only through reflection, for example by a JSON library. Look at the log of the device, then preserve the types with an attribute or link.xml, or lower the stripping level to test the idea.

Question: You rename a serialized field, and all its values are gone. How do you prevent that?
Answer: Unity stores values under the field name. Add the FormerlySerializedAs attribute with the old name before you open the project. After all scenes and prefabs have been saved again, it can be removed.

## Performance: profiling, garbage and drawing
At 60 frames per second you have 16.7 milliseconds for everything. The CPU and the GPU work on it at the same time, and the slower one sets the pace. The first rule: **measure before you change**.

### Who is slow?

Open the **Profiler** and connect it to a development build on the real device. The editor itself takes time and gives wrong numbers. Look at the main thread in one slow frame.

- If it waits in a marker such as `Gfx.WaitForPresent`, the GPU is probably behind. The game is **GPU-bound**.
- If your scripts, physics or animation fill the frame, it is **CPU-bound**.
- A quick test: halve the resolution. If it gets much faster, the GPU is the limit.

A frame that waits only for the display is not slow. With vertical synchronization, the game waits for the next refresh on purpose.

Add your own markers, so that you can see your parts:

```csharp
using Unity.Profiling;

private static readonly ProfilerMarker FindPaths = new("Enemy.FindPaths");

private void UpdateAll()
{
    using (FindPaths.Auto())
    {
        foreach (Enemy enemy in enemies) enemy.FindPath();
    }
}
```

### Garbage

The column "GC Alloc" shows new objects per frame. In normal play, it should be 0.

| Creates garbage in each frame | Better |
|---|---|
| `label.text = "Score " + score` in `Update` | change it only when the score changes |
| `GetComponents<T>()`, `Physics.RaycastAll` | versions that fill a list or array of yours |
| LINQ such as `enemies.Where(...)` | a plain loop |
| `new WaitForSeconds(1)` in a loop | create it once and reuse it |
| a lambda that uses local variables | a method, or a stored delegate |
| `gameObject.tag == "Enemy"` | `CompareTag("Enemy")` |

```csharp
private readonly Collider[] hits = new Collider[32];

private void Explode(Vector3 center, float radius)
{
    int count = Physics.OverlapSphereNonAlloc(center, radius, hits);
    for (int i = 0; i < count; i++)
        if (hits[i].TryGetComponent(out IDamageable target))
            target.TakeDamage(20);
}
```

### Object pools

`Instantiate` and `Destroy` are expensive. For bullets, sparks and enemies that come and go, keep the used objects and hand them out again.

```csharp
using UnityEngine;
using UnityEngine.Pool;

public class BulletPool : MonoBehaviour
{
    [SerializeField] private PooledBullet prefab;
    private ObjectPool<PooledBullet> pool;

    private void Awake()
    {
        pool = new ObjectPool<PooledBullet>(
            createFunc: () => Instantiate(prefab),
            actionOnGet: bullet => bullet.gameObject.SetActive(true),
            actionOnRelease: bullet => bullet.gameObject.SetActive(false),
            actionOnDestroy: bullet => Destroy(bullet.gameObject),
            defaultCapacity: 32,
            maxSize: 200);
    }

    public void Fire(Vector3 position, Vector3 direction)
    {
        PooledBullet bullet = pool.Get();
        bullet.Launch(position, direction, pool.Release);
    }
}
```

`Launch` must reset everything: position, speed, timer, trail. The most common fault of pools is old state, for example a bullet that disappears at once because its timer was not set back. The second is returning an object twice, when it hits two things in one step.

### Many objects

A thousand scripts with an empty-looking `Update` still cost a call from the engine each. Remove unused `Update` methods. One manager that loops over a list of enemies is quicker than a thousand calls. Not everything needs to run in each frame: distant enemies can think five times per second.

### Drawing

Before the GPU draws, the CPU prepares each group of objects. Changing the shader or its settings is the expensive part. There are several ways to group:

- The **SRP Batcher** in URP makes changes of material cheap, as long as the materials use the same shader variant. It works by itself for most cases. Use few shaders, and many materials are fine. A `MaterialPropertyBlock` takes an object out of it.
- **GPU instancing** draws many copies of one mesh and material together.
- **Static batching** joins still objects at build time and costs memory.

For the GPU, look at transparent layers over each other, large textures, many lights with shadows and post-processing. Use `LOD Group`, so that distant objects have fewer triangles, and **occlusion culling** in buildings, so that rooms behind walls are not drawn. The Frame Debugger shows each step of drawing one after another.

A canvas of the interface is built anew when something on it changes. Put the parts that change often on their own canvas.

### Jobs and Burst

The C# Job System spreads calculations over all processor cores, and the **Burst** compiler turns them into very fast machine code.

```csharp
using Unity.Burst;
using Unity.Collections;
using Unity.Jobs;
using Unity.Mathematics;

[BurstCompile]
public struct MoveJob : IJobParallelFor
{
    public NativeArray<float3> Positions;
    [ReadOnly] public NativeArray<float3> Velocities;
    public float DeltaTime;

    public void Execute(int index) =>
        Positions[index] += Velocities[index] * DeltaTime;
}

// in a method of a MonoBehaviour
var job = new MoveJob
{
    Positions = positions, Velocities = velocities, DeltaTime = Time.deltaTime
};
JobHandle handle = job.Schedule(positions.Length, 64);
handle.Complete();
```

A job works with plain data in a `NativeArray` and cannot touch GameObjects. You must free these arrays with `Dispose()`. `Complete` waits for the end. Schedule early in the frame and complete late, so that other work runs in between. For worlds with tens of thousands of units, the package **Entities** builds the whole game on this idea.

### Exercise

A game drops from 60 to 40 frames per second whenever 80 enemies are on the screen. Halving the resolution changes nothing. Describe your steps.

### Solution

The GPU is not the limit, so the CPU is. Record frames on the device with the Profiler, once with 10 and once with 80 enemies, and compare. Sort the main thread by time. Typical findings are path search in every frame, many animated skeletons, physics with mesh colliders, or garbage. Correct only the largest item: for example, spread the path search, so that 10 enemies per frame search. Measure again, and write the numbers down before and after.

### Key points

- Measure a build on the real device and find out if CPU or GPU is the limit.
- Aim for no garbage per frame in normal play, and pool what comes and goes often.
- Few shader variants, instancing and separate canvases keep drawing cheap.
- Jobs with Burst are for large calculations on plain data.

### Questions

Question: The game runs well but has a short hitch every few seconds. What would you check first?
Answer: I record it with the Profiler and look at the slow frames. If they contain garbage collection, I search for the code that allocates in each frame. Other causes are the first use of a shader, loading an asset, or creating many objects at once.

Question: How can you find out quickly if a slow game is limited by the GPU?
Answer: Lower the resolution and compare the frame time. If it improves a lot, the GPU is the limit. If it stays the same, look at the main thread in the Profiler.

Question: What must you watch when you use an object pool?
Answer: Each object must be reset completely when it is taken out, including timers, speed, trails and subscriptions to events. It must not be returned twice, and code that still holds a reference must not use it after the return. The pool also needs a sensible maximum.

Question: What does the SRP Batcher do?
Answer: It keeps the material data on the graphics card, so changing between materials with the same shader variant costs the CPU little. It does not reduce the number of draw calls but makes each cheaper. So few shader variants matter more than few materials.

Question: When is the Job System worth the effort?
Answer: When the Profiler shows a large calculation over many similar items, such as moving thousands of units or building terrain. The data must be plain arrays without GameObjects. For small work, the cost of scheduling and the harder code are not worth it.

## Testing, building and working in a team
A game that runs in your editor is not finished. It must run on other machines, survive changes by others and be updated later.

### Automated tests

The **Test Framework** package runs NUnit tests in the editor. There are two kinds.

- **Edit Mode** tests run without starting the game. They are fast and fit plain C# classes.
- **Play Mode** tests start a scene and can wait for frames.

```csharp
using System.Collections;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.TestTools;

public class ExampleTests
{
    [Test]
    public void InventoryRefusesMoreThanItsCapacity()
    {
        var bag = new Inventory(3);
        Assert.That(bag.TryAdd("arrow", 2), Is.True);
        Assert.That(bag.TryAdd("apple", 2), Is.False);
        Assert.That(bag.Count("apple"), Is.Zero);
    }

    [UnityTest]
    public IEnumerator BodyFallsWithGravity()
    {
        var ball = new GameObject("Ball", typeof(Rigidbody));
        float start = ball.transform.position.y;
        yield return new WaitForSeconds(0.2f);
        Assert.That(ball.transform.position.y, Is.LessThan(start));
        Object.Destroy(ball);
    }
}
```

The more rules live in plain classes, the more you can test in Edit Mode. Pass time and random numbers in as parameters. A test with real randomness fails once a week, and nobody knows why.

### Assembly definitions

By default, all your scripts are compiled into one assembly. Change one line, and everything is compiled again. An **assembly definition** file makes a folder its own assembly with named dependencies. Then only the changed parts are compiled, a rule folder cannot use interface code by mistake, and tests get their own assembly.

### Loading content

Everything that a scene refers to is loaded with it. A menu with references to 50 characters loads all 50. The folder `Resources` lets you load by name, but its whole content is always in the build. The package **Addressables** is the better way for larger games. You give assets an address and load them when needed, also from a server.

```csharp
AsyncOperationHandle<GameObject> handle =
    Addressables.LoadAssetAsync<GameObject>("Boss");
GameObject prefab = await handle.Task;
GameObject boss = Instantiate(prefab);
// later, when the boss is gone:
Destroy(boss);
Addressables.Release(handle);
```

Addressables count how often an asset is in use. For each load there must be a release, or the memory stays taken.

### Making a build

1. Put the scenes into the list, in the right order. The first one starts.
2. Choose the platform and the scripting backend, Mono or IL2CPP.
3. For tests, make a **development build**, which allows the Profiler and shows more errors. For players, turn this off.
4. Start the build from a script or a build service, so that each one is made the same way. In a script, `BuildPipeline.BuildPlayer` does it.
5. Read the log of the device. On Android use `adb logcat`, on a computer the file `Player.log`.

Code for one platform goes between `#if UNITY_ANDROID` and `#endif`. `UNITY_EDITOR` guards code that uses `UnityEditor`. Without this guard, the build fails, because that namespace exists only in the editor.

Common differences to the editor: slower devices, stripped code, another order of `Awake`, missing permissions, and file paths that behave differently. On Android and the web, for example, files in `StreamingAssets` must be read with `UnityWebRequest`.

### Version control

- Ignore `Library`, `Temp`, `Obj`, `Logs` and `Builds`. Keep `Assets`, `Packages` and `ProjectSettings`.
- Commit every `.meta` file with its asset.
- Store large files, such as textures and sounds, with Git LFS.
- Agree on who works in which scene. Build levels from prefabs, so that people work in different files.

### A short look at multiplayer

In a network game, each player's machine runs its own copy of the world. Three ideas carry most designs.

- **Authority.** The server decides. A client sends only its input or wish. If the client could say "I have 1,000 coins", somebody would.
- **Latency.** An answer takes 50 to 150 milliseconds. So the client moves its own player at once, which is **prediction**, and corrects the place when the server disagrees. Other players are shown a little in the past, blended between known places, which is **interpolation**.
- **Bandwidth.** Send changes and not everything, and small things less often.

**Netcode for GameObjects** is Unity's package for this. Values that all should see are network variables, and calls between machines are remote procedure calls. Adding multiplayer to a finished game means rewriting much of it. Decide at the beginning.

### Exercise

In the editor a game loads `Application.streamingAssetsPath + "/levels.json"` with `File.ReadAllText`. On Android it fails. Explain, and write a version that works on both.

### Solution

On Android, these files are inside the packed app, so there is no normal file to open.

```csharp
public static async Awaitable<string> ReadStreaming(string name)
{
    string path = Path.Combine(Application.streamingAssetsPath, name);
    if (!path.Contains("://")) return File.ReadAllText(path);
    using UnityWebRequest request = UnityWebRequest.Get(path);
    await request.SendWebRequest();
    if (request.result != UnityWebRequest.Result.Success)
        throw new IOException(request.error);
    return request.downloadHandler.text;
}
```

On Android and the web, the path contains `://`, and a request reads it. On other systems, the normal file function works.

### Key points

- Test rules in Edit Mode, and only a few things in Play Mode.
- Assembly definitions shorten compile times and keep layers apart.
- Test real builds on real devices early, since stripping, speed and paths differ from the editor.
- In multiplayer, the server decides, and clients predict and interpolate.

### Questions

Question: What is the difference between Edit Mode and Play Mode tests?
Answer: Edit Mode tests run in the editor without starting the game loop. They are quick and fit plain classes. Play Mode tests run with the loop, can wait for frames or physics, and are slower. Most tests should be of the first kind.

Question: Why use Addressables instead of the Resources folder?
Answer: Everything in Resources is always in the build, whether it is used or not, and makes the start slower. Addressables load by address when needed, can come from a server, know their dependencies and free memory when they are released.

Question: The project builds in the editor, but the player build reports that UnityEditor does not exist. Why?
Answer: The namespace UnityEditor is part of the editor only. Put such code into a folder named Editor or an editor-only assembly, or guard it with the symbol UNITY_EDITOR.

Question: Why should the server have authority in an online game?
Answer: The client runs on a machine that the player controls and can change. If the server accepts results from clients, cheating is easy. When clients send only input, the server applies the rules, and all players see the same result.
