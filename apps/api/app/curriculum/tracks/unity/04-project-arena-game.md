---
title: Project: a small arena game
level: advanced
---

## Design the game and write the rules
You now build a complete small game. The player runs in an arena and collects crystals, while waves of enemies hunt them. After each wave, the game becomes harder. There are a score, a best score, a pause and a restart. It is small, but it has every part of a real game.

### Describe it before you build it

- The player has 3 lives. A touch by an enemy costs one, and then the player is protected for a second.
- Wave n has `3 + 2n` enemies and lasts until all are gone. Enemies disappear when the player pushes them out of the arena.
- A crystal gives 10 points. If the next one is collected within 2 seconds, it gives 10 more than the last one, up to 50.
- The best score is saved.

Write the numbers into a ScriptableObject from the start. You will change them a hundred times before the game is fun.

### Parts and their duties

| Part | Kind | Duty |
|---|---|---|
| `GameRules` | plain C# class | score, lives, waves, state |
| `GameConfig` | ScriptableObject | all numbers |
| `GameSession` | MonoBehaviour | connects rules and scene |
| `PlayerMover`, `PlayerContact` | MonoBehaviours | movement and touches |
| `Enemy`, `EnemySpawner` | MonoBehaviours | hunting, creating |
| `Hud` | MonoBehaviour | shows values, buttons |

The arrows point in one direction. The scene parts know the session, the session knows the rules, and the rules know nobody. When something changes, the rules raise an event.

Is so much structure too much for a small game? For a game made in one evening, yes. Here it has a purpose. You will see that the later steps, such as tests, a second difficulty and a new rule, each touch one small place. The split between rules and scene is the same one that large projects use.

### The rules

This program runs without Unity. The last lines play a short game to test it.

```csharp
using System;

var rules = new GameRules(lives: 2);
rules.Changed += () => Console.WriteLine(
    $"score {rules.Score}, lives {rules.Lives}, {rules.Phase}");
rules.Collect(time: 1.0);
rules.Collect(time: 2.5);
rules.Collect(time: 9.0);
rules.Hit(time: 10.0);
rules.Hit(time: 10.5);
rules.Hit(time: 12.0);
rules.Collect(time: 12.5);

public enum Phase { Playing, Over }

public class GameRules
{
    private const double ComboTime = 2.0;
    private const double SafeTime = 1.0;
    private double lastCollect = double.NegativeInfinity;
    private double lastHit = double.NegativeInfinity;
    private int bonus;

    public event Action Changed;
    public int Score { get; private set; }
    public int Lives { get; private set; }
    public Phase Phase { get; private set; } = Phase.Playing;

    public GameRules(int lives) => Lives = lives;

    public static int EnemiesInWave(int wave) => 3 + 2 * wave;

    public void Collect(double time)
    {
        if (Phase == Phase.Over) return;
        bool isCombo = time - lastCollect <= ComboTime;
        bonus = isCombo ? Math.Min(bonus + 10, 50) : 10;
        lastCollect = time;
        Score += bonus;
        Changed?.Invoke();
    }

    public void Hit(double time)
    {
        if (Phase == Phase.Over || time - lastHit < SafeTime) return;
        lastHit = time;
        Lives--;
        if (Lives == 0) Phase = Phase.Over;
        Changed?.Invoke();
    }
}
```

Output:
```text
score 10, lives 2, Playing
score 30, lives 2, Playing
score 40, lives 2, Playing
score 40, lives 1, Playing
score 40, lives 0, Over
```

Follow the output. The second crystal comes 1.5 seconds after the first, so it gives 20. The third comes much later, so the bonus starts again at 10. The hit at 10.5 is inside the protected second and prints nothing. The last crystal comes after the end and is ignored.

Two choices make this class easy to test. The time comes in as a parameter, and not from `Time.time`. And a start value of minus infinity means "never", so the first crystal needs no special case.

### Numbers as data

```csharp
using UnityEngine;

[CreateAssetMenu(menuName = "Arena/Config")]
public class GameConfig : ScriptableObject
{
    [SerializeField, Range(1, 10)] private int lives = 3;
    [SerializeField, Min(0.1f)] private float playerSpeed = 6f;
    [SerializeField, Min(0.1f)] private float enemySpeed = 3f;
    [SerializeField] private float enemySpeedPerWave = 0.25f;

    public int Lives => lives;
    public float PlayerSpeed => playerSpeed;
    public float EnemySpeed(int wave) => enemySpeed + enemySpeedPerWave * wave;
}
```

You can make several configurations, one for each difficulty, and exchange them in the Inspector. `Range` and `Min` stop values that would break the game, such as 0 lives.

### The session

```csharp
using System;
using UnityEngine;
using UnityEngine.SceneManagement;

public class GameSession : MonoBehaviour
{
    [SerializeField] private GameConfig config;
    private const string BestKey = "best-score";
    private bool isPaused;

    public GameRules Rules { get; private set; }
    public GameConfig Config => config;
    public int Best => PlayerPrefs.GetInt(BestKey, 0);
    public event Action<bool> PauseChanged;

    private void Awake()
    {
        Time.timeScale = 1f;
        Rules = new GameRules(config.Lives);
        Rules.Changed += OnRulesChanged;
    }

    private void OnDestroy() => Rules.Changed -= OnRulesChanged;

    private void OnRulesChanged()
    {
        if (Rules.Phase != Phase.Over) return;
        Time.timeScale = 0f;
        if (Rules.Score > Best) PlayerPrefs.SetInt(BestKey, Rules.Score);
        PlayerPrefs.Save();
    }

    public void TogglePause()
    {
        if (Rules.Phase == Phase.Over) return;
        isPaused = !isPaused;
        Time.timeScale = isPaused ? 0f : 1f;
        PauseChanged?.Invoke(isPaused);
    }

    public void Restart() =>
        SceneManager.LoadScene(SceneManager.GetActiveScene().buildIndex);
}
```

`Awake` sets the time scale to 1. Without this line, a restart after the end of a game would begin frozen, because `timeScale` is global and keeps the 0. `Restart` loads the scene again. This is the simplest way to reset everything, and for a small scene it is quick enough.

A single best score fits into `PlayerPrefs`. Real progress would go into a save file.

### Exercise

Players find it unfair that the combo breaks when they are hit just before a crystal. Add a rule: a hit extends the time for the combo by 1 second. Change `GameRules` and say how you test it.

### Solution

```csharp
private double extraTime;

// in Hit, after lastHit = time:
extraTime = 1.0;

// in Collect, in place of the old lines:
bool isCombo = time - lastCollect <= ComboTime + extraTime;
extraTime = 0.0;
```

A test collects at 1.0, is hit at 2.0 and collects at 3.5. The gap is 2.5 seconds, more than 2 but not more than 3, so the second crystal must give 20. A second test does the same without the hit and expects 10. The rule needed no change in any scene part.

### Key points

- Write down the rules with numbers before you build the scene.
- Keep the rules in a plain class that gets the time as a parameter.
- Dependencies go one way, from the scene to the rules, and events go back.
- `Time.timeScale` is global, so set it when a scene begins.

### Questions

Question: Why should the rules of a game be in a class without MonoBehaviour?
Answer: Such a class can be created in a test without a scene, runs in milliseconds and has clear inputs, such as the time. The scene parts only pass on what happened and show the result, so changes of the rules do not touch physics or interface.

Question: After a restart the game stands still. What is the likely reason?
Answer: The time scale was set to 0 for the pause or the end of the game. It is a global value and is not reset when a scene is loaded. Set it to 1 in the setup of the scene.

Question: What belongs in a ScriptableObject configuration and what does not?
Answer: Fixed numbers for balancing, such as speeds, lives and waves, belong there, so designers can change them and make variants. The present score, lives left or timers do not, because the asset is shared and keeps changes in the editor.

## Build the arena, the enemies and the release
Now you create the scene and connect it to the rules.

### The scene

1. A flat cylinder or a plane as ground, with a collider, on the layer `Ground`. The player can fall off the edge as well as the enemies.
2. The player: a capsule with a Rigidbody, frozen rotation on all axes, `Interpolate` on, and the tag or component `Player`.
3. A crystal prefab with a trigger collider.
4. An enemy prefab with a collider and a Rigidbody.
5. An empty object `Game` with `GameSession` and `EnemySpawner`.
6. A canvas with score, lives, a pause panel and an end panel.
7. A Cinemachine camera that follows the player.

The player uses a Rigidbody here and not a `CharacterController`, because pushing enemies is part of the game, and physics does it for free. Move it as `Rover` does in the physics lesson, with the direction from the input action.

### Contacts

```csharp
using UnityEngine;

public class PlayerContact : MonoBehaviour
{
    [SerializeField] private GameSession session;

    private void OnTriggerEnter(Collider other)
    {
        if (!other.TryGetComponent(out Crystal crystal)) return;
        crystal.Take();
        session.Rules.Collect(Time.timeAsDouble);
    }

    private void OnCollisionStay(Collision collision)
    {
        if (collision.gameObject.TryGetComponent(out Enemy _))
            session.Rules.Hit(Time.timeAsDouble);
    }
}
```

`OnCollisionStay` is called in each physics step while the two touch. This looks like too many hits, but the rules allow only one per second. With `OnCollisionEnter`, a player who is held in a corner would be hit once and never again.

`crystal.Take()` turns its collider off at once and then plays its effect. If it only called `Destroy`, a second collider of the player could trigger it again in the same step.

### Enemies

```csharp
using System;
using UnityEngine;

[RequireComponent(typeof(Rigidbody))]
public class Enemy : MonoBehaviour
{
    [SerializeField] private float lowestHeight = -5f;
    private Rigidbody body;
    private Transform target;
    private float speed;
    private Action<Enemy> onGone;

    private void Awake() => body = GetComponent<Rigidbody>();

    public void Begin(Vector3 place, Transform player, float newSpeed,
        Action<Enemy> gone)
    {
        transform.position = place;
        body.linearVelocity = Vector3.zero;
        body.angularVelocity = Vector3.zero;
        target = player;
        speed = newSpeed;
        onGone = gone;
    }

    private void FixedUpdate()
    {
        if (body.position.y < lowestHeight)
        {
            onGone(this);
            return;
        }
        Vector3 way = target.position - body.position;
        way.y = 0f;
        body.AddForce(way.normalized * speed, ForceMode.Acceleration);
    }
}
```

The force makes enemies slow to turn. A skilled player lets them run past and pushes them over the edge. This small fact is what makes the game fun, and it came from choosing a force instead of a fixed speed.

`Begin` resets speed and rotation, because enemies come from a pool. The enemy does not know the pool. It only calls the function that it was given.

### Waves

```csharp
using System.Collections;
using UnityEngine;
using UnityEngine.Pool;

public class EnemySpawner : MonoBehaviour
{
    [SerializeField] private GameSession session;
    [SerializeField] private Enemy prefab;
    [SerializeField] private Transform player;
    [SerializeField] private float radius = 9f;
    private ObjectPool<Enemy> pool;
    private int alive;

    private void Awake()
    {
        pool = new ObjectPool<Enemy>(
            () => Instantiate(prefab, transform),
            enemy => enemy.gameObject.SetActive(true),
            enemy => enemy.gameObject.SetActive(false));
    }

    private IEnumerator Start()
    {
        for (int wave = 1; ; wave++)
        {
            yield return new WaitForSeconds(2f);
            int count = GameRules.EnemiesInWave(wave);
            for (int i = 0; i < count; i++)
            {
                Spawn(i, count, session.Config.EnemySpeed(wave));
                yield return new WaitForSeconds(0.3f);
            }
            yield return new WaitUntil(() => alive == 0);
        }
    }

    private void Spawn(int index, int count, float speed)
    {
        Quaternion turn = Quaternion.Euler(0f, 360f / count * index, 0f);
        Vector3 place = turn * Vector3.forward * radius + Vector3.up;
        alive++;
        pool.Get().Begin(place, player, speed, Remove);
    }

    private void Remove(Enemy enemy)
    {
        alive--;
        pool.Release(enemy);
    }
}
```

`Start` may itself be a coroutine. The whole course of the game can be read from top to bottom: wait, create, wait until all are gone, next wave. With timers and flags in `Update`, the same logic would be spread over many places. The product `turn * Vector3.forward * radius` gives points on a circle.

### The display

```csharp
private void OnEnable()
{
    session.Rules.Changed += Refresh;
    Refresh();
}

private void OnDisable() => session.Rules.Changed -= Refresh;

private void Refresh()
{
    GameRules rules = session.Rules;
    score.text = rules.Score.ToString();
    lives.text = new string('*', rules.Lives);
    endPanel.SetActive(rules.Phase == Phase.Over);
    best.text = $"Best {Mathf.Max(session.Best, rules.Score)}";
}
```

There is a trap. `OnEnable` of this object may run before `Awake` of the session, and then `Rules` is still `null`. When a scene loads, each object runs its `Awake` and `OnEnable` one after the other, object by object. Either subscribe in `Start`, or put `[DefaultExecutionOrder(-100)]` on `GameSession`, so that it is first.

### From prototype to release

- Let someone play who does not know the game. Say nothing, and watch. Where do they hesitate?
- Add feedback for each event: sound, particles, a small shake. Then add the switches to turn it down.
- Profile a build on the weakest device you support, at wave 10.
- Test pause, losing focus, restart during a wave, and both keyboard and gamepad.
- Write tests for the rules, and one Play Mode test that loads the scene and waits for the first wave without an error in the Console.

### Exercise

Sometimes an enemy falls from the arena, and `alive` becomes negative. The next wave then never starts, because `alive == 0` is not true. How can this happen, and how do you make it safe?

### Solution

An enemy was returned twice. For example, a second place in the code, such as a new bomb item, also calls `Remove`, and in the same step the fall is noticed. Make the enemy responsible for reporting only once:

```csharp
private void Leave()
{
    if (onGone == null) return;
    Action<Enemy> report = onGone;
    onGone = null;
    report(this);
}
```

Both the fall and the bomb call `Leave`. After the first report, `onGone` is empty until `Begin` sets it again. In addition, `ObjectPool` has a check that is on by default in its constructor and reports an object that is returned twice.

### Key points

- Scene parts report what happened, and the rules decide what it means.
- A coroutine can describe the course of a game in reading order.
- Pooled objects are reset when they start and report their end exactly once.
- `OnEnable` of one object can run before `Awake` of another.

### Questions

Question: Why is a coroutine a good fit for waves of enemies?
Answer: The course of the game is a sequence with pauses: wait, create enemies one by one, wait until all are gone. A coroutine lets you write this from top to bottom. In Update you would need a state variable and timers for each step.

Question: OnEnable of the display throws a NullReferenceException for a value that another object creates in Awake. Why?
Answer: While a scene loads, Unity calls Awake and OnEnable for each object in turn, so OnEnable of one can run before Awake of another. Subscribe in Start, set the execution order, or hand over the reference after it has been created.

Question: How do you prevent that one long touch costs all lives at once?
Answer: The rules store the time of the last hit and ignore further hits within a protected period. The contact code may then report as often as it likes. This is better than relying on one single collision event, which can be missed or come only once.
