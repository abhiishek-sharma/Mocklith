---
title: Interview preparation
level: advanced
---

## Core questions and short answers that convince
Unity interviews usually have three parts: questions about the engine, a bit of C# and vector math, and a task in the editor. This lesson trains the first two.

### Tell the life of a frame

If somebody asks "What happens in one frame?", this order shows that you know the engine:

1. Input is read.
2. New objects get `Start`.
3. The physics runs as many fixed steps as are due. Each step: `FixedUpdate`, then the simulation, then trigger and collision messages.
4. `Update` of all scripts.
5. Coroutines that wait with `yield return null` or `WaitForSeconds` continue.
6. Animation is applied.
7. `LateUpdate`.
8. Culling and drawing. The main thread hands the work to the render thread and the GPU.
9. Coroutines that wait for the end of the frame continue.

Then add the point that matters: a slow frame leads to more physics steps in the next one, which makes it slower again. The setting for the maximum allowed time step stops this spiral. The price is that the game runs in slow motion for a moment.

### Pairs that are often asked

| Pair | The difference in one line |
|---|---|
| `Awake` and `Start` | setup of oneself; first contact with others |
| `Update` and `FixedUpdate` | once per frame; once per physics step |
| `Destroy` and `SetActive(false)` | gone; hidden and reusable |
| collision and trigger | blocks; only reports |
| `localPosition` and `position` | relative to the parent; in the world |
| `material` and `sharedMaterial` | a copy for this object; the asset for all |
| `==` and `Equals` for a destroyed object | knows destroyed objects; compares references |
| coroutine and thread | main thread in pieces; really parallel |
| `struct` and `class` | copied as a value; shared by reference |
| `Instantiate` and pool | a new object each time; reused objects |

### C# for games

- **Struct or class?** `Vector3` is a struct. `Vector3 p = transform.position; p.x = 5;` changes only the copy. You must write it back with `transform.position = p`. And `transform.position.x = 5` does not compile, for the same reason.
- **Boxing.** If a struct is put into a variable of type `object`, it is copied to the heap and makes garbage. Old collections without generics do this.
- **Closures.** A lambda that uses a local variable creates an object. In code that runs in each frame, avoid it.
- **Events.** Unsubscribe, or the listener lives on.

A small program for the first point, since it is asked so often:

```csharp
using System;

var a = new Point { X = 1 };
var b = a;
b.X = 5;
Console.WriteLine($"{a.X} {b.X}");

var c = new Unit { X = 1 };
var d = c;
d.X = 5;
Console.WriteLine($"{c.X} {d.X}");

public struct Point { public int X; }
public class Unit { public int X; }
```

Output:
```text
1 5
5 5
```

### Math on paper

**"An enemy at (2, 0, 1) looks along (0, 0, 1). The player is at (5, 0, 5). Is the player inside a view of 90 degrees?"** The way is (3, 0, 4), its length is 5, so the direction is (0.6, 0, 0.8). The dot product with (0, 0, 1) is 0.8. The limit is the cosine of 45 degrees, about 0.707. Since 0.8 is larger, the player is in view.

**"How do you place 8 objects in a circle?"** The angle between two is 360 / 8 = 45 degrees. For each index, turn a vector: `Quaternion.Euler(0, 45 * i, 0) * Vector3.forward * radius`.

**"How fast must an object jump to reach the height h?"** From the energy, `v = sqrt(2 * g * h)`. For 2 meters and a gravity of 9.81, that is the root of 39.24, about 6.26 meters per second.

**"What does Lerp with 0.1 per frame do?"** Each frame, it closes 10 percent of the remaining distance. So it never fully arrives, and it is quicker at a higher frame rate. For the same behavior everywhere, use `1 - Mathf.Exp(-rate * Time.deltaTime)` as the share.

### Unity compared with other engines

| Engine | Strong at | Think twice when |
|---|---|---|
| Unity | mobile, 2D and 3D, many platforms, C#, a large asset store | you need top graphics with a small team of coders |
| Unreal | realistic graphics, large 3D worlds, visual scripting | small 2D or mobile games |
| Godot | open source, light, quick for 2D | consoles and very large 3D projects |
| own engine | full control for a special need | nearly always |

Say what the choice depends on: platform, team, kind of game and license. Terms and prices change, so a serious team reads the present license before it decides.

### Exercise

Explain in at most four sentences, to a person who does not program, why your game stutters every few seconds, and what you will do.

### Solution

"The game creates many small temporary things while it runs, such as pieces of text. Every few seconds, the program must stop for a moment and clean them up, and you see this as a stutter. I will change the code so that it reuses things instead of making new ones. Before and after, I will measure the longest pause on a real phone, so that we know it worked."

### Key points

- Be able to tell the order of a frame, including the fixed steps of physics.
- Know the pairs, and always add why the difference matters.
- Structs are copied, so changes to a copy of a position must be written back.
- Practice the view angle, the circle and the jump speed on paper.

### Questions

Question: Describe the order of the most important script methods in a frame.
Answer: New objects get Start. Then the physics runs zero or more fixed steps with FixedUpdate and collision messages. After that Update runs, then coroutines continue, animations are applied, LateUpdate runs and the frame is drawn. Awake and OnEnable run earlier, when an object is loaded.

Question: Why does transform.position.x = 5 not compile?
Answer: position is a property that returns a struct, so you get a copy. Changing a field of a temporary copy would have no effect, and the compiler refuses it. Copy the vector to a variable, change it and assign it back.

Question: What happens if a frame takes much longer than a fixed time step?
Answer: The physics catches up with several steps in the next frame, each with FixedUpdate. If these steps are slow themselves, the game falls behind more and more. The maximum allowed time step limits this, and the game then runs slower than real time for a moment.

Question: How do you calculate the speed for a jump of a given height?
Answer: The speed is the square root of two times gravity times height. For 2 meters and 9.81 it is about 6.3 meters per second. Set it as an upward velocity change, independent of the mass.

Question: What is the difference between Destroy and SetActive(false)?
Answer: Destroy removes the object for good at the end of the frame, and its memory is freed later. SetActive(false) only turns it off. It keeps its state, stops its coroutines and can be used again, which is what object pools do.

## Scenarios, code reviews and the practical task
Here you show how you work. Speak about what you check first, and about the cost of each solution.

### Review this code

```csharp
public class Player : MonoBehaviour
{
    public int hp = 100;

    void Update()
    {
        var enemies = GameObject.FindGameObjectsWithTag("Enemy");
        var near = enemies.Where(e =>
            Vector3.Distance(e.transform.position, transform.position) < 5);
        foreach (var e in near)
            hp -= 1;
        GameObject.Find("HpText").GetComponent<Text>().text = "HP: " + hp;
        GetComponent<Rigidbody>().velocity = new Vector3(
            Input.GetAxis("Horizontal") * 5, 0, Input.GetAxis("Vertical") * 5);
        if (hp <= 0) Destroy(gameObject);
    }
}
```

Points to raise, the most serious first:

1. Damage is 1 per frame, so at 120 frames per second the player dies twice as fast as at 60. Damage needs a rate per second or an interval.
2. Setting the velocity with y = 0 removes gravity, so the player floats down slowly. Keep the present y.
3. Searching all objects by tag and by name in each frame is slow and breaks with renamed objects. Use a trigger or a list, and references in the Inspector.
4. LINQ, the new array and the joined text make garbage in every frame.
5. The class does input, physics, health and display. Split it, and send an event when the health changes.
6. `hp` is public, so any script can set it. After `Destroy`, nobody is told that the player has died.
7. The limits 5 and 100 have no names.

Sorting by weight matters as much as the list. An interviewer wants to see that you know the difference between a real bug and a matter of taste.

### Scenarios

**"The game works in the editor but crashes on the phone after ten minutes."** A crash after some time points to memory. Take snapshots with the Memory Profiler on the device, at the start and after five minutes, and compare. Typical findings are textures of old levels that are still referenced by a static list, copies of materials, `RenderTexture` objects that were never released, and Addressables without a release. The log of the system says whether the phone ended the app for memory. If it is not memory, look for heat and for a native plugin.

**"Design the inventory of a role-playing game."** Each kind of item is a ScriptableObject with an id, a name, an icon and a stack size. The inventory is a plain class with a list of slots: id and amount. It has methods with rules, such as `TryAdd`, and an event. The interface listens and draws. The save file holds only ids and amounts. Ids must never change, so they are not the file name. In an online game, the inventory lives on the server, and the client asks for changes.

**"500 enemies on a phone at 60 frames per second."** Say first that this is a question of budgets. 16.7 milliseconds divided by 500 is 0.03 per enemy, for everything. So: no GameObject logic per enemy where it can be avoided. One manager with arrays, a job with Burst for movement, instanced drawing with animation baked into textures, no skeletons, simple distance checks in a grid instead of physics. Enemies far away think less often. If this is not enough, use Entities. And ask the designer if 200 would feel the same.

**"Two players see different things in our online game."** Find out which kind of difference. If places differ a little, that is normal, since others are shown in the past. If states differ, for example a door is open for one only, then some state is changed on a client and not on the server. Look for code without a check of authority, and for messages that are sent once and missed by players who join later. State should be a synchronized variable, and only short events should be messages.

**"The designer wants to change values without you."** ScriptableObjects for numbers, serialized fields with `Range` and `Tooltip`, events that can be connected in the Inspector, and `OnValidate` to catch wrong input:

```csharp
private void OnValidate()
{
    if (maxHealth < 1) maxHealth = 1;
    if (attackRange > viewRange)
        Debug.LogWarning("The attack range is larger than the view.", this);
}
```

### The practical task

You often get a few hours or days to build something small. What makes a good impression:

- It starts without errors, in the version that was asked for, with a short text on how to run it.
- The main rule works fully. One finished mechanic is worth more than five half ones.
- The folders are tidy, names are clear and there is no unused package.
- Some tests for the rules.
- A list of what you would do next and which shortcuts you took on purpose.
- A history of small commits.

Do not hide weak points. "The spawner uses fixed points, because the task has only one level" shows judgement.

In a live task, begin with the smallest playable version: a cube that moves. Then add one thing at a time, and press Play after each.

### Exercise

You have 60 minutes: "Build a tower that shoots at the nearest enemy in range. Enemies walk along a path." Give your order of work, and write the method that picks the target.

### Solution

First enemies that walk through a list of points with `MoveTowards`. Then the tower with range and target. Then a bullet or a ray with damage. Then a timer for the shots, and last the pool and the display.

```csharp
private Enemy FindNearest(IReadOnlyList<Enemy> enemies, float range)
{
    Enemy best = null;
    float bestSquare = range * range;
    for (int i = 0; i < enemies.Count; i++)
    {
        Vector3 way = enemies[i].transform.position - transform.position;
        float square = way.sqrMagnitude;
        if (square > bestSquare) continue;
        bestSquare = square;
        best = enemies[i];
    }
    return best;
}
```

The range is the first "best" value, so one comparison does both checks. A spawner keeps the list, so there is no search in the scene. Mention what is missing: many tower games shoot at the enemy that is farthest along the path. This would be a second rule with the same shape, and the design should allow exchanging it.

### Key points

- In a review, name bugs that depend on the frame rate first, then structure, then speed.
- For crashes over time, compare memory snapshots from the device.
- Data in ScriptableObjects, rules in plain classes and ids in save files is a design that fits most scenarios.
- In practical tasks, finish one mechanic and explain your shortcuts.

### Questions

Question: Damage is applied with hp -= 1 in Update. What is wrong?
Answer: The damage depends on the frame rate, so players on fast devices lose health faster. Use damage per second with Time.deltaTime and a decimal value, or apply a fixed amount at intervals with a timer.

Question: How would you handle hundreds of enemies on a weak device?
Answer: I start from the time budget per enemy. One manager updates plain arrays, movement runs in a Burst job, drawing uses instancing, and checks use a grid instead of physics. Distant enemies update less often. I measure on the device and also ask if fewer enemies give the same impression.

Question: How do you structure an inventory system?
Answer: Item kinds are ScriptableObjects with a stable id. The inventory is a plain class that holds ids and amounts, checks the rules and raises an event on changes. The interface only displays it, and the save file stores ids and amounts. Online, the server owns it.

Question: A mobile game is closed by the system after some minutes. How do you find the cause?
Answer: I read the device log to see if the system ended it because of memory. Then I take memory snapshots on the device at two times and compare them. Growing textures, material copies, render textures or unreleased Addressables point to the code that does not free them.

Question: What do you do if a task is too large for the given time?
Answer: I say so early, agree on the most important part and finish that well. I list what is missing and how I would build it. A small complete result with clear limits is more useful than a large one that does not run.
