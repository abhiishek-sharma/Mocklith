---
title: Unity
group: frameworks
summary: Build games in C# with components, physics, coroutines and steady frame times.
aliases: Unity3D, Unity 3D, Unity Engine, Unity game engine
---

# Basic

## GameObjects are built from components
A Unity scene is made of GameObjects. A GameObject does little by itself. It is a container for components, and every one has a `Transform` for position, rotation and scale. A `Renderer` makes it visible, a `Collider` gives it a shape for physics, and your own scripts add behavior. This means you combine small parts instead of building deep class trees. Fields marked `[SerializeField]` appear in the Inspector, so you can set values and references without changing code. A prefab is a saved GameObject that you can place many times. A change to the prefab reaches its copies, except where a copy has its own override. Get other components once in `Awake` and keep the reference, because searching for them each frame costs time.

```csharp
using UnityEngine;

public class Door : MonoBehaviour
{
    [SerializeField] private float openAngle = 90f;
    [SerializeField] private AudioSource sound;

    private bool isOpen;

    public void Toggle()
    {
        isOpen = !isOpen;
        transform.localRotation = Quaternion.Euler(0f, isOpen ? openAngle : 0f, 0f);
        sound.Play();
    }
}
```

Question: How do you give a GameObject new behavior in Unity?
Answer: You add a component to it, either a built-in one or your own script. Objects are combined from small components and not made from one large class for each kind of object.

## Update and FixedUpdate
Unity calls certain methods of your script at fixed points. `Awake` runs when the object is created, and `Start` runs before its first frame. `Update` runs once per frame, and the number of frames per second changes from one device to another. So multiply movement by `Time.deltaTime`, the time since the last frame. Then the speed is the same on a fast and a slow computer. `FixedUpdate` runs in fixed time steps together with the physics, so apply forces there. It may run several times or not at all in one frame. For that reason, read a key press in `Update` and use it in `FixedUpdate`, or some presses are lost.

```csharp
using UnityEngine;

[RequireComponent(typeof(Rigidbody))]
public class Jumper : MonoBehaviour
{
    [SerializeField] private float jumpForce = 5f;
    private Rigidbody body;
    private bool jumpRequested;

    private void Awake() => body = GetComponent<Rigidbody>();

    public void RequestJump() => jumpRequested = true;

    private void Update() => transform.Rotate(0f, 45f * Time.deltaTime, 0f);

    private void FixedUpdate()
    {
        if (!jumpRequested) return;
        jumpRequested = false;
        body.AddForce(Vector3.up * jumpForce, ForceMode.Impulse);
    }
}
```

Question: What happens if you move an object by a fixed amount in every Update?
Answer: Its speed then depends on the frame rate, so it moves faster on a fast device. Multiply the speed by Time.deltaTime to get the same movement per second everywhere.

# Intermediate

## Coroutines spread work over time
A coroutine is a method that can pause and continue later. It returns `IEnumerator`, and each `yield return` says when to go on: in the next frame, after some seconds, or when a request is done. It fits fades, delays and step-by-step events. It is not a thread. It runs on the main thread, so a slow calculation inside it still freezes the game.

A coroutine belongs to the MonoBehaviour that started it. If the GameObject is deactivated or destroyed, the coroutine stops, and code after the pause never runs. Disabling only the script does not stop it. `WaitForSeconds` uses game time, so it waits forever when `Time.timeScale` is zero. Use `WaitForSecondsRealtime` in a pause menu. Keep the returned reference, so you can stop an old run before you start a new one.

```csharp
using System.Collections;
using UnityEngine;

public class Fader : MonoBehaviour
{
    [SerializeField] private CanvasGroup group;
    private Coroutine running;

    public void FadeTo(float target, float seconds)
    {
        if (running != null) StopCoroutine(running);
        running = StartCoroutine(Fade(target, seconds));
    }

    private IEnumerator Fade(float target, float seconds)
    {
        float start = group.alpha;
        for (float t = 0f; t < seconds; t += Time.unscaledDeltaTime)
        {
            group.alpha = Mathf.Lerp(start, target, t / seconds);
            yield return null;
        }
        group.alpha = target;
    }
}
```

Question: You move a slow path search into a coroutine, but the game still freezes. Why?
Answer: A coroutine runs on the main thread. It helps only if the work is split into small parts with a yield between them. Otherwise use a job or another thread for the calculation.

## ScriptableObjects hold shared data
A ScriptableObject is a data container saved as an asset in the project. It is not placed in a scene. Use it for data that many objects share, such as the stats of a weapon. If a hundred enemies use the same asset, the data exists once in memory. With a normal script field, each enemy has its own copy. Designers can change the values in the Inspector without touching code.

Treat these assets as read-only while the game runs. In the editor, a change made during play mode stays in the asset after you stop. In a built game, it is lost when the game closes. So keep changing values, such as current health, in the scene object. A ScriptableObject is not a way to save a game. Write a save file for that.

```csharp
using UnityEngine;

[CreateAssetMenu(menuName = "Game/Weapon")]
public class WeaponData : ScriptableObject
{
    [SerializeField] private string displayName;
    [SerializeField] private int damage;

    public string DisplayName => displayName;
    public int Damage => damage;
}

public class Weapon : MonoBehaviour
{
    [SerializeField] private WeaponData data;
    private int ammo = 10; // changes at runtime, so it stays here

    public int Fire()
    {
        if (ammo == 0) return 0;
        ammo--;
        return data.Damage;
    }
}
```

Question: Why should the current health of an enemy not be stored in its ScriptableObject?
Answer: The asset is shared, so a change for one enemy would affect all that use it. In the editor the change would even stay after play mode. Keep changing values in the scene object.

# Advanced

## Garbage collection and object pools
C# frees unused objects through the garbage collector. When it runs during play, it can use enough time to make a frame late, and the player sees a hitch. Incremental collection spreads this work over several frames, but it does not remove it. So avoid creating garbage in code that runs each frame. Common sources are joined strings for the score text, LINQ, lambdas that capture variables, and methods that return a new array. Use versions such as `Physics.RaycastNonAlloc`, which fill an array you already own.

Creating and destroying many bullets is slow too. An object pool keeps used objects and gives them out again. Reset everything when you take one, such as speed, timers and trails, or old state appears. Use the Profiler in a build on the real device, and look at the memory allocated per frame.

```csharp
using UnityEngine;
using UnityEngine.Pool;

public class Gun : MonoBehaviour
{
    [SerializeField] private Bullet prefab;
    private ObjectPool<Bullet> pool;

    private void Awake()
    {
        pool = new ObjectPool<Bullet>(
            createFunc: () => Instantiate(prefab),
            actionOnGet: b => { b.ResetState(); b.gameObject.SetActive(true); },
            actionOnRelease: b => b.gameObject.SetActive(false),
            actionOnDestroy: b => Destroy(b.gameObject),
            defaultCapacity: 32,
            maxSize: 200);
    }

    public void Fire()
    {
        Bullet bullet = pool.Get();
        bullet.Launch(transform.position, transform.forward, pool.Release);
    }
}
```

Question: The game runs well but has a short hitch every few seconds. What would you check first?
Answer: Use the Profiler to see if the hitches match garbage collection. If so, find the code that allocates memory each frame, such as strings, LINQ or new arrays, and reuse objects with buffers or pools.

## CPU-bound or GPU-bound
Before you optimize, find out which side limits the frame. If the main thread waits for the graphics card, the game is GPU-bound. Then reduce resolution, expensive shaders, shadows and transparent layers that cover each other. If the CPU is late, look at scripts, physics and the preparation of draw calls. A quick test is to lower the resolution. If the frame time stays the same, the GPU is probably not the limit.

Each switch of material and shader state costs CPU time. The SRP Batcher makes these switches cheaper in modern render pipelines, and GPU instancing draws many copies of one mesh together. In code, reading `renderer.material` creates a copy of the material and can break this sharing, so use `sharedMaterial` when you only read. For thousands of moving things, the Job System with Burst runs plain data on several cores. It cannot use normal GameObject functions, so it needs a different data layout.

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

    public void Execute(int index)
    {
        Positions[index] += Velocities[index] * DeltaTime;
    }
}

// var handle = job.Schedule(positions.Length, 64);
// handle.Complete(); before the main thread reads the results
```

Question: How can you find out quickly if a slow game is limited by the GPU?
Answer: Lower the resolution and compare the frame time. If it improves a lot, the GPU is the limit. If it stays the same, look at the CPU side. The Profiler then shows the exact cause.
