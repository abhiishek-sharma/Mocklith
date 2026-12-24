---
title: First steps in Unity
level: basic
---

## The editor, GameObjects and components
A game needs pictures, sound, physics, input and much more, on many kinds of devices. A **game engine** brings all of this ready to use. **Unity** is such an engine. You arrange things in a visual editor and write their behavior in the language **C#**. This course assumes that you know the basics of C#: variables, methods, classes and lists.

### Setup

Install the **Unity Hub**. It manages versions of the editor and your projects. Choose a version marked LTS, which stands for long-term support, because it receives corrections for a long time. Create a project from the template "Universal 3D" or "Universal 2D". Both use the **Universal Render Pipeline**, or URP, the usual system for drawing. Also install a code editor with C# support.

A team must use the same editor version. Opening a project with a newer one changes its files, and there is no simple way back.

### The windows of the editor

| Window | Shows |
|---|---|
| Scene | the world while you build it |
| Game | what the player's camera sees |
| Hierarchy | all objects of the open scene as a tree |
| Inspector | the values of the selected object |
| Project | the files of your project |
| Console | messages, warnings and errors |

The Play button starts the game inside the editor. **Changes that you make to scene objects while the game runs are lost when you stop.** Everybody loses work this way once. Give the play mode a tint in the preferences, so you always see it.

### GameObjects and components

A **scene** is a level or a screen. It consists of **GameObjects**. A GameObject alone does almost nothing. It is a container for **components**, and each component adds one ability.

- `Transform` holds position, rotation and scale. Every GameObject has exactly one.
- `MeshFilter` and `MeshRenderer` make a 3D shape visible, `SpriteRenderer` a 2D picture.
- `Collider` gives a shape for contacts, and `Rigidbody` makes physics move the object.
- `Camera`, `Light` and `AudioSource` do what their names say.
- Your own scripts are components too.

So a lamp in a game is not a class `Lamp` that inherits from many others. It is a GameObject with a mesh, a light, a sound and perhaps a script. This is **composition**: you combine small parts instead of building deep class trees.

### Your first script

Create a C# script named `Spinner` in the Project window, and drag it on a cube.

```csharp
using UnityEngine;

public class Spinner : MonoBehaviour
{
    [SerializeField] private float degreesPerSecond = 90f;

    private void Start()
    {
        Debug.Log($"{name} starts to spin");
    }

    private void Update()
    {
        transform.Rotate(0f, degreesPerSecond * Time.deltaTime, 0f);
    }
}
```

- A class that you put on a GameObject inherits from `MonoBehaviour`. The file and the class should have the same name.
- You never call `new Spinner()`. Unity creates the component when the object is loaded.
- Unity calls `Start` once, before the first frame of the object, and `Update` in every frame.
- `[SerializeField]` shows the private field in the Inspector. So a designer can change the speed without touching code. The value in the Inspector wins over the `90f` in the code, which only counts when the component is added.
- `transform` is the Transform of the same object. `Time.deltaTime` is the time since the last frame. The next lesson explains it.
- `Debug.Log` writes to the Console. A click on the message shows the object that sent it, if you pass it: `Debug.Log("text", this)`.

### Reaching other components

```csharp
using UnityEngine;

[RequireComponent(typeof(AudioSource))]
public class Bell : MonoBehaviour
{
    [SerializeField] private Light lamp;
    private AudioSource sound;

    private void Awake()
    {
        sound = GetComponent<AudioSource>();
    }

    public void Ring()
    {
        sound.Play();
        if (lamp != null) lamp.enabled = true;
    }
}
```

There are two good ways to get a reference. For a component on the same object, call `GetComponent` once in `Awake` and keep the result. For something else, make a serialized field and drag the object into it in the Inspector. `RequireComponent` makes the editor add the needed component by itself.

The most common error in Unity is `NullReferenceException`, or its friendlier form `UnassignedReferenceException`. It nearly always means that a field in the Inspector is empty, or that `GetComponent` found nothing. Double-click the message to jump to the line.

### Files that matter

`Assets` holds your files, `Packages` the list of packages and `ProjectSettings` the settings. Unity creates a small `.meta` file next to each asset. It contains a unique id, and scenes use this id to refer to the asset. So always put the `.meta` files into version control, and move files inside the editor and not in the file manager. `Library` is a cache that Unity can build again. Leave it out.

### Exercise

Write a component `Blinker` that turns the light on the same object on and off every half second. The time should be adjustable.

### Solution

```csharp
using UnityEngine;

[RequireComponent(typeof(Light))]
public class Blinker : MonoBehaviour
{
    [SerializeField, Min(0.05f)] private float interval = 0.5f;
    private Light lamp;
    private float timer;

    private void Awake() => lamp = GetComponent<Light>();

    private void Update()
    {
        timer += Time.deltaTime;
        if (timer < interval) return;
        timer -= interval;
        lamp.enabled = !lamp.enabled;
    }
}
```

`timer -= interval` keeps the small rest, so the rhythm stays exact over a long time. Setting it to 0 would lose a few milliseconds each time. `Min` stops the designer from entering 0.

### Key points

- GameObjects are containers, and components give them abilities.
- Scripts inherit from `MonoBehaviour`, and Unity creates them and calls their methods.
- `[SerializeField]` shows a private field in the Inspector, whose value wins over the code.
- Get components once in `Awake`, and keep `.meta` files in version control.

### Questions

Question: What is the difference between a GameObject and a component?
Answer: A GameObject is a container with a name, a place in the hierarchy and a Transform. Components are attached to it and give it abilities, such as being visible, colliding or running your code. You build objects by combining components and not by deep inheritance.

Question: Why use [SerializeField] private instead of a public field?
Answer: Both appear in the Inspector. A private field cannot be changed by other scripts, so the class keeps control over its data. A public field invites other code to change it, which makes errors hard to find.

Question: You changed a default value in the code, but the object still uses the old one. Why?
Answer: The value was saved with the component in the scene or prefab when it was added, and this saved value wins. The default in the code is used only for new components or after Reset in the Inspector.

Question: Why must .meta files be in version control?
Answer: Each contains the unique id of an asset. Scenes and prefabs refer to assets by this id. Without the file, another computer creates a new id, and the references are broken.

## The life of a script and time
You never write the main loop of a Unity game. The engine runs it and calls your methods at fixed moments. If you know these moments, many strange errors explain themselves.

### The order

| Method | Called | Use it to |
|---|---|---|
| `Awake` | once, when the object is loaded | get your own components |
| `OnEnable` | each time the component becomes active | subscribe to events |
| `Start` | once, before the first `Update` | talk to other objects |
| `FixedUpdate` | in fixed steps, with the physics | forces and physical movement |
| `Update` | every frame | input, timers, game logic |
| `LateUpdate` | every frame, after all `Update` calls | cameras that follow something |
| `OnDisable` | when it becomes inactive | unsubscribe |
| `OnDestroy` | when it is removed | free what is left |

The rule behind `Awake` and `Start` is: **in `Awake`, set up yourself; in `Start`, talk to others.** When a scene loads, the `Awake` of every active object runs before any `Start`. But the order among the `Awake` calls of different objects is not something you should rely on. So if A reads a value from B in `Awake`, B may not be ready.

`Awake` runs even if the component is disabled, as long as the GameObject is active. `Start` waits until the component is enabled.

### Frames and time

A frame is one picture. A fast computer may draw 144 per second, an old phone 30. What happens if you move an object by a fixed amount in each `Update`? It moves almost five times as fast on the computer.

`Time.deltaTime` is the time since the last frame in seconds. Speed times time is distance:

```csharp
transform.position += Vector3.right * (speed * Time.deltaTime);
```

The unit of `speed` is now meters per second, on every device. This small program shows the idea in plain C#:

```csharp
using System;

float Travel(int framesPerSecond, float speed)
{
    float position = 0f;
    float deltaTime = 1f / framesPerSecond;
    for (int frame = 0; frame < framesPerSecond; frame++)
        position += speed * deltaTime;
    return position;
}

Console.WriteLine(Travel(2, 4f));
Console.WriteLine(Travel(4, 4f));
Console.WriteLine(Travel(64, 4f));
```

Output:
```text
4
4
4
```

Do **not** multiply by `deltaTime` what already is a change per frame, such as the movement of the mouse, and what happens once, such as the impulse of a jump.

### Update and FixedUpdate

Physics needs equal steps, or it becomes unstable. So it runs in fixed steps of 0.02 seconds by default, 50 times per second. `FixedUpdate` is called before each step. Since frames and steps have different rates, a frame can contain no step, one step or several.

This leads to two rules:

- Apply forces and move rigidbodies in `FixedUpdate`.
- Read button presses in `Update`. "Was pressed in this frame" can be missed in `FixedUpdate`, because perhaps no step runs in that frame.

```csharp
using UnityEngine;
using UnityEngine.InputSystem;

[RequireComponent(typeof(Rigidbody))]
public class Jumper : MonoBehaviour
{
    [SerializeField] private float jumpSpeed = 5f;
    private Rigidbody body;
    private bool wantsJump;

    private void Awake() => body = GetComponent<Rigidbody>();

    private void Update()
    {
        var keyboard = Keyboard.current;
        if (keyboard != null && keyboard.spaceKey.wasPressedThisFrame)
            wantsJump = true;
    }

    private void FixedUpdate()
    {
        if (!wantsJump) return;
        wantsJump = false;
        body.AddForce(Vector3.up * jumpSpeed, ForceMode.VelocityChange);
    }
}
```

`Update` notes the wish, and `FixedUpdate` fulfills it. Inside `FixedUpdate`, `Time.deltaTime` gives the fixed step, so you can use the same name in both.

### Slowing and stopping time

`Time.timeScale = 0` stops the game time: `deltaTime` becomes 0 and `FixedUpdate` is no longer called. `Update` still runs, so a pause menu can react. For the movement in this menu, use `Time.unscaledDeltaTime`. Remember to set the scale back to 1 when you load another scene, because it is a global value.

### Destroying

`Destroy(gameObject)` removes the object at the end of the frame, not at once. `Destroy(this)` removes only the component. After it, a reference in another script compares equal to `null`, although the C# object still exists. A later chapter explains this special case.

### Exercise

A camera follows the player in its `Update`. The picture shakes a little. Explain why, and correct it.

### Solution

```csharp
public class FollowCamera : MonoBehaviour
{
    [SerializeField] private Transform target;
    [SerializeField] private Vector3 offset = new(0f, 5f, -8f);

    private void LateUpdate()
    {
        transform.position = target.position + offset;
    }
}
```

The order of `Update` between two scripts is not fixed for you to see. If the camera runs first, it uses the player's position of the last frame, and the distance changes with each frame. `LateUpdate` runs after every `Update`. If the player is moved by physics, also set `Interpolate` on its Rigidbody, because its position otherwise changes only 50 times per second.

### Key points

- Set up yourself in `Awake`, and use other objects in `Start`.
- Multiply speeds by `Time.deltaTime`, so they do not depend on the frame rate.
- Physics belongs in `FixedUpdate`, and button presses are read in `Update`.
- Cameras follow in `LateUpdate`.

### Questions

Question: What is the difference between Awake and Start?
Answer: Awake runs once when the object is loaded, even if the component is disabled. Start runs once before the first Update and only when the component is enabled. All Awake calls of a loaded scene come before the first Start, so Awake is for your own setup and Start for using others.

Question: What happens if you move an object by a fixed amount in every Update?
Answer: Its speed depends on the frame rate, so it moves faster on a fast device. Multiply the speed by Time.deltaTime, so that the distance per second is the same everywhere.

Question: Why read input in Update and not in FixedUpdate?
Answer: A press is reported for one frame only. In some frames no physics step runs, so FixedUpdate would miss it, and in others it would see it twice. Store the press in Update and use it in the next FixedUpdate.

Question: How do you pause a game, and what keeps running?
Answer: Set Time.timeScale to 0. Then deltaTime is 0, and physics and FixedUpdate stop. Update still runs, as does everything based on unscaled time, so menus can move with unscaledDeltaTime.

## Vectors, movement and input
Nearly every line of gameplay deals with places and directions. For these you need a little math. This lesson teaches it with games in mind.

### Vectors

A `Vector3` holds three numbers: x, y and z. It can be a **position** or a **direction with a length**. In Unity, x points right, y up and z forward, away from you. One unit is one meter. This is a left-handed system, which matters when you exchange models with other tools.

| Operation | Meaning in a game |
|---|---|
| `a + b` | go from a by the step b |
| `target - me` | the way from me to the target |
| `v * 3` | three times as far |
| `v.magnitude` | length, for example a distance |
| `v.normalized` | same direction, length 1 |
| `Vector3.Dot(a, b)` | how much two directions agree |
| `Vector3.Cross(a, b)` | a direction at a right angle to both |

The length comes from the rule of Pythagoras: the root of x*x + y*y + z*z. The following plain C# program calculates by hand what Unity does for you.

```csharp
using System;

var me = (X: 1.0, Z: 2.0);
var target = (X: 4.0, Z: 6.0);

var way = (X: target.X - me.X, Z: target.Z - me.Z);
double distance = Math.Sqrt(way.X * way.X + way.Z * way.Z);
var step = (X: way.X / distance, Z: way.Z / distance);
Console.WriteLine($"distance {distance}");
Console.WriteLine($"direction {step.X} {step.Z}");

var forward = (X: 0.0, Z: 1.0);
double dot = forward.X * step.X + forward.Z * step.Z;
Console.WriteLine(dot > 0 ? "in front" : "behind");
```

Output:
```text
distance 5
direction 0.6 0.8
in front
```

A direction with length 1 is a **unit vector**. To move, multiply it by speed and time. The **dot product** of two unit vectors is 1 for the same direction, 0 for a right angle and -1 for the opposite. Here it answers "is the target in front of me?".

### An enemy that follows

```csharp
using UnityEngine;

public class Chaser : MonoBehaviour
{
    [SerializeField] private Transform target;
    [SerializeField] private float speed = 3f;
    [SerializeField] private float stopDistance = 1.5f;

    private void Update()
    {
        Vector3 way = target.position - transform.position;
        way.y = 0f;
        if (way.sqrMagnitude < stopDistance * stopDistance) return;
        transform.position += way.normalized * (speed * Time.deltaTime);
        transform.forward = way;
    }
}
```

- `way.y = 0f` keeps the enemy on the ground, also if the player jumps.
- `sqrMagnitude` is the length without the root. Comparing squares gives the same answer and is a bit faster.
- Setting `transform.forward` turns the object, so that its z axis points along the way.

`Vector3.MoveTowards(from, to, maxStep)` does a similar step and never goes past the goal.

### Input

Unity's **Input System** package describes what the player wants, not which key is pressed. You define **actions**, such as Move and Jump, and connect them to keys, sticks and touch. New projects contain an asset with common actions.

```csharp
using UnityEngine;
using UnityEngine.InputSystem;

[RequireComponent(typeof(CharacterController))]
public class PlayerMover : MonoBehaviour
{
    [SerializeField] private InputActionReference move;
    [SerializeField] private float speed = 5f;
    private CharacterController controller;

    private void Awake() => controller = GetComponent<CharacterController>();
    private void OnEnable() => move.action.Enable();

    private void Update()
    {
        Vector2 input = move.action.ReadValue<Vector2>();
        Transform view = Camera.main.transform;
        Vector3 forward = Vector3.ProjectOnPlane(view.forward, Vector3.up);
        Vector3 right = Vector3.ProjectOnPlane(view.right, Vector3.up);
        Vector3 way = forward.normalized * input.y + right.normalized * input.x;
        way = Vector3.ClampMagnitude(way, 1f);
        controller.SimpleMove(way * speed);
        if (way.sqrMagnitude > 0.01f) transform.forward = way;
    }
}
```

The stick gives a `Vector2`. Up should mean "away from the camera", so the code uses the directions of the camera. `ProjectOnPlane` removes their upward part, or the player would try to run into the ground.

`ClampMagnitude` solves a famous mistake. Right and forward together give (1, 1), whose length is about 1.41. Without the limit, the player runs 41 percent faster on the diagonal. Limiting is better than `normalized` here, because half a push on the stick should stay half speed.

`CharacterController` is a component for figures. It moves by your command, stops at walls and climbs small steps. `SimpleMove` takes a speed per second and adds gravity itself, so you do not multiply by `deltaTime`.

Older projects use `Input.GetAxis("Horizontal")` and `Input.GetKeyDown`. This is the older Input Manager. You will still see it in many examples.

### Smooth values

`Mathf.Lerp(a, b, t)` returns a point between a and b, where t from 0 to 1 is the share. For following with a soft end, use `Vector3.SmoothDamp` or `Mathf.SmoothDamp`, which keep a speed between frames and do not depend on the frame rate. The often seen `Lerp(position, target, 0.1f)` in each `Update` does depend on it.

### Exercise

A guard sees 10 meters far and has a view of 90 degrees. Write `CanSee(Transform player)`. Ignore walls for now.

### Solution

```csharp
[SerializeField] private float range = 10f;
[SerializeField] private float viewAngle = 90f;

public bool CanSee(Transform player)
{
    Vector3 way = player.position - transform.position;
    if (way.sqrMagnitude > range * range) return false;
    return Vector3.Angle(transform.forward, way) <= viewAngle / 2f;
}
```

`Vector3.Angle` uses the dot product inside and returns degrees. The view of 90 degrees reaches 45 to each side, so the angle is compared with half of it. The physics lesson adds walls with a ray.

### Key points

- Target minus own position gives the way. Its magnitude is the distance, and normalized it is the direction.
- The dot product says whether something is in front or behind.
- Limit the input vector to a length of 1, or diagonal movement is too fast.
- Actions of the Input System separate the wish of the player from the device.

### Questions

Question: Why does the player run faster on the diagonal, and how do you correct it?
Answer: Pressing two directions gives a vector such as (1, 1), whose length is about 1.41. Limit it to a length of 1 with Vector3.ClampMagnitude. Normalizing also works for keys, but it would remove the finer control of a stick.

Question: How do you find out whether an enemy is behind the player?
Answer: Take the vector from the player to the enemy and calculate the dot product with the player's forward direction. If the result is negative, the enemy is behind.

Question: Why compare sqrMagnitude instead of magnitude?
Answer: It leaves out the square root. For comparisons with a limit you can square the limit too, and the result is the same. The gain is small for one call, but it adds up with many objects per frame.

Question: What is the advantage of input actions over checking keys?
Answer: The code asks for a meaning, such as Jump, and the connection to keys, gamepad buttons or touch is data. So players can change their keys, and new devices need no change in the code.

## Prefabs, scenes and references
A game has hundreds of coins, enemies and bullets. You do not want to build each by hand, and a change to one should reach all.

### Prefabs

A **prefab** is a GameObject that is saved as an asset, with all its components and children. Drag an object from the Hierarchy to the Project window to create one. Each copy in a scene is an **instance** and stays connected to the prefab. If you change the prefab, all instances change.

An instance can differ in single values, for example in its color. Such a difference is an **override**, shown in bold in the Inspector. Overrides win over the prefab, and you can apply them to it or revert them. A prefab can contain other prefabs. A **prefab variant** is based on another prefab and changes some values, such as a stronger version of an enemy.

### Creating objects while the game runs

```csharp
using UnityEngine;

public class Launcher : MonoBehaviour
{
    [SerializeField] private Bullet bulletPrefab;
    [SerializeField] private Transform muzzle;

    public void Fire(Vector3 direction)
    {
        Quaternion look = Quaternion.LookRotation(direction);
        Bullet bullet = Instantiate(bulletPrefab, muzzle.position, look);
        bullet.Launch(direction);
    }
}

public class Bullet : MonoBehaviour
{
    [SerializeField] private float speed = 20f;
    [SerializeField] private float lifetime = 3f;
    private Vector3 velocity;

    public void Launch(Vector3 direction)
    {
        velocity = direction.normalized * speed;
        Destroy(gameObject, lifetime);
    }

    private void Update() => transform.position += velocity * Time.deltaTime;
}
```

`Instantiate` copies the prefab. If the field has the type of a component, here `Bullet`, you get this component of the copy back, and the Inspector accepts only prefabs that have it. `Awake` and `OnEnable` of the copy run inside `Instantiate`, so before `Launch`. `Start` comes later, usually in the same or the next frame. So values that you hand over in `Launch` are not yet there in `Awake`.

`Destroy` with a second value waits that many seconds. Without a lifetime, bullets that miss fly forever and slow down the game. For very many objects, a pool is better. It is explained in the lesson on performance.

> Put each class into its own file in a real project. A MonoBehaviour should have the name of its file. The lessons show small classes together only to save space.

### How objects find each other

Ordered from best to worst for most cases:

1. A serialized field, set in the Inspector. It is visible, quick and survives renaming.
2. A value handed over by the creator, as `Launch(direction)` above. A prefab cannot refer to an object in a scene, so the one who creates it must introduce them.
3. An event, when the sender should not know the receiver. A later lesson covers this.
4. A search: `FindAnyObjectByType<Player>()`, or by tag. It goes through many objects, so never do it in `Update`.
5. `GameObject.Find("Player")`. It breaks when somebody renames the object, and it does not find inactive ones.

To ask an object for an ability, use `TryGetComponent`. It works with interfaces too.

```csharp
public interface IDamageable
{
    void TakeDamage(int amount);
}

// in a bullet, after a hit on "other"
if (other.TryGetComponent(out IDamageable target))
    target.TakeDamage(10);
```

The bullet needs no list of enemies, barrels and windows. Everything that can take damage implements the interface.

### Scenes

Each scene must be in the list of the build settings. Load one by its name:

```csharp
using System.Collections;
using UnityEngine;
using UnityEngine.SceneManagement;

public class LevelLoader : MonoBehaviour
{
    [SerializeField] private CanvasGroup curtain;

    public IEnumerator Load(string sceneName)
    {
        curtain.alpha = 1f;
        AsyncOperation loading = SceneManager.LoadSceneAsync(sceneName);
        while (!loading.isDone)
        {
            Debug.Log($"progress {loading.progress}");
            yield return null;
        }
    }
}
```

`LoadScene` freezes the game until it is done. The async version spreads the work over many frames. The method above is a coroutine, which the chapter on everyday features explains.

Loading a scene destroys all objects of the old one. An object that should stay, such as the music, calls `DontDestroyOnLoad(gameObject)`. When you return to the first scene, it exists twice, unless you check for this:

```csharp
public class Music : MonoBehaviour
{
    private static Music instance;

    private void Awake()
    {
        if (instance != null)
        {
            Destroy(gameObject);
            return;
        }
        instance = this;
        DontDestroyOnLoad(gameObject);
    }
}
```

A class with exactly one global object is a **singleton**. It is handy for a few services, such as music. If every manager is one, everything depends on everything, and tests become hard.

You can also load scenes **additively**, with `LoadSceneMode.Additive`. Then several scenes are open together: one with permanent objects, one with the level, one with the interface. This also lets several people work on one level.

### Exercise

Write a `Spawner` that creates an enemy every 2 seconds at a random one of several points, with at most 10 enemies alive. The enemies need a reference to the player.

### Solution

```csharp
using System.Collections.Generic;
using UnityEngine;

public class Spawner : MonoBehaviour
{
    [SerializeField] private Enemy enemyPrefab;
    [SerializeField] private Transform[] points;
    [SerializeField] private Transform player;
    private readonly List<Enemy> alive = new();
    private float timer;

    private void Update()
    {
        timer += Time.deltaTime;
        if (timer < 2f) return;
        timer = 0f;
        alive.RemoveAll(enemy => enemy == null);
        if (alive.Count >= 10) return;
        Transform point = points[Random.Range(0, points.Length)];
        Enemy enemy = Instantiate(enemyPrefab, point.position, point.rotation);
        enemy.SetTarget(player);
        alive.Add(enemy);
    }
}
```

The spawner is in the scene, so it may refer to the player and pass this on. `Random.Range` with whole numbers never returns the upper value, so it fits the length of an array. Destroyed enemies compare equal to `null`, and `RemoveAll` cleans them out.

### Key points

- A prefab is a saved GameObject. Changes reach all instances, except where they have overrides.
- `Instantiate` runs `Awake` of the copy at once, and values that you hand over come after it.
- Prefer references in the Inspector or from the creator to searching by name.
- Loading a scene destroys the old objects, unless they are marked with `DontDestroyOnLoad`.

### Questions

Question: What is a prefab, and what is an override?
Answer: A prefab is a GameObject with components and children, saved as an asset. Instances in scenes follow its changes. An override is a value that an instance has changed for itself. It stays when the prefab changes, until you revert it.

Question: Why can a prefab not have a reference to the player in the scene?
Answer: The prefab is an asset and may be used in any scene, where that player may not exist. So the object that creates the instance passes the reference after Instantiate, or the instance finds the player through an event or a shared service.

Question: What is wrong with GameObject.Find in Update?
Answer: It searches the objects of the scene by name in every frame, which is slow. It also breaks silently when somebody renames the object and does not find inactive objects. Get the reference once, best through a serialized field.

Question: What are the risks of singletons in Unity?
Answer: Any code can use and change them, so parts depend on each other in hidden ways. They make tests and scene changes harder, and an object that survives loading can exist twice. They are fine for a few services when duplicates are handled.
