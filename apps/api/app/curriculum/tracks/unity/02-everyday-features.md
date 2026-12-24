---
title: Everyday features
level: intermediate
---

## Physics: bodies, colliders and rays
Balls should roll, boxes fall and players stop at walls. Unity's 3D physics does this calculation. You describe shapes and masses, and it moves the objects.

### Two parts with different jobs

- A **collider** is a shape for contact: box, ball, capsule or mesh. It is invisible and often simpler than the picture.
- A **Rigidbody** makes the physics move the object: gravity, forces, bumps.

| Object | Collider | Rigidbody | Example |
|---|---|---|---|
| static | yes | no | walls, ground |
| dynamic | yes | yes | crates, balls |
| kinematic | yes | yes, `isKinematic` on | lifts, doors that your code moves |

A **kinematic** body is moved by you and ignores forces, but it pushes dynamic bodies. Use one for a moving platform. Do not move a collider without a Rigidbody during the game, because the physics treats it as part of the fixed world.

Prefer simple shapes. Three boxes are cheaper and more stable than one mesh collider. A mesh collider on a dynamic body must be **convex**, which means without dents.

### Moving a body

```csharp
using UnityEngine;

[RequireComponent(typeof(Rigidbody))]
public class Rover : MonoBehaviour
{
    [SerializeField] private float maxSpeed = 6f;
    [SerializeField] private float acceleration = 20f;
    private Rigidbody body;
    private Vector3 wanted;

    private void Awake() => body = GetComponent<Rigidbody>();

    public void SetDirection(Vector3 direction) =>
        wanted = Vector3.ClampMagnitude(direction, 1f) * maxSpeed;

    private void FixedUpdate()
    {
        Vector3 current = body.linearVelocity;
        Vector3 change = wanted - new Vector3(current.x, 0f, current.z);
        change = Vector3.ClampMagnitude(change, acceleration * Time.deltaTime);
        body.AddForce(change, ForceMode.VelocityChange);
    }
}
```

`linearVelocity` is the speed in meters per second. Before Unity 6 it was called `velocity`. The code changes the speed only on the ground plane and leaves falling to gravity.

| ForceMode | Effect | Uses mass |
|---|---|---|
| `Force` | steady push, over time | yes |
| `Acceleration` | steady push, over time | no |
| `Impulse` | one kick | yes |
| `VelocityChange` | one kick | no |

Never set `transform.position` of a dynamic body in each frame. It jumps to the new place without a check, so it can end up inside a wall. Use forces, or `MovePosition` for kinematic bodies.

### Collision or trigger

Two solid colliders bump into each other and send **collision** messages. If `Is Trigger` is on, things pass through, and you get **trigger** messages. Triggers are for zones: a coin, a door sensor, a finish line.

```csharp
private void OnCollisionEnter(Collision collision)
{
    float force = collision.relativeVelocity.magnitude;
    if (force > 8f) Break();
}

private void OnTriggerEnter(Collider other)
{
    if (other.TryGetComponent(out Player player)) player.AddCoin();
}
```

There are also versions with `Stay` and `Exit`. If a message does not arrive, go through this list:

1. Do both objects have a collider?
2. Does at least one have a Rigidbody? For collisions, it must be a dynamic one.
3. Is `Is Trigger` set as your method expects?
4. Is the spelling exact? For 2D physics, the names end in `2D`, as in `OnTriggerEnter2D`, and the components are different ones too.
5. Are the two **layers** allowed to touch in the collision matrix of the project settings?

A layer is one of 32 groups. With the matrix you can say, for example, that bullets of the player never touch the player.

### Fast objects

In one step of 0.02 seconds, a bullet at 200 meters per second moves 4 meters. It is before the wall in one step and behind it in the next. This is **tunneling**. Set the collision detection of the body to `Continuous Dynamic`, or use a ray.

### Rays

A **raycast** asks: what is the first thing on this line?

```csharp
[SerializeField] private LayerMask visibleLayers;

public bool HasClearView(Vector3 eye, Transform target, float range)
{
    Vector3 way = target.position - eye;
    if (way.magnitude > range) return false;
    bool found = Physics.Raycast(
        eye, way.normalized, out RaycastHit hit, range, visibleLayers);
    return found && hit.transform == target;
}
```

`RaycastHit` contains the point, the distance, the collider and the **normal**, the direction at a right angle to the surface. The mask limits the test to certain layers. Without it, the ray often hits the one who sends it. `Debug.DrawRay` shows the line in the Scene window.

Relatives are `SphereCast`, a thick ray, and `OverlapSphere`, which gives all colliders around a point, for example for an explosion. To find what the mouse points at, use `Camera.main.ScreenPointToRay(position)`.

### Exercise

A character may jump only when it stands on something. Write `IsGrounded()` for an object whose origin is at its feet.

### Solution

```csharp
[SerializeField] private LayerMask groundLayers;

private bool IsGrounded()
{
    Vector3 start = transform.position + Vector3.up * 0.3f;
    return Physics.SphereCast(
        start, 0.2f, Vector3.down, out _, 0.2f, groundLayers);
}
```

The ball with a radius of 0.2 starts above the ground and moves down by 0.2, so it reaches 0.1 below the feet. A thin ray in the middle would fail at the edge of a platform. The layer of the player is not in the mask, so the ball does not find the player.

### Key points

- Colliders give a shape, and a Rigidbody lets the physics move the object.
- Move dynamic bodies with forces in `FixedUpdate`, not through the Transform.
- Trigger messages need one Rigidbody, and collision messages need a dynamic one.
- Use rays with a layer mask for views, shots and ground checks.

### Questions

Question: What is the difference between a collision and a trigger?
Answer: Colliders in a collision block each other and send OnCollision messages with contact data. A trigger lets things pass and only reports them with OnTrigger messages. Zones, pickups and sensors are triggers.

Question: OnCollisionEnter is not called when two objects touch. What do you check?
Answer: Both need colliders that are not triggers, and at least one needs a dynamic Rigidbody. The layers must be allowed to collide. The method must be spelled exactly, and 2D physics needs the version with 2D at the end.

Question: What is a kinematic Rigidbody for?
Answer: It is moved by code or animation and not by forces, but it still takes part in physics and pushes dynamic bodies. Moving platforms and doors are typical. Move it with MovePosition in FixedUpdate.

Question: A fast bullet flies through a thin wall. Why, and what do you do?
Answer: Physics checks positions in steps, and the bullet is before the wall in one step and behind it in the next. Use continuous collision detection, or cast a ray along the path of each step.

## Rotations and coordinate spaces
Position is easy: three numbers that you can add. Rotation is not, and wrong rotation code is one of the most frequent sources of odd behavior.

### Euler angles and quaternions

The Inspector shows rotation as three angles in degrees around x, y and z. These are **Euler angles**. They are easy to read but have faults. The same rotation can be written in several ways, the order of the three turns matters, and when one angle reaches 90 degrees, two axes fall together. This last problem is called **gimbal lock**.

Unity therefore stores rotation as a **quaternion**. Any rotation is one turn by one angle around one axis. A quaternion holds this axis and angle in four numbers: x, y and z are the axis times the sine of half the angle, and w is the cosine of half the angle. For a turn of 90 degrees around y this gives (0, 0.707, 0, 0.707).

You do not write these numbers yourself. In particular, **never change `transform.rotation.y` as if it were an angle**. It is a part of the four numbers. Use the functions:

| Function | Gives |
|---|---|
| `Quaternion.Euler(0, 90, 0)` | a rotation from angles in degrees |
| `Quaternion.AngleAxis(90, Vector3.up)` | from an angle and an axis |
| `Quaternion.LookRotation(way)` | the rotation that looks along `way` |
| `Quaternion.FromToRotation(a, b)` | the turn that brings direction a to b |
| `Quaternion.RotateTowards(from, to, degrees)` | a step toward a goal |
| `Quaternion.Slerp(from, to, t)` | a blend on the shortest way |
| `Quaternion.identity` | no rotation |

### Combining rotations

You multiply quaternions, and the order counts. A quaternion times a vector turns the vector.

```csharp
Quaternion turn = Quaternion.AngleAxis(30f, Vector3.up);

transform.rotation = transform.rotation * turn; // around its own up axis
transform.rotation = turn * transform.rotation; // around the up axis of the world

Vector3 side = Quaternion.Euler(0f, 90f, 0f) * transform.forward;
```

In a product, the rotation on the right is applied first. If you add the turn on the right, it happens in the object's own space. On the left, it happens in the world. For an upright figure, both look the same. For a plane that lies on its side, they do not.

### A turret that turns smoothly

```csharp
using UnityEngine;

public class Turret : MonoBehaviour
{
    [SerializeField] private Transform target;
    [SerializeField] private float degreesPerSecond = 120f;

    private void Update()
    {
        Vector3 way = target.position - transform.position;
        way.y = 0f;
        if (way == Vector3.zero) return;
        Quaternion goal = Quaternion.LookRotation(way);
        transform.rotation = Quaternion.RotateTowards(
            transform.rotation, goal, degreesPerSecond * Time.deltaTime);
        bool ready = Quaternion.Angle(transform.rotation, goal) < 5f;
        if (ready) Shoot();
    }
}
```

`LookRotation` with a zero vector prints an error message, so the code checks first. `RotateTowards` turns with constant speed and stops exactly at the goal.

For a camera with the mouse, keep the two angles as your own numbers. Add to them, limit the vertical one and create the rotation anew:

```csharp
yaw += look.x * sensitivity;
pitch = Mathf.Clamp(pitch - look.y * sensitivity, -80f, 80f);
transform.rotation = Quaternion.Euler(pitch, yaw, 0f);
```

Do not read `transform.eulerAngles` and add to it. After -10 it may return 350, and your limit then fails.

### Local and world space

If an object is a child of another, it has two sets of values. `localPosition` and `localRotation` are relative to the parent. `position` and `rotation` are in the world. The Inspector shows the local ones.

Behind this is a **matrix**, a table of 4 by 4 numbers that holds movement, rotation and scale of one object. The matrix of the parent times the matrix of the child gives the place in the world. That is why a whole tree of objects moves when you move its root. You can read it as `transform.localToWorldMatrix`, but these functions are usually enough:

| Function | Converts | Affected by |
|---|---|---|
| `transform.TransformPoint(p)` | point, local to world | position, rotation, scale |
| `transform.InverseTransformPoint(p)` | point, world to local | the same |
| `transform.TransformDirection(d)` | direction, local to world | rotation only |
| `transform.InverseTransformDirection(d)` | direction, world to local | rotation only |

Local space often makes questions simple. "Is the player to my left?" In the world this needs angles. In local space, look at the sign of x:

```csharp
Vector3 local = transform.InverseTransformPoint(player.position);
bool isLeft = local.x < 0f;
bool isAhead = local.z > 0f;
```

### The pivot problem

A door must turn around its hinge and not around its middle. Create an empty GameObject at the hinge, make the door a child of it, and turn the parent. This trick works for everything that turns around the wrong point.

Keep the scale of parent objects at 1. If a parent has different scales for its axes, its turned children are skewed, and colliders no longer fit.

### Exercise

Write `Door` with `Toggle()`. The door opens by 90 degrees around the hinge within one second. A second call in the middle turns it back.

### Solution

```csharp
using UnityEngine;

public class Door : MonoBehaviour
{
    [SerializeField] private float openAngle = 90f;
    private Quaternion closed;
    private bool isOpen;

    private void Awake() => closed = transform.localRotation;

    public void Toggle() => isOpen = !isOpen;

    private void Update()
    {
        Quaternion goal = isOpen
            ? closed * Quaternion.Euler(0f, openAngle, 0f)
            : closed;
        transform.localRotation = Quaternion.RotateTowards(
            transform.localRotation, goal, openAngle * Time.deltaTime);
    }
}
```

The goal is always calculated from the stored rest position, so errors cannot add up. `localRotation` keeps the door right in a house that is itself turned. Because each frame only makes a step toward the present goal, a call in the middle needs no special code.

### Key points

- Unity stores rotations as quaternions. Create them with functions, and never edit their four numbers.
- In a product, the right rotation is applied first. On the right means around the own axis.
- Keep your own yaw and pitch for cameras instead of reading `eulerAngles`.
- Local space makes many questions simple, and an empty parent solves wrong pivots.

### Questions

Question: Why does Unity use quaternions and not Euler angles inside?
Answer: Quaternions have no gimbal lock, combine by multiplication and can be blended on the shortest way with constant speed. Euler angles are kept for people in the Inspector, because they are easy to read.

Question: What is wrong with transform.rotation.y += 10?
Answer: First, C# does not compile it, because rotation returns a copy of a struct. Second, y is not an angle but one part of a quaternion. Use transform.Rotate(0, 10, 0) or multiply by Quaternion.Euler(0, 10, 0).

Question: What is the difference between a * b and b * a for rotations?
Answer: The right one is applied first. rotation * delta turns the object around its own axes, and delta * rotation turns it around the axes of the world. For an object that is already tilted, the results differ.

Question: How do you find out if a point is to the left of an object?
Answer: Convert the point to the object's local space with InverseTransformPoint and look at the sign of x. Negative means left. The dot product with transform.right gives the same answer.

## Coroutines, async methods and events
Much in a game takes time: a fade, a delay before the next wave, a download. And much must be told to others: the player was hit, so the health bar, the sound and the score all react.

### Coroutines

A **coroutine** is a method that can pause and go on later. It returns `IEnumerator`, and each `yield return` says when to continue.

```csharp
using System.Collections;
using UnityEngine;

public class Fader : MonoBehaviour
{
    [SerializeField] private CanvasGroup group;
    private Coroutine running;

    public void FadeTo(float goal, float seconds)
    {
        if (running != null) StopCoroutine(running);
        running = StartCoroutine(Fade(goal, seconds));
    }

    private IEnumerator Fade(float goal, float seconds)
    {
        float start = group.alpha;
        for (float t = 0f; t < seconds; t += Time.unscaledDeltaTime)
        {
            group.alpha = Mathf.Lerp(start, goal, t / seconds);
            yield return null;
        }
        group.alpha = goal;
    }
}
```

| Statement | Continues |
|---|---|
| `yield return null` | in the next frame |
| `yield return new WaitForSeconds(2)` | after 2 seconds of game time |
| `yield return new WaitForSecondsRealtime(2)` | after 2 real seconds, also in a pause |
| `yield return new WaitForFixedUpdate()` | after the next physics step |
| `yield return new WaitUntil(() => ready)` | when the condition is true |
| `yield return StartCoroutine(Other())` | when the other one has ended |
| `yield break` | not at all, it ends here |

The last line, `group.alpha = goal`, matters. The loop ends when t passes the limit, so without this line the fade might stop at 0.98. Stopping the old run first prevents two fades from fighting.

### Three facts that are asked again and again

- A coroutine is **not a thread**. It runs on the main thread. A slow calculation in it freezes the game.
- It belongs to the MonoBehaviour that started it. If the GameObject is deactivated or destroyed, the coroutine stops, and the rest never runs. Disabling only the component does not stop it.
- `StartCoroutine` returns at once. The code after it does not wait.

### Async methods

C# has `async` and `await`. Unity continues such methods on the main thread. Since Unity 6, the type `Awaitable` fits this to the game.

```csharp
using System;
using System.Threading;
using UnityEngine;

public class Countdown : MonoBehaviour
{
    [SerializeField] private TMPro.TMP_Text label;

    private async void Start()
    {
        try
        {
            await Run(3, destroyCancellationToken);
        }
        catch (OperationCanceledException)
        {
            // the object was destroyed, nothing to do
        }
    }

    private async Awaitable Run(int from, CancellationToken token)
    {
        for (int i = from; i > 0; i--)
        {
            label.text = i.ToString();
            await Awaitable.WaitForSecondsAsync(1f, token);
        }
        label.text = "Go";
    }
}
```

The advantages over coroutines: an async method can return a value, `try` and `catch` work across the pauses, and `await Awaitable.BackgroundThreadAsync()` moves a calculation to another thread. After that you may not touch Unity objects until `await Awaitable.MainThreadAsync()`.

The danger: an async method is **not** stopped when the object is destroyed. Without the token, the code goes on and touches a dead label. So always pass `destroyCancellationToken`. Do not wait twice for the same `Awaitable`, because Unity reuses these objects.

### Events

If the player calls the health bar, the sound and the score directly, it must know all of them. With an **event**, the player only announces what happened. Whoever is interested subscribes.

```csharp
using System;
using UnityEngine;

public class Health : MonoBehaviour
{
    [SerializeField] private int max = 100;
    public event Action<int, int> Changed;
    public event Action Died;
    private int current;

    private void Awake() => current = max;

    public void TakeDamage(int amount)
    {
        if (current == 0 || amount <= 0) return;
        current = Mathf.Max(0, current - amount);
        Changed?.Invoke(current, max);
        if (current == 0) Died?.Invoke();
    }
}

public class HealthBar : MonoBehaviour
{
    [SerializeField] private Health health;
    [SerializeField] private UnityEngine.UI.Image fill;

    private void OnEnable() => health.Changed += Show;
    private void OnDisable() => health.Changed -= Show;
    private void Show(int now, int max) => fill.fillAmount = (float)now / max;
}
```

`OnEnable` and `OnDisable` form a pair. If you forget to unsubscribe, the event keeps the destroyed bar alive and calls it later. This gives a `MissingReferenceException`. With static events it is worse, because they live as long as the program.

`(float)now / max` needs the cast. Two whole numbers divided give a whole number, so the bar would be either full or empty.

A `UnityEvent` is a second kind. It appears in the Inspector, so a designer can connect a button to a method without code. It is slower, and connections are harder to find in the code. Use it at the edges, and C# events between scripts.

### Exercise

A player who is hit cannot be hit again for 1 second and blinks during this time. Write the part for the blinking and the protection.

### Solution

```csharp
private bool isProtected;

public void Hit(int damage)
{
    if (isProtected) return;
    health.TakeDamage(damage);
    StartCoroutine(Protect());
}

private IEnumerator Protect()
{
    isProtected = true;
    for (int i = 0; i < 5; i++)
    {
        body.enabled = false;
        yield return new WaitForSeconds(0.1f);
        body.enabled = true;
        yield return new WaitForSeconds(0.1f);
    }
    isProtected = false;
}
```

`body` is the Renderer. If the object is deactivated in the middle, the coroutine stops and `isProtected` stays true, so the player could never be hit again. Reset both values in `OnEnable`.

### Key points

- Coroutines pause a method on the main thread. They are not threads.
- They stop when their GameObject is deactivated or destroyed. Async methods do not, so pass a cancellation token.
- Events let one object announce something without knowing the listeners.
- Subscribe in `OnEnable` and unsubscribe in `OnDisable`.

### Questions

Question: You move a slow path search into a coroutine, but the game still freezes. Why?
Answer: A coroutine runs on the main thread. It only helps if the work is cut into small parts with a yield between them. Otherwise use a job or a background thread for the calculation and return with the result.

Question: What happens to a coroutine when its GameObject is deactivated?
Answer: It stops and does not go on when the object is activated again. Code after the last yield never runs, so values that it should have reset stay wrong. Disabling only the script does not stop it.

Question: What is the main difference between a coroutine and an async method in Unity?
Answer: A coroutine belongs to a MonoBehaviour and ends with it, but cannot return a value or catch errors well. An async method can do both, but goes on after the object is destroyed unless you use a cancellation token.

Question: Why must you unsubscribe from events?
Answer: The event holds a reference to the listener. The destroyed listener stays in memory and is still called, which leads to errors when it touches its GameObject. Pair the subscription in OnEnable with the removal in OnDisable.

## ScriptableObjects, saving and structure
As a game grows, two questions come up. Where do the values of a hundred weapons live? And how does the game remember what the player has reached?

### ScriptableObjects

A **ScriptableObject** is a data object that is saved as an asset and not in a scene.

```csharp
using UnityEngine;

[CreateAssetMenu(menuName = "Game/Weapon")]
public class WeaponData : ScriptableObject
{
    [SerializeField] private string displayName;
    [SerializeField, Min(1)] private int damage = 10;
    [SerializeField, Min(0.05f)] private float cooldown = 0.5f;

    public string DisplayName => displayName;
    public int Damage => damage;
    public float Cooldown => cooldown;
}
```

The attribute adds an entry to the Create menu. A designer makes `Bow`, `Sword` and `Hammer` as assets and sets the numbers. A script refers to one with a normal serialized field.

- A hundred enemies with the same weapon refer to **one** object. With normal fields, each has its own copy.
- Balancing the game needs no code and no opened scene.
- Two people can edit two weapons without a conflict in version control.

> Treat these assets as read-only while the game runs. In the editor, a change by code stays in the asset after you stop. In a built game, it is lost when the program ends. So current health or ammunition belong in the component, never in the asset.

### Saving

Never save GameObjects. Save a small class with plain data, and rebuild the objects from it.

```csharp
using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

[Serializable]
public class SaveData
{
    public int version = 1;
    public int coins;
    public Vector3 position;
    public List<string> openedChests = new();
}

public static class SaveFile
{
    private static string FullPath =>
        Path.Combine(Application.persistentDataPath, "save.json");

    public static void Write(SaveData data)
    {
        string temporary = FullPath + ".tmp";
        File.WriteAllText(temporary, JsonUtility.ToJson(data, true));
        if (File.Exists(FullPath)) File.Replace(temporary, FullPath, null);
        else File.Move(temporary, FullPath);
    }

    public static SaveData Read()
    {
        if (!File.Exists(FullPath)) return new SaveData();
        try
        {
            string json = File.ReadAllText(FullPath);
            return JsonUtility.FromJson<SaveData>(json) ?? new SaveData();
        }
        catch (Exception error)
        {
            Debug.LogError($"The save file is damaged: {error.Message}");
            return new SaveData();
        }
    }
}
```

- `persistentDataPath` is a folder that survives updates. The path differs per system, so never write it yourself.
- Writing to a second file first means that a crash cannot destroy the old save.
- `version` lets you convert old saves after a change.
- Chests have a text id. An index or a name in the scene changes when somebody edits the level.

`JsonUtility` is fast and simple. It saves public fields and fields with `[SerializeField]`, but no properties, no dictionaries and no plain list at the top. For more, use the Newtonsoft JSON package. Never use the old `BinaryFormatter`. A manipulated file can run code through it.

`PlayerPrefs` stores single numbers and texts, such as the volume. It is not made for progress. And everything on the player's device can be changed by the player. If a score matters to others, a server must check it.

### Keeping scripts small

A `Player` class with 2,000 lines is a typical sight. Split it by reason for change: `PlayerInput` reads the wishes, `PlayerMover` moves, `Health` counts, `PlayerAnimation` shows. Each is a component.

Go one step further for rules. Put them into plain C# classes without `MonoBehaviour`. These are easy to test and do not need a scene.

```csharp
using System;
using System.Collections.Generic;

var bag = new Inventory(capacity: 3);
Console.WriteLine(bag.TryAdd("arrow", 2));
Console.WriteLine(bag.TryAdd("apple", 2));
Console.WriteLine(bag.Count("arrow"));

public class Inventory
{
    private readonly Dictionary<string, int> items = new();
    private readonly int capacity;
    private int used;

    public Inventory(int capacity) => this.capacity = capacity;

    public int Count(string id) => items.GetValueOrDefault(id);

    public bool TryAdd(string id, int amount)
    {
        if (amount <= 0 || used + amount > capacity) return false;
        items[id] = Count(id) + amount;
        used += amount;
        return true;
    }
}
```

Output:
```text
True
False
2
```

### States

Many `bool` fields such as `isJumping`, `isAttacking` and `isDead` allow combinations that make no sense. A **state machine** has exactly one state at a time. For small cases, an `enum` and a `switch` are enough.

```csharp
private enum State { Patrol, Chase, Attack }
private State state = State.Patrol;

private void Update()
{
    float distance = Vector3.Distance(transform.position, player.position);
    state = state switch
    {
        State.Patrol when distance < 8f => State.Chase,
        State.Chase when distance < 1.5f => State.Attack,
        State.Chase when distance > 12f => State.Patrol,
        State.Attack when distance > 2f => State.Chase,
        _ => state,
    };
}
```

The enemy begins to chase at 8 meters and gives up at 12. The gap stops it from switching back and forth at one limit. With many states, make a class for each, with methods for entering, updating and leaving.

### Exercise

A game saves only `coins`. In version 2, players get `gems` too, and each player should start with 1 gem per 100 coins from an old save. Write the conversion.

### Solution

```csharp
public static SaveData Upgrade(SaveData data)
{
    if (data.version < 2)
    {
        data.gems = data.coins / 100;
        data.version = 2;
    }
    return data;
}
```

Add `public int gems;` to `SaveData` and set the starting value of `version` in new saves to 2. An old file contains `"version": 1`, which overwrites that start value. If the first release had no version field at all, a missing value could not be told from a new save, so include it from the first day.

### Key points

- ScriptableObjects hold shared, fixed data as assets. Changing values belong in components.
- Save plain data with a version number to `persistentDataPath`, through a second file.
- Put rules into plain C# classes, and keep MonoBehaviours thin.
- One state at a time is safer than many bool fields.

### Questions

Question: Why should the current health of an enemy not be stored in its ScriptableObject?
Answer: All enemies of this type share the asset, so one hit would change them all. In the editor, the change would even stay after play mode. The asset holds the maximum, and the component of each enemy holds the present value.

Question: How do you save the progress of a game?
Answer: I collect the state in a serializable class with a version, turn it into JSON and write it to persistentDataPath, through a temporary file. When loading, I handle a missing or damaged file, upgrade old versions and then rebuild the scene from the data.

Question: What can JsonUtility not do?
Answer: It ignores properties and dictionaries and cannot write a list as the top element. It works with the fields that Unity can serialize. For other data, use the Newtonsoft package or convert to lists of simple classes.

Question: What is the advantage of a state machine over several bool fields?
Answer: Exactly one state is active, so impossible combinations cannot occur. The allowed changes are in one place, and it is clear what happens on entering and leaving a state.

## Interface, animation and sound
Physics and rules make a game work. Feedback makes it feel good. This lesson covers what the player sees and hears.

### The interface

Unity has two systems. **uGUI** builds the interface from GameObjects on a `Canvas`. It is the most common one in existing games. **UI Toolkit** describes it with files similar to HTML and CSS. It suits large menus and editor tools. This course shows uGUI.

Every element has a `RectTransform`. Its **anchors** say to which part of the parent it is attached, from 0 to 1. A health bar with both anchors in the upper left corner stays there on every screen. If the anchors are apart, the element stretches with the parent.

Set the `Canvas Scaler` to "Scale With Screen Size" with a reference such as 1920 by 1080. Otherwise your buttons are tiny on a sharp phone. On phones, also respect `Screen.safeArea`, or the camera cutout hides a button.

```csharp
using TMPro;
using UnityEngine;
using UnityEngine.UI;

public class ScoreView : MonoBehaviour
{
    [SerializeField] private TMP_Text label;
    [SerializeField] private Button restart;
    [SerializeField] private GameSession session;

    private void OnEnable()
    {
        session.ScoreChanged += Show;
        restart.onClick.AddListener(session.Restart);
        Show(session.Score);
    }

    private void OnDisable()
    {
        session.ScoreChanged -= Show;
        restart.onClick.RemoveListener(session.Restart);
    }

    private void Show(int score) => label.text = $"Score {score}";
}
```

The text changes only when the score changes, not in `Update`. The rules in `GameSession` know nothing about the label. For text, always use **TextMeshPro**, which stays sharp at every size.

If a button does not react, check these: is there an `EventSystem` in the scene? Does the canvas have a `Graphic Raycaster`? Does an invisible image lie on top? Turn off `Raycast Target` on everything that is not meant to be clicked.

### Animation

An **animation clip** stores values over time. The `Animator` component plays clips and moves between them, controlled by a state machine that you draw in the Animator window.

```csharp
using UnityEngine;

public class PlayerAnimation : MonoBehaviour
{
    private static readonly int Speed = Animator.StringToHash("Speed");
    private static readonly int Jump = Animator.StringToHash("Jump");
    [SerializeField] private Animator animator;
    [SerializeField] private CharacterController body;

    private void Update()
    {
        Vector3 flat = body.velocity;
        flat.y = 0f;
        animator.SetFloat(Speed, flat.magnitude, 0.1f, Time.deltaTime);
    }

    public void PlayJump() => animator.SetTrigger(Jump);
}
```

- **Parameters** connect code and state machine: `Float`, `Int`, `Bool` and `Trigger`. A trigger is reset when a transition has used it.
- **Transitions** have conditions. Turn off `Has Exit Time` for reactions that should start at once, or the figure finishes its present clip first.
- A **blend tree** mixes clips by a value, for example standing, walking and running by `Speed`.
- `StringToHash` turns the name into a number once. It is faster and keeps the text in one place.
- An **animation event** calls a method at a certain moment of a clip, such as the sound of a step.
- With **root motion**, the clip moves the object. Without it, your code does. Choose one, or both will fight.

For simple movements of a door or a button, a few lines of code or a tweening library are easier than an Animator.

### Sound

An `AudioSource` plays an `AudioClip`, and one `AudioListener`, usually on the camera, hears it. `Play` starts the clip of the source and stops what this source played before. `PlayOneShot(clip)` plays it on top, so quick sounds do not cut each other off.

`Spatial Blend` decides if a sound comes from its place in the world, at 1, or is equally loud everywhere, at 0. Music and menus use 0. An `AudioMixer` groups sources, so the player can set music and effects separately. The mixer counts in decibels, and a slider from 0 to 1 must be converted:

```csharp
public void SetMusicVolume(float share)
{
    float decibel = Mathf.Log10(Mathf.Max(share, 0.0001f)) * 20f;
    mixer.SetFloat("MusicVolume", decibel);
}
```

A sound that repeats many times becomes annoying. Vary the pitch a little: `source.pitch = Random.Range(0.95f, 1.05f)`.

### Feedback with little effort

A hit feels stronger if several small things happen within a tenth of a second: a flash of white, a sound, a small shake of the camera, a few particles from a `ParticleSystem`, and a very short stop of time. Offer a switch for shaking and flashing, because some players feel unwell or are at risk from them.

### Exercise

The sound of a coin does not play when the coin is collected. The code is `sound.Play(); Destroy(gameObject);`, and the AudioSource is on the coin. Explain, and give two solutions.

### Solution

`Destroy` removes the GameObject at the end of the frame, together with its AudioSource, so the sound ends before you hear it. First solution: `AudioSource.PlayClipAtPoint(clip, transform.position)`, which creates a temporary object for the sound. Second solution: a central sound object with one AudioSource, which the coin asks to play the clip with `PlayOneShot`. The second creates no objects and is better for many coins.

### Key points

- Anchors and the Canvas Scaler make an interface fit all screens.
- Change texts on events, not in every frame.
- The Animator is a state machine that code controls through parameters.
- `PlayOneShot` plays sounds on top of each other, and a sound dies with its GameObject.

### Questions

Question: How do you make a user interface fit different screens?
Answer: Set the Canvas Scaler to scale with the screen size from a reference resolution, and set the anchors of each element to the corner or edge where it belongs. On phones, keep important parts inside the safe area. Then test wide and narrow formats.

Question: A button does not react to clicks. What do you check?
Answer: The scene needs an EventSystem that fits the input package, and the canvas needs a Graphic Raycaster. Another element, perhaps transparent, may lie on top and catch the click. The button may also be not interactable, or a CanvasGroup blocks it.

Question: What is a blend tree?
Answer: It is a state in the Animator that mixes several clips by the value of a parameter. For example, a speed of 0 shows standing, 2 walking and 6 running, and values between give a smooth mix.

Question: Why use Animator.StringToHash?
Answer: The Animator uses numbers for its parameters inside. Converting the name once avoids doing it on each call and keeps the name in one constant, so a typing error can occur in only one place.

## Cameras, materials, light and 2D
What the player sees is the work of cameras, materials and light. You do not need to be an artist, but you must know the switches.

### Cameras

A camera has a **field of view** and two limits, the **near** and **far** clipping planes. Things outside are not drawn. For 2D games it uses the **orthographic** projection, in which distance does not change the size.

Writing a good follow camera is hard. The package **Cinemachine** does it. You place virtual cameras, each with a target and rules, and the real camera moves to the one with the highest priority, with a soft blend. It handles smooth following, borders, shaking and avoiding walls.

`Camera.main` finds the camera with the tag `MainCamera`. Keep the result if you need it in many places.

### Materials and shaders

A **material** holds the look of a surface: color, textures, metal or not, smooth or rough. It belongs to a **shader**, the program on the graphics card that calculates the pixels. In URP, the usual one is `Lit`. If everything is pink, the shader does not fit the render pipeline, or it has an error. Convert old materials with the render pipeline converter.

```csharp
private static readonly int BaseColor = Shader.PropertyToID("_BaseColor");

public void Flash(Renderer target) =>
    target.material.SetColor(BaseColor, Color.white);
```

Mind the difference: `renderer.material` makes a **copy** for this one object at the first access. You must destroy this copy yourself later. `renderer.sharedMaterial` is the asset itself. A change to it affects all objects, and in the editor it stays after play mode.

With **Shader Graph** you build shaders by connecting boxes, without writing code. It is a good way to water, glowing edges or a dissolve effect.

### Light

| Kind | Calculated | Good for |
|---|---|---|
| Realtime | in each frame | sun with moving shadows, torches |
| Baked | once in the editor, stored in **lightmaps** | rooms and still objects |
| Mixed | both | a sun with baked light on still things |

Baked light costs almost nothing in the game and includes light that bounces from walls. But moving objects do not receive it from lightmaps. They take it from **light probes**, points in space at which the light was measured. Still objects must be marked as static for baking.

If something looks wrong, check the quality settings of the URP asset first: distance and resolution of shadows, number of extra lights per object, and post-processing. Effects such as **bloom** and color correction are set in a `Volume`.

### 2D games

Unity's 2D tools use the same ideas with other components.

| 3D | 2D |
|---|---|
| `MeshRenderer` | `SpriteRenderer` |
| `Rigidbody`, `BoxCollider` | `Rigidbody2D`, `BoxCollider2D` |
| `OnTriggerEnter(Collider)` | `OnTriggerEnter2D(Collider2D)` |
| `Physics.Raycast` | `Physics2D.Raycast` |

The two physics worlds do not see each other. A 2D collider never touches a 3D one.

- **Pixels per unit** in the import settings says how many pixels of a picture make one unit. Use the same value for all pictures.
- **Sorting layers** and the order in the layer decide what is in front, not z.
- A **Tilemap** lets you paint levels from tiles on a grid. A `TilemapCollider2D` with a `CompositeCollider2D` joins the tiles into one outline. This also removes the small edges at which a rolling ball or a running player gets stuck.
- For pixel art, set the filter to Point and turn compression off.

### Finding a way

For enemies that walk around walls, bake a **NavMesh**, the walkable area of a level. A `NavMeshAgent` finds the path and follows it. This needs the AI Navigation package.

```csharp
using UnityEngine;
using UnityEngine.AI;

[RequireComponent(typeof(NavMeshAgent))]
public class Hunter : MonoBehaviour
{
    [SerializeField] private Transform target;
    private NavMeshAgent agent;
    private float nextSearch;

    private void Awake() => agent = GetComponent<NavMeshAgent>();

    private void Update()
    {
        if (Time.time < nextSearch) return;
        nextSearch = Time.time + 0.25f;
        agent.SetDestination(target.position);
    }
}
```

A new path four times per second is enough. In every frame, it would be wasted work. Do not also move the agent by a Rigidbody or by your own code, because the two would fight.

### Exercise

You want 200 crates of the same material. Each crate that is hit should turn darker, and only this crate. A colleague wrote `sharedMaterial.color *= 0.8f`. What happens, and what do you do?

### Solution

All 200 crates get darker, since they share one asset, and in the editor the asset even stays dark after the game ends. Use `renderer.material` for the crate that was hit. Unity then makes a copy for it. Destroy the copy in `OnDestroy` with `Destroy(renderer.material)`. If many crates are hit, this makes many copies. Then a few prepared materials for the stages of damage are better, because crates with the same material can still be drawn together.

### Key points

- `renderer.material` creates a copy for one object, and `sharedMaterial` changes the asset for all.
- Pink objects have a shader that does not fit the render pipeline.
- Bake light for still objects and use light probes for moving ones.
- 2D has its own renderers, bodies and messages, and the order comes from sorting layers.

### Questions

Question: What is the difference between material and sharedMaterial?
Answer: sharedMaterial is the asset that all objects use, so a change is seen everywhere and stays in the editor. Reading material creates a copy for this renderer. The copy must be destroyed later and can prevent objects from being drawn together.

Question: All objects are pink after you changed the project settings. Why?
Answer: The shaders of the materials do not work with the active render pipeline. Convert the materials to the shaders of the new pipeline, and check custom shaders by hand.

Question: When do you use baked light?
Answer: For light and objects that do not move. The result is stored in textures, looks soft because it includes bounced light, and costs very little while the game runs. Moving objects get their light from probes or from realtime light.

Question: Why does a 2D character get stuck on a flat floor made of tiles?
Answer: Each tile has its own collider, and tiny height differences at the borders act like steps. A CompositeCollider2D joins the tiles into one outline. A capsule shape for the character also helps.
