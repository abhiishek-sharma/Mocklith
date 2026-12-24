---
title: In depth
level: advanced
---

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

### Key points

- Use the Profiler to see if the hitches match garbage collection.

### Questions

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

### Key points

- Lower the resolution and compare the frame time.

### Questions

Question: How can you find out quickly if a slow game is limited by the GPU?
Answer: Lower the resolution and compare the frame time. If it improves a lot, the GPU is the limit. If it stays the same, look at the CPU side. The Profiler then shows the exact cause.
