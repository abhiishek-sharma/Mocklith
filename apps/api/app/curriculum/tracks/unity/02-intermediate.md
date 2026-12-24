---
title: Going further
level: intermediate
---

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

### Key points

- A coroutine runs on the main thread.

### Questions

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

### Key points

- The asset is shared, so a change for one enemy would affect all that use it.

### Questions

Question: Why should the current health of an enemy not be stored in its ScriptableObject?
Answer: The asset is shared, so a change for one enemy would affect all that use it. In the editor the change would even stay after play mode. Keep changing values in the scene object.
