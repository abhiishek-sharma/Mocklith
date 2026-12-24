---
title: The basics
level: basic
---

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

### Key points

- You add a component to it, either a built-in one or your own script.

### Questions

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

### Key points

- Its speed then depends on the frame rate, so it moves faster on a fast device.

### Questions

Question: What happens if you move an object by a fixed amount in every Update?
Answer: Its speed then depends on the frame rate, so it moves faster on a fast device. Multiply the speed by Time.deltaTime to get the same movement per second everywhere.
