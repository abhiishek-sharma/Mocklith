---
title: Data structures in C
level: advanced
---

## Linked lists
C has no containers in its library. You write them, or you take a library. In interviews the linked list is the most common task, because it shows at once whether you understand pointers.

A **linked list** consists of nodes. Each node holds a value and a pointer to the next node. The last one points to `NULL`.

```c
#include <stdio.h>
#include <stdlib.h>

typedef struct Node {
    int value;
    struct Node *next;
} Node;

static int push_front(Node **head, int value) {
    Node *node = malloc(sizeof *node);
    if (node == NULL) return -1;
    node->value = value;
    node->next = *head;
    *head = node;
    return 0;
}

static void print_list(const Node *head) {
    for (const Node *n = head; n != NULL; n = n->next) {
        printf("%d ", n->value);
    }
    printf("\n");
}

static Node *reverse(Node *head) {
    Node *done = NULL;
    while (head != NULL) {
        Node *next = head->next;
        head->next = done;
        done = head;
        head = next;
    }
    return done;
}

static void free_list(Node *head) {
    while (head != NULL) {
        Node *next = head->next;
        free(head);
        head = next;
    }
}

int main(void) {
    Node *list = NULL;
    for (int i = 1; i <= 4; i++) {
        if (push_front(&list, i * 10) != 0) return 1;
    }
    print_list(list);
    list = reverse(list);
    print_list(list);
    free_list(list);
    return 0;
}
```

Output:
```text
40 30 20 10
10 20 30 40
```

`push_front` must change the variable `list` in `main`, so it takes the address of that pointer, a `Node **`. The order of the two lines matters: first the new node points to the old first one, then the head moves.

`free_list` saves `next` before it frees the node. Reading `head->next` after `free(head)` would be a use after free. This is the most frequent mistake.

In `reverse`, three pointers walk through the list: the part that is done, the current node, and the next one. In each round one link is turned around. It takes O(n) time and no extra memory. Practice it until you can write it without thinking.

### Removing with a pointer to a pointer

The usual way to remove a node needs a special case for the first node. There is a more elegant way: walk with a pointer to the **link** and not to the node.

```c
#include <stdio.h>
#include <stdlib.h>

typedef struct Node {
    int value;
    struct Node *next;
} Node;

static int remove_all(Node **link, int wanted) {
    int removed = 0;
    while (*link != NULL) {
        Node *node = *link;
        if (node->value == wanted) {
            *link = node->next;
            free(node);
            removed++;
        } else {
            link = &node->next;
        }
    }
    return removed;
}

int main(void) {
    int values[] = {7, 3, 7, 5, 7};
    Node *head = NULL;
    for (int i = 4; i >= 0; i--) {
        Node *node = malloc(sizeof *node);
        if (node == NULL) return 1;
        *node = (Node){values[i], head};
        head = node;
    }
    printf("%d removed:", remove_all(&head, 7));
    for (Node *n = head; n != NULL; n = n->next) printf(" %d", n->value);
    printf("\n");
    remove_all(&head, 3);
    remove_all(&head, 5);
    printf("%d\n", head == NULL);
    return 0;
}
```

Output:
```text
3 removed: 3 5
1
```

`link` is the address of the pointer that leads to the current node. At the start this is `head` itself, later the `next` of the node before. Removing means changing this pointer, wherever it is. No special case is left.

### Two pointers at different speeds

Several interview questions use a slow pointer that moves one step and a fast one that moves two.

- **Middle of the list**: when the fast one reaches the end, the slow one is in the middle.
- **Is there a cycle?** If the last node points back into the list, the fast pointer catches up with the slow one. If it reaches `NULL`, there is no cycle.
- **The k-th node from the end**: move one pointer k steps ahead, then move both until the first reaches the end.

### When is a list the right choice?

| Operation | Array | Linked list |
|---|---|---|
| item number i | O(1) | O(n) |
| add at the front | O(n) | O(1) |
| add at the end | O(1) on average | O(1) with a tail pointer |
| remove a node that you already have | O(n) | O(1) in a doubly linked list |
| memory per `int` | 4 bytes | often 32 bytes |

In practice an array is usually faster, because its items lie together and reach the processor in one load. A list fits when nodes must keep their address, when elements move between lists often, or when nothing may be copied. Operating systems use lists where the links sit **inside** the objects: a `struct Task` contains its own `next` and `prev`. No extra allocation is needed then. This is called an **intrusive list**.

### Exercise

Write `int has_cycle(const Node *head)`. Test it with a list of three nodes on the stack, first with an end, and then with the last node pointing to the first.

### Solution

```c
#include <stdio.h>

typedef struct Node {
    int value;
    struct Node *next;
} Node;

static int has_cycle(const Node *head) {
    const Node *slow = head;
    const Node *fast = head;
    while (fast != NULL && fast->next != NULL) {
        slow = slow->next;
        fast = fast->next->next;
        if (slow == fast) return 1;
    }
    return 0;
}

int main(void) {
    Node c = {3, NULL};
    Node b = {2, &c};
    Node a = {1, &b};
    printf("%d ", has_cycle(&a));
    c.next = &a;
    printf("%d %d\n", has_cycle(&a), has_cycle(NULL));
    return 0;
}
```

Output:
```text
0 1 0
```

Inside a cycle the distance between the two pointers shrinks by one in each step, so they must meet. The condition tests `fast` and `fast->next`, because the fast pointer jumps over one node.

### Key points

- A function that changes the head needs a `Node **`.
- Save `next` before you free a node or turn its link around.
- A pointer to the link removes nodes without a special case for the first one.
- Slow and fast pointers find the middle and detect cycles.
- Arrays are usually faster than lists, except for special needs.

### Questions

Question: How do you reverse a singly linked list in place?
Answer: Walk through the list with three pointers: the already reversed part, the current node and the next node. Save the next node, let the current one point to the reversed part, and move on. At the end the reversed part is the new head. It takes O(n) time and O(1) memory.

Question: How do you find a cycle in a linked list without extra memory?
Answer: Use a slow pointer that moves one node per step and a fast one that moves two. If the list has an end, the fast one reaches NULL. If there is a cycle, both are in it at some time, and the fast one meets the slow one.

Question: Why does push_front take a pointer to a pointer?
Answer: It must change the caller's head pointer so that it leads to the new node. C passes a copy of the pointer, so changing the parameter alone would be lost. With the address of the head, the function can write to it. Returning the new head is an alternative.

Question: Why is a linked list often slower than an array even for insertions in the middle?
Answer: Finding the position means following pointers through scattered memory, and each step may miss the cache. An array is scanned quickly and moves its items with a fast block copy. The list wins only when the position is already known and the array is large.

## Stacks, queues and ring buffers
Two simple structures appear in nearly every program. A **stack** gives back the item that was added last. A **queue** gives back the item that was added first. In C both fit well into an array.

### A stack for matching brackets

```c
#include <stdbool.h>
#include <stdio.h>

enum { MAX_DEPTH = 64 };

static bool balanced(const char *text) {
    char expected[MAX_DEPTH];
    int depth = 0;
    for (; *text != '\0'; text++) {
        char close = 0;
        switch (*text) {
            case '(': close = ')'; break;
            case '[': close = ']'; break;
            case '{': close = '}'; break;
            case ')': case ']': case '}':
                if (depth == 0 || expected[depth - 1] != *text) return false;
                depth--;
                break;
        }
        if (close != 0) {
            if (depth == MAX_DEPTH) return false;
            expected[depth++] = close;
        }
    }
    return depth == 0;
}

int main(void) {
    printf("%d %d %d %d\n", balanced("f(a[1], {2})"), balanced("(]"),
           balanced("(("), balanced(""));
    return 0;
}
```

Output:
```text
1 0 0 1
```

A stack needs only an array and a counter. `items[count++] = x` adds, and `x = items[--count]` removes. Test for full before you add, and for empty before you remove. When you turn a recursion into a loop, a stack like this holds the work that is still open.

Storing the expected closing bracket, and not the opening one, makes the comparison a single `!=`.

### The ring buffer

A queue in a normal array has a problem: after some removals, the front of the array is unused. Moving all items forward takes time. A **ring buffer** treats the array as a circle. After the last place comes the first one again.

```c
#include <stdbool.h>
#include <stddef.h>
#include <stdio.h>

enum { RING_SIZE = 4 };

typedef struct {
    int items[RING_SIZE];
    size_t first;
    size_t count;
} Ring;

static bool ring_put(Ring *r, int value) {
    if (r->count == RING_SIZE) return false;
    r->items[(r->first + r->count) % RING_SIZE] = value;
    r->count++;
    return true;
}

static bool ring_take(Ring *r, int *value) {
    if (r->count == 0) return false;
    *value = r->items[r->first];
    r->first = (r->first + 1) % RING_SIZE;
    r->count--;
    return true;
}

int main(void) {
    Ring ring = {0};
    int value = 0;
    for (int i = 1; i <= 5; i++) printf("%d", ring_put(&ring, i));
    printf("\n");
    ring_take(&ring, &value);
    ring_take(&ring, &value);
    ring_put(&ring, 6);
    ring_put(&ring, 7);
    while (ring_take(&ring, &value)) printf("%d ", value);
    printf("\n");
    return 0;
}
```

Output:
```text
11110
3 4 6 7
```

Both operations take constant time, no memory is allocated, and the memory use is fixed. That is why ring buffers sit between nearly every device and its driver: keyboard, sound, network and serial ports.

`first` is the place of the oldest item. The next free place is `first + count`, brought back into the array with `%`. If the size is a power of two, `& (SIZE - 1)` does the same without a division.

Some versions store two positions, `head` and `tail`, and no count. Then "empty" and "full" look the same, since the positions are equal in both cases. The usual solution is to leave one place unused, or to let the positions count on without end and use `%` only for the access.

The same structure shows up under other names: circular buffer, FIFO, cyclic queue. If an interviewer uses one of these words, this is what they mean.

### What if it is full?

You must decide, and write it down.

- Refuse the new item, as above. The caller can try again or report an error.
- Overwrite the oldest one. Good for log messages and measurements, where the newest matter.
- Wait until there is room. This needs threads and a condition variable, which come in the next chapter.
- Grow. Then it is a normal dynamic array with a more complex copy, because the items may be in two pieces.

### One writer and one reader

A ring buffer with one thread or interrupt that only writes and one that only reads can work without a lock. The writer changes only `head` and the reader only `tail`, and both are atomic with the right order. The chapter on systems explains atomics. The version above, with a shared `count`, is not safe for this, because both sides change `count`.

### Exercise

Build a queue from two stacks: `inbox` and `outbox`. Adding pushes to `inbox`. Taking pops from `outbox`, and if that is empty, all items are first moved over from `inbox`. Why is this constant time on average?

### Solution

```c
#include <stdio.h>

typedef struct { int items[16]; int count; } Stack;

static void push(Stack *s, int v) { if (s->count < 16) s->items[s->count++] = v; }
static int pop(Stack *s) { return s->items[--s->count]; }

typedef struct { Stack inbox, outbox; } Queue;

static int take(Queue *q, int *value) {
    if (q->outbox.count == 0) {
        while (q->inbox.count > 0) push(&q->outbox, pop(&q->inbox));
    }
    if (q->outbox.count == 0) return 0;
    *value = pop(&q->outbox);
    return 1;
}

int main(void) {
    Queue q = {0};
    int v = 0;
    push(&q.inbox, 1);
    push(&q.inbox, 2);
    take(&q, &v);
    printf("%d ", v);
    push(&q.inbox, 3);
    while (take(&q, &v)) printf("%d ", v);
    printf("\n");
    return 0;
}
```

Output:
```text
1 2 3
```

Moving the items turns their order around, so the oldest is on top of `outbox`. Each item is pushed twice and popped twice in its whole life. So n operations cost a constant times n in total, even if a single `take` sometimes moves many items.

### Key points

- A stack is an array and a counter, with checks for full and empty.
- A ring buffer is a queue with constant time and fixed memory.
- With only two positions, full and empty look the same, so keep a count or leave a place free.
- Decide what happens when the buffer is full: refuse, overwrite, wait or grow.

### Questions

Question: How does a ring buffer work?
Answer: It is a fixed array with the position of the oldest item and a count. New items go to the position after the newest, modulo the size, and taking moves the first position forward modulo the size. No items are moved, so both operations take constant time.

Question: How do you distinguish full from empty in a ring buffer?
Answer: With head and tail alone, both states have equal positions. Keep a separate count, leave one slot unused so that full means the next position of head equals tail, or use counters that keep increasing and take the modulo only for indexing.

Question: How do you turn a recursive function into an iterative one?
Answer: Keep the pending work in a stack of your own. Push the start, and in a loop pop one piece of work, process it and push what the recursive calls would have handled. This avoids overflow of the call stack and allows a clear limit.

## A hash table
A **hash table** finds a value by its key in constant time on average. Dictionaries in scripting languages, caches and symbol tables of compilers work this way. Writing one is a complete exercise in C: strings, dynamic memory, pointers and careful interfaces.

### The idea

A **hash function** computes a number from the key. This number modulo the size of the table gives a place, called a **bucket**. Two keys can land in the same bucket. That is a **collision**, and there are two ways to handle it.

- **Chaining**: each bucket holds a linked list of entries.
- **Open addressing**: all entries lie in the array itself. If a place is taken, try the next one.

Chaining is easier to write and to delete from. Open addressing uses the cache better. Here is a table with chaining that counts words.

```c
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct Entry {
    struct Entry *next;
    int value;
    char key[];
} Entry;

typedef struct {
    Entry **buckets;
    size_t bucket_count;
    size_t count;
} Table;

static uint32_t hash_text(const char *text) {
    uint32_t h = 2166136261u;
    for (; *text != '\0'; text++) {
        h ^= (unsigned char)*text;
        h *= 16777619u;
    }
    return h;
}

static int table_init(Table *t, size_t buckets) {
    t->buckets = calloc(buckets, sizeof *t->buckets);
    t->bucket_count = buckets;
    t->count = 0;
    return t->buckets != NULL ? 0 : -1;
}

static int *table_get(Table *t, const char *key) {
    size_t b = hash_text(key) % t->bucket_count;
    for (Entry *e = t->buckets[b]; e != NULL; e = e->next) {
        if (strcmp(e->key, key) == 0) return &e->value;
    }
    return NULL;
}

static int *table_add(Table *t, const char *key) {
    int *found = table_get(t, key);
    if (found != NULL) return found;
    size_t size = strlen(key) + 1;
    Entry *e = malloc(sizeof *e + size);
    if (e == NULL) return NULL;
    memcpy(e->key, key, size);
    e->value = 0;
    size_t b = hash_text(key) % t->bucket_count;
    e->next = t->buckets[b];
    t->buckets[b] = e;
    t->count++;
    return &e->value;
}

static void table_free(Table *t) {
    for (size_t b = 0; b < t->bucket_count; b++) {
        Entry *e = t->buckets[b];
        while (e != NULL) {
            Entry *next = e->next;
            free(e);
            e = next;
        }
    }
    free(t->buckets);
}

int main(void) {
    const char *words[] = {"tea", "milk", "tea", "bread", "tea", "milk"};
    Table t;
    if (table_init(&t, 8) != 0) return 1;
    for (size_t i = 0; i < 6; i++) {
        int *n = table_add(&t, words[i]);
        if (n == NULL) return 1;
        ++*n;
    }
    printf("%zu %d %d %d\n", t.count, *table_get(&t, "tea"),
           *table_get(&t, "milk"), table_get(&t, "salt") == NULL);
    table_free(&t);
    return 0;
}
```

Output:
```text
3 3 2 1
```

### Reading the code

`hash_text` is a well-known simple function called FNV-1a. Each character changes the number, and the multiplication spreads the change over all bits. Unsigned arithmetic wraps around on purpose.

`char key[]` at the end of `Entry` is the flexible array member from the lesson on structs. The entry and its key are one block, so one `malloc` and one `free` are enough. The table stores its own copy of the key. If it kept only the pointer, it would break as soon as the caller reuses its buffer.

`table_get` returns the **address** of the value, or `NULL`. This says "missing" clearly and lets the caller change the value directly. `table_add` finds the key or creates it with 0.

After the bucket is found, `strcmp` is still necessary. Equal hashes do not mean equal keys.

### Growing

The average length of a chain is the number of entries divided by the number of buckets, the **load factor**. If the table never grows, the chains become long and the search is linear again. So when the load factor passes about 0.75 or 1, make a new array of twice the size and move every entry. This is **rehashing**.

```c
static int table_grow(Table *t) {
    Table bigger;
    if (table_init(&bigger, t->bucket_count * 2) != 0) return -1;
    for (size_t b = 0; b < t->bucket_count; b++) {
        Entry *e = t->buckets[b];
        while (e != NULL) {
            Entry *next = e->next;
            size_t target = hash_text(e->key) % bigger.bucket_count;
            e->next = bigger.buckets[target];
            bigger.buckets[target] = e;
            e = next;
        }
    }
    free(t->buckets);
    t->buckets = bigger.buckets;
    t->bucket_count = bigger.bucket_count;
    return 0;
}
```

The entries themselves are not copied, only linked into new chains. So pointers to values stay valid. If the new array cannot be allocated, the old table is untouched and still works, only slower.

### Open addressing and its trap

With open addressing you look at place `h`, then `h + 1` and so on until you find the key or an empty place. Deleting is the difficult part. If you simply empty a place, later keys that were pushed further on can no longer be found, because the search stops too early. You must mark it as "deleted", which is called a **tombstone**, or move the following entries back. The table must also never become full, so it grows earlier, at around 70 percent.

### Attacks on hash tables

If users choose the keys, an attacker can send thousands of keys that all land in one bucket. Each lookup then walks a long chain, and the server stands still. Protect yourself with a hash function that mixes in a random secret chosen at the start of the program.

### Exercise

Write `int table_remove(Table *t, const char *key)` for the table above. Use the pointer to a link from the lesson on lists. It returns 1 if the key existed.

### Solution

```c
static int table_remove(Table *t, const char *key) {
    Entry **link = &t->buckets[hash_text(key) % t->bucket_count];
    while (*link != NULL) {
        Entry *e = *link;
        if (strcmp(e->key, key) == 0) {
            *link = e->next;
            free(e);
            t->count--;
            return 1;
        }
        link = &e->next;
    }
    return 0;
}
```

`link` starts at the bucket itself, so the first entry needs no special case. The entry is taken out of the chain before it is freed. All pointers that `table_get` returned for this key are invalid after that, and this belongs in the comment of the function.

### Key points

- A hash picks the bucket, and a comparison of the keys is still needed.
- Chaining keeps a list per bucket, and open addressing stores entries in the array.
- Grow the table when the load factor gets close to 1, or 0.7 with open addressing.
- The table owns copies of its keys.
- Deleting with open addressing needs tombstones or moving entries back.

### Questions

Question: What is the time of a lookup in a hash table, and when does it get worse?
Answer: It is constant on average if the hash spreads the keys well and the table grows with the number of entries. In the worst case all keys share one bucket and the lookup is linear. That happens with a bad hash function, a table that never grows, or keys chosen by an attacker.

Question: Compare chaining with open addressing.
Answer: Chaining is simple, deletes easily and tolerates a high load, but needs an allocation per entry and follows pointers. Open addressing keeps everything in one array and is faster for small entries, but must stay partly empty and needs tombstones or shifting for deletion.

Question: Why must the table copy the key string?
Answer: The caller's text may be a buffer that is reused for the next input or a local array that ends. If the table stored only the pointer, its keys would change or dangle. With a copy, the table owns its keys and frees them itself.

Question: What is rehashing?
Answer: When the load factor gets too high, a larger array of buckets is allocated and every entry is placed again, because its bucket depends on the size. It costs linear time, but it happens rarely when the size doubles, so an insertion stays constant on average.

## Trees and generic containers
A **binary search tree** keeps its values in order. Each node has up to two children. Everything in the left part is smaller, and everything in the right part is larger. Searching, adding and visiting in order follow directly from this rule.

```c
#include <stdio.h>
#include <stdlib.h>

typedef struct Tree {
    int key;
    struct Tree *left, *right;
} Tree;

static int tree_insert(Tree **link, int key) {
    while (*link != NULL) {
        if (key == (*link)->key) return 0;
        link = key < (*link)->key ? &(*link)->left : &(*link)->right;
    }
    Tree *node = calloc(1, sizeof *node);
    if (node == NULL) return -1;
    node->key = key;
    *link = node;
    return 1;
}

static const Tree *tree_find(const Tree *t, int key) {
    while (t != NULL && t->key != key) t = key < t->key ? t->left : t->right;
    return t;
}

static int tree_height(const Tree *t) {
    if (t == NULL) return 0;
    int l = tree_height(t->left), r = tree_height(t->right);
    return 1 + (l > r ? l : r);
}

static void tree_print(const Tree *t) {
    if (t == NULL) return;
    tree_print(t->left);
    printf("%d ", t->key);
    tree_print(t->right);
}

static void tree_free(Tree *t) {
    if (t == NULL) return;
    tree_free(t->left);
    tree_free(t->right);
    free(t);
}

int main(void) {
    int keys[] = {50, 20, 70, 10, 30, 60};
    Tree *root = NULL;
    for (size_t i = 0; i < 6; i++) {
        if (tree_insert(&root, keys[i]) < 0) return 1;
    }
    tree_print(root);
    printf("\n%d %d %d\n", tree_find(root, 30) != NULL,
           tree_find(root, 31) == NULL, tree_height(root));
    tree_free(root);
    return 0;
}
```

Output:
```text
10 20 30 50 60 70
1 1 3
```

`tree_insert` uses a pointer to the link again, so the empty tree needs no special case. `tree_print` visits left, node, right: this is called **in-order**, and it gives the sorted order. `tree_free` must free the children first (**post-order**), because the links are gone after `free(t)`.

Each step down halves the remaining keys, if the tree is **balanced**. Then a million keys need about 20 steps. But if the keys arrive in sorted order, every node has only a right child. The tree is a linked list then, and a search takes a million steps. Balanced trees such as red-black trees or AVL trees turn nodes around while inserting to keep the height small. Databases use **B-trees**, which hold many keys per node, because fewer steps mean fewer accesses to the disk.

One detail about safety: `tree_height`, `tree_print` and `tree_free` are recursive, and their depth is the height of the tree. For a balanced tree this is harmless. For a tree that has become one long chain, a million levels can overflow the call stack. If the keys come from strangers, use a balanced tree or a loop with a stack of your own.

### Removing a node

There are three cases. A leaf is simply removed. A node with one child is replaced by that child. A node with two children takes the key of its successor, the smallest key in its right part, and then the successor is removed, which has at most one child. Be ready to explain this in an interview.

### Tree, hash table or sorted array?

| Need | Best fit |
|---|---|
| only look up by exact key | hash table |
| keys in order, next larger key, all keys in a range | balanced tree |
| data built once and then only read | sorted array with binary search |
| always take the smallest item | heap in an array |

A **heap** is a tree without pointers. The children of the item at place `i` are at `2 * i + 1` and `2 * i + 2`, and every parent is smaller than its children. Adding and taking the smallest cost O(log n). It is the usual form of a priority queue.

### One container for all types

The structures so far hold only `int`. C has no templates, but it has `void *`, `memcpy` and function pointers. This dynamic array stores items of any type, because it knows their size.

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    unsigned char *data;
    size_t item_size;
    size_t count;
    size_t capacity;
} Array;

static int array_push(Array *a, const void *item) {
    if (a->count == a->capacity) {
        size_t wanted = a->capacity == 0 ? 4 : a->capacity * 2;
        if (wanted > (size_t)-1 / a->item_size) return -1;
        void *bigger = realloc(a->data, wanted * a->item_size);
        if (bigger == NULL) return -1;
        a->data = bigger;
        a->capacity = wanted;
    }
    memcpy(a->data + a->count * a->item_size, item, a->item_size);
    a->count++;
    return 0;
}

static void *array_at(Array *a, size_t i) {
    return i < a->count ? a->data + i * a->item_size : NULL;
}

static int by_double(const void *l, const void *r) {
    double x = *(const double *)l, y = *(const double *)r;
    return (x > y) - (x < y);
}

int main(void) {
    Array prices = {.item_size = sizeof(double)};
    double values[] = {9.5, 2.25, 4.0, 7.75, 1.5};
    for (int i = 0; i < 5; i++) {
        if (array_push(&prices, &values[i]) != 0) return 1;
    }
    qsort(prices.data, prices.count, prices.item_size, by_double);
    double *cheapest = array_at(&prices, 0);
    printf("%.2f %zu %d\n", *cheapest, prices.count,
           array_at(&prices, 9) == NULL);
    free(prices.data);
    return 0;
}
```

Output:
```text
1.50 5 1
```

`data` is an `unsigned char *`, so arithmetic counts bytes and the position of item `i` is `i * item_size`. The user passes the address of an item, and the array copies it. The compiler cannot check that you put doubles in and take doubles out. One small function per type around it, such as `prices_push(Array *a, double v)`, gives this check back.

Other ways to write generic code in C are macros that create the functions for a given type, and `_Generic` from C11, which chooses an expression by the type of its argument:

```c
#define print_value(x) _Generic((x), \
    int: print_int, \
    double: print_double, \
    char *: print_text, \
    const char *: print_text)(x)
```

Both text types are listed, because a string literal counts as `char *` here.

### Exercise

Write a function `is_search_tree` that checks whether all keys of a tree obey the rule. Pass the limits that a subtree must respect as extra parameters. Why is it not enough to compare each node with its two children?

### Solution

```c
#include <stdio.h>

typedef struct Tree {
    int key;
    struct Tree *left, *right;
} Tree;

static int is_search_tree(const Tree *t, const int *low, const int *high) {
    if (t == NULL) return 1;
    if (low != NULL && t->key <= *low) return 0;
    if (high != NULL && t->key >= *high) return 0;
    return is_search_tree(t->left, low, &t->key)
        && is_search_tree(t->right, &t->key, high);
}

int main(void) {
    Tree d = {60, NULL, NULL};
    Tree b = {20, NULL, &d};
    Tree c = {70, NULL, NULL};
    Tree a = {50, &b, &c};
    printf("%d ", is_search_tree(&a, NULL, NULL));
    d.key = 30;
    printf("%d\n", is_search_tree(&a, NULL, NULL));
    return 0;
}
```

Output:
```text
0 1
```

In the first tree, 60 is larger than its parent 20, which looks right. But it lies in the left part of 50, where nothing above 50 may be. So each node must obey the limits of all its ancestors. The limits are passed as pointers, because `NULL` can then say "no limit". A special number such as `INT_MIN` could also be a real key.

### Key points

- In a search tree, left is smaller and right is larger, for whole subtrees.
- Search and insertion take O(log n) in a balanced tree and O(n) in a degenerate one.
- In-order gives sorted keys, and freeing needs post-order.
- Generic containers in C store the item size, copy with `memcpy` and compare through function pointers.
- `void *` gives up type checks, so wrap it in small typed functions.

### Questions

Question: When does a binary search tree become slow, and what is the remedy?
Answer: When keys arrive in sorted or nearly sorted order, each node gets only one child and the tree degenerates to a list with linear search. Self-balancing trees such as red-black or AVL trees restructure during insertion and deletion so that the height stays logarithmic.

Question: How do you delete a node with two children from a search tree?
Answer: Find its successor, the smallest key in the right subtree. Copy that key into the node, then delete the successor, which has no left child and is therefore easy to remove. The predecessor from the left subtree works in the same way.

Question: Why must a tree be freed in post-order?
Answer: The links to the children are stored in the node. If the node were freed first, reading them would be a use after free, or the children would be lost. So both subtrees are freed before the node itself.

Question: How do you write a container in C that works for any type?
Answer: Store the item size and move items as bytes with memcpy, and let the user pass addresses and compare functions, as qsort does. Alternatives are arrays of void pointers, macros that generate code per type, or intrusive links inside the user's struct. Each trades type safety, speed or readability.
