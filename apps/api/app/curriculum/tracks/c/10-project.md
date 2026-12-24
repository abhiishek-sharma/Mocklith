---
title: Project: a calculator for the terminal
level: advanced
---

## Project part 1: from characters to tokens
In this chapter you build a calculator. The user types `rate = 1.5` and then `(rate + 2) * 4`, and the program answers `14`. It sounds small, but it contains the front half of every compiler: reading characters, understanding structure, reporting errors at the right place. It also uses what you have learned: pointers, structs, tagged values, error handling and tests.

### Plan

The work is split into steps that know nothing about each other.

```text
calc/
  Makefile
  lexer.h   lexer.c     characters to tokens
  parser.h  parser.c    tokens to a result
  vars.h    vars.c      named values
  main.c                reads lines, prints answers
  tests.c
```

A **token** is the smallest unit with a meaning: a number, a name, a symbol. The text `(rate+2)*4` has the tokens `(`, `rate`, `+`, `2`, `)`, `*`, `4`. The part that creates them is called a **lexer**. After it, nobody has to think about spaces or digits any more.

```c
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef enum { TOK_END, TOK_NUMBER, TOK_NAME, TOK_SYMBOL, TOK_ERROR } TokenKind;

typedef struct {
    TokenKind kind;
    size_t position;
    double number;
    char symbol;
    char name[16];
} Token;

typedef struct {
    const char *start;
    const char *cursor;
} Lexer;

static Token next_token(Lexer *lexer) {
    while (isspace((unsigned char)*lexer->cursor)) lexer->cursor++;
    const char *p = lexer->cursor;
    Token token = {.kind = TOK_ERROR, .position = (size_t)(p - lexer->start)};

    if (*p == '\0') {
        token.kind = TOK_END;
    } else if (isdigit((unsigned char)*p)) {
        char *end = NULL;
        token.number = strtod(p, &end);
        token.kind = TOK_NUMBER;
        lexer->cursor = end;
    } else if (isalpha((unsigned char)*p)) {
        size_t length = 0;
        while (isalnum((unsigned char)p[length])) length++;
        if (length < sizeof token.name) {
            memcpy(token.name, p, length);
            token.name[length] = '\0';
            token.kind = TOK_NAME;
        }
        lexer->cursor += length;
    } else {
        if (strchr("+-*/()=", *p) != NULL) token.kind = TOK_SYMBOL;
        token.symbol = *p;
        lexer->cursor++;
    }
    return token;
}

int main(void) {
    const char *text = "rate = (2.5+x1) $ 3";
    Lexer lexer = {text, text};
    for (;;) {
        Token t = next_token(&lexer);
        if (t.kind == TOK_END) break;
        if (t.kind == TOK_NUMBER) printf("number %g\n", t.number);
        if (t.kind == TOK_NAME) printf("name %s\n", t.name);
        if (t.kind == TOK_SYMBOL) printf("symbol %c\n", t.symbol);
        if (t.kind == TOK_ERROR) printf("error at %zu\n", t.position);
    }
    return 0;
}
```

Output:
```text
name rate
symbol =
symbol (
number 2.5
symbol +
name x1
symbol )
error at 16
number 3
```

### Reading the lexer

The state is a struct with two pointers and no global variable. So two lexers can exist at the same time, and tests are independent. `start` is kept only to compute positions for error messages.

One character is enough to decide which kind of token begins. A digit starts a number, a letter starts a name, everything else is a symbol or an error. `strtod` reads the number and tells through `end` where it stopped. It knows forms such as `1e3`, and also hexadecimal ones such as `0x10`. If you do not want that, you must read the digits by yourself.

`isspace` and the others get an `unsigned char`, for the reason explained in the lesson on strings. `strchr` is safe here, because the zero character was handled first. `strchr(text, '\0')` would find the terminator and give a true result.

A name that is too long becomes an error token and is not cut. If it were cut, two different long names would become the same variable. The cursor moves on in every case, so the loop always comes to an end. Check this property for each lexer that you write.

`TOK_ERROR` is a normal token. The lexer reports and does not decide. The parser above it will turn it into a message.

### Design questions

Why not one function that calculates while it reads characters? It works for `1 + 2` and breaks down with parentheses, precedence and good error messages. The split costs a few lines and makes each half simple.

Why does the lexer not check whether the tokens make sense in this order? Because `) 3 +` consists of valid tokens. Order is a matter of the grammar, and that belongs to the parser. If both check a little, neither is complete.

Why return the token by value? It has about 48 bytes and is used at once. No memory must be allocated or freed. If speed mattered, the name could be a pointer and a length into the input text.

### Exercise

Add the comparison symbol `==` without breaking the single `=`. Describe the change and the token that you would return. Which general rule does the lexer follow here?

### Solution

```c
} else if (p[0] == '=' && p[1] == '=') {
    token.kind = TOK_SYMBOL;
    token.symbol = 'E';
    lexer->cursor += 2;
}
```

This branch must stand before the one for single symbols. Reading `p[1]` is safe, because `p[0]` is not the terminator. The letter `E` is a private code for `==`. In a larger language an enum with a name for each symbol is better. The rule is called **longest match**: the lexer always takes the longest token that fits.

### Key points

- A lexer turns characters into tokens and hides spaces and digits from the rest.
- Keep its state in a struct, not in globals.
- Remember the position of each token for error messages.
- Every branch must move the cursor, or the loop never ends.

### Questions

Question: What is a token, and why does a program split text into tokens first?
Answer: A token is the smallest meaningful unit, such as a number, a name or an operator. The parser then works with a short sequence of clear units and does not deal with spaces, digits or character limits. Each half can be written and tested alone.

Question: Why should an overlong name be an error and not be cut?
Answer: Cutting would silently change the meaning. Two different names with the same beginning would refer to the same variable. An error tells the user what is wrong and keeps the program predictable.

Question: How do you make sure that a lexer always terminates?
Answer: Every call must either return the end token or move the cursor forward by at least one character, also for characters that are errors. I check each branch for this, and a fuzz test with a time limit confirms it.

## Project part 2: parsing with recursion
Now the tokens must be understood. `2 + 3 * 4` is 14 and not 20, because `*` binds more tightly. `(2 + 3) * 4` is 20. A method that handles both, and is easy to write by hand, is the **recursive descent parser**. It has one function for each level of the grammar.

### The grammar

```text
expression = term   { ("+" | "-") term }
term       = factor { ("*" | "/") factor }
factor     = number | "(" expression ")" | "-" factor
```

The braces mean "zero or more times". An expression is a sum of terms, a term is a product of factors, and a factor is a number or something in parentheses. The precedence is built into the levels: a sum asks for complete products first.

```c
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>

enum { MAX_DEPTH = 100 };

typedef struct {
    const char *start;
    const char *cursor;
    const char *error;
    size_t error_position;
    int depth;
} Parser;

static char peek(Parser *p) {
    while (isspace((unsigned char)*p->cursor)) p->cursor++;
    return *p->cursor;
}

static double fail(Parser *p, const char *message) {
    if (p->error == NULL) {
        p->error = message;
        p->error_position = (size_t)(p->cursor - p->start);
    }
    return 0;
}

static double expression(Parser *p);

static double factor(Parser *p) {
    if (p->depth >= MAX_DEPTH) return fail(p, "too deeply nested");
    p->depth++;
    double value = 0;
    char c = peek(p);
    if (isdigit((unsigned char)c)) {
        char *end = NULL;
        value = strtod(p->cursor, &end);
        p->cursor = end;
    } else if (c == '-') {
        p->cursor++;
        value = -factor(p);
    } else if (c == '(') {
        p->cursor++;
        value = expression(p);
        if (peek(p) == ')') p->cursor++;
        else fail(p, "expected )");
    } else {
        fail(p, "expected a number");
    }
    p->depth--;
    return value;
}

static double term(Parser *p) {
    double value = factor(p);
    while (p->error == NULL && (peek(p) == '*' || peek(p) == '/')) {
        char op = *p->cursor++;
        double right = factor(p);
        if (op == '*') value *= right;
        else if (right == 0) return fail(p, "division by zero");
        else value /= right;
    }
    return value;
}

static double expression(Parser *p) {
    double value = term(p);
    while (p->error == NULL && (peek(p) == '+' || peek(p) == '-')) {
        char op = *p->cursor++;
        double right = term(p);
        value = op == '+' ? value + right : value - right;
    }
    return value;
}

static void calculate(const char *text) {
    Parser p = {.start = text, .cursor = text};
    double value = expression(&p);
    if (p.error == NULL && peek(&p) != '\0') fail(&p, "unexpected text");
    if (p.error != NULL) {
        printf("%s at %zu\n", p.error, p.error_position);
    } else {
        printf("%g\n", value);
    }
}

int main(void) {
    calculate("2 + 3 * 4");
    calculate("-(2 + 3) * 4 / 8");
    calculate("10 - 4 - 3");
    calculate("2 * (3 + ");
    calculate("7 / (2 - 2)");
    calculate("1 2");
    return 0;
}
```

Output:
```text
14
-2.5
3
expected a number at 9
division by zero at 11
unexpected text at 2
```

To keep the listing short, it reads the characters directly. With the lexer from part 1, `peek` would look at the current token, and the rest stays the same.

### How it works

Take `2 + 3 * 4`. `expression` calls `term`, which calls `factor` and gets 2. `term` sees no `*`, so it returns 2. `expression` sees `+` and calls `term` again. This one gets 3, sees `*`, gets 4, and returns 12. The sum is 14.

`10 - 4 - 3` must be `(10 - 4) - 3`. The loop does this from left to right. If `expression` called itself for the right side, the result would be `10 - (4 - 3)`. This is a classic error, and a test for it belongs in every parser.

`expression`, `term` and `factor` call each other in a circle, so one of them needs a prototype before its definition. That is the line `static double expression(Parser *p);`.

### Error handling

The first error is stored, and later ones are ignored, since they are often only a consequence. After an error the functions return 0, and the loops end because they test `p->error`. So no function has to pass a special value through all levels, and `calculate` looks at one place.

The position is worth its four lines. "expected a number at 9" helps a user, "syntax error" does not.

After the expression, the text must be finished. Without the check for the terminator, `1 2` would give 1 and the rest would be ignored in silence.

### The limit

A user can type 100000 opening brackets. Every level needs a stack frame, and the program would crash. `MAX_DEPTH` prevents this. Recursion that depends on foreign input always needs a limit. Fuzz tests find a missing one within seconds.

### Calculating or building a tree

This parser calculates at once. A real language would create a tree of nodes, the **syntax tree**: a node for `+` with two children. Then the same expression can be calculated many times, optimized or translated to machine code. The functions stay the same. They return a pointer to a node and not a number, and an arena is the right place for the nodes.

### Exercise

Add a power operator `^` that binds more tightly than `*` and works from right to left, so that `2 ^ 3 ^ 2` is `2 ^ 9`, which is 512. Write the new rule of the grammar and the function.

### Solution

```c
/* power = factor [ "^" power ]      term now calls power */
static double power(Parser *p) {
    double base = factor(p);
    if (p->error == NULL && peek(p) == '^') {
        p->cursor++;
        return pow(base, power(p));
    }
    return base;
}
```

The function calls **itself** for the right side and not `factor` in a loop. This makes the operator work from right to left. `pow` is in `<math.h>` and needs `-lm`. In this version `-2 ^ 2` gives 4, because the minus belongs to `factor`. In mathematics it is usually -4, so you would have to move the minus to a level above `power`. The recursion here also needs the depth limit.

### Key points

- One function per grammar level gives the precedence.
- A loop makes an operator work from left to right, and recursion on the right side makes it work from right to left.
- Store the first error with its position, and let all loops stop.
- Check that nothing is left after the expression.
- Limit the depth of recursion that depends on input.

### Questions

Question: How does a recursive descent parser handle precedence?
Answer: Each level of precedence has its own function. The function for addition calls the one for multiplication to get its operands, and that one calls the function for numbers and parentheses. So products are complete before they are added.

Question: Why does `10 - 4 - 3` give 9 in a badly written parser?
Answer: The rule was written with recursion on the right side, as in expression = term "-" expression. That groups the operation as 10 - (4 - 3). A loop that combines the running value with the next term groups from the left and gives 3.

Question: Why does a parser need a limit on nesting?
Answer: Every open bracket is a level of recursion and takes stack space. Input with a hundred thousand brackets would overflow the stack and crash the program, which an attacker can use. A counter with a clear error message prevents it.

## Project part 3: variables, the main loop and tests
Two parts are missing: named values, and a loop that talks to the user. Then come the tests and the build file, and the project is complete.

### A store for variables

A calculator has few variables, so an array with a linear search is enough. It is simple, needs no `malloc` and is fast for 32 entries. If the limit ever hurts, replace the inside with the hash table from the last chapter. The header with the two functions stays the same.

```c
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

enum { MAX_VARS = 32, NAME_SIZE = 16 };

typedef struct {
    char name[NAME_SIZE];
    double value;
} Variable;

typedef struct {
    Variable items[MAX_VARS];
    size_t count;
} Variables;

static double *vars_find(Variables *vars, const char *name) {
    for (size_t i = 0; i < vars->count; i++) {
        if (strcmp(vars->items[i].name, name) == 0) return &vars->items[i].value;
    }
    return NULL;
}

static bool vars_set(Variables *vars, const char *name, double value) {
    double *found = vars_find(vars, name);
    if (found != NULL) {
        *found = value;
        return true;
    }
    size_t length = strlen(name);
    if (vars->count == MAX_VARS || length >= NAME_SIZE) return false;
    Variable *v = &vars->items[vars->count++];
    memcpy(v->name, name, length + 1);
    v->value = value;
    return true;
}

int main(void) {
    Variables vars = {0};
    vars_set(&vars, "rate", 1.5);
    vars_set(&vars, "rate", 2.5);
    vars_set(&vars, "n", 4);
    printf("%g %zu %d\n", *vars_find(&vars, "rate"), vars.count,
           vars_find(&vars, "x") == NULL);

    char name[8];
    int stored = 0;
    for (int i = 0; i < 40; i++) {
        snprintf(name, sizeof name, "v%d", i);
        stored += vars_set(&vars, name, i);
    }
    printf("%d %zu\n", stored, vars.count);
    return 0;
}
```

Output:
```text
2.5 2 1
30 32
```

The second part of `main` tests the limit: 30 of 40 new names fit next to the two old ones. The function refuses the others and changes nothing.

### Connecting everything

The parser gets a pointer to the variables, and `factor` gets a new branch:

```c
} else if (token.kind == TOK_NAME) {
    const double *found = vars_find(p->vars, token.name);
    if (found == NULL) return fail(p, "unknown name");
    value = *found;
    advance(p);
}
```

An assignment is a line that starts with a name and `=`. The function for a line looks at the first two tokens, calculates the right side, and stores the value only if there was no error. So `x = 1 / 0` leaves the old `x` untouched.

The loop reads from a `FILE *`, not from the keyboard directly:

```c
int run_session(FILE *in, FILE *out) {
    char line[256];
    Variables vars = {0};
    int errors = 0;
    while (fgets(line, sizeof line, in) != NULL) {
        size_t length = strcspn(line, "\n");
        if (line[length] == '\0' && !feof(in)) {
            fprintf(out, "error: line too long\n");
            int c;
            while ((c = fgetc(in)) != '\n' && c != EOF) {
            }
            errors++;
            continue;
        }
        line[length] = '\0';
        if (length > 0 && !run_line(line, &vars, out)) errors++;
    }
    return errors;
}

int main(void) {
    return run_session(stdin, stdout) == 0 ? EXIT_SUCCESS : EXIT_FAILURE;
}
```

A line without a line break is either the last one or too long. In the second case the rest is read and thrown away, so that it is not taken as a new line. Because `run_session` takes two streams, a test can write a session into `tmpfile()` and compare the output.

### Tests as a table

For a function from text to result, a table of cases is the most compact form. A new case is one line.

```c
#include <math.h>
#include <stdio.h>

static double evaluate(const char *text) {
    double a = 0, b = 0;
    char op = 0;
    if (sscanf(text, "%lf %c %lf", &a, &op, &b) != 3) return NAN;
    switch (op) {
        case '+': return a + b;
        case '*': return a * b;
        case '/': return b == 0 ? NAN : a / b;
        default: return NAN;
    }
}

int main(void) {
    static const struct { const char *text; double want; } cases[] = {
        {"2 + 3", 5},
        {"4*2.5", 10},
        {"1 / 0", NAN},
        {"2 ?", NAN},
    };
    size_t total = sizeof cases / sizeof cases[0], passed = 0;
    for (size_t i = 0; i < total; i++) {
        double got = evaluate(cases[i].text);
        int same = isnan(cases[i].want) ? isnan(got)
                                        : fabs(got - cases[i].want) < 1e-9;
        if (same) passed++;
        else printf("FAIL %s: got %g\n", cases[i].text, got);
    }
    printf("%zu of %zu passed\n", passed, total);
    return passed == total ? 0 : 1;
}
```

Output:
```text
4 of 4 passed
```

`evaluate` stands in for the real parser here, so that the listing runs alone. `NAN` marks the cases where an error is expected. It must be tested with `isnan`, since NaN is not equal to anything, not even to itself.

Good cases for this project: precedence, `10 - 4 - 3`, a double minus `--5`, missing brackets, an empty line, only spaces, a name of 15 and of 16 letters, 101 brackets, and an assignment with an error.

When a user reports a wrong result, first add the input to the table and see it fail. Then repair the program. The case stays in the table, so this bug cannot come back without being noticed.

### The Makefile

```make
CFLAGS = -std=c17 -Wall -Wextra -g -MMD -MP
LDLIBS = -lm
CORE = lexer.o parser.o vars.o session.o

calc: main.o $(CORE)
	$(CC) $^ $(LDLIBS) -o $@

tests: CFLAGS += -fsanitize=address,undefined
tests: LDFLAGS += -fsanitize=address,undefined
tests: tests.o $(CORE)
	$(CC) $(LDFLAGS) $^ $(LDLIBS) -o $@
	./tests

.PHONY: clean tests
clean:
	rm -f calc tests *.o *.d

-include *.d
```

The lines with `tests: CFLAGS +=` change the options for this target only. Run `make clean` between the two builds, because both use the same object files. A larger project would use two build directories.

### Going further

Add functions such as `sqrt(x)`, with a table of names and function pointers. Build a syntax tree in an arena, and compute it many times with different variables. Write a fuzz test for `run_line`. Each of these is a good story for an interview: say what you built, what went wrong and how you found it.

### Exercise

Users ask for the last result under the name `ans`. Which part of the program changes, and what must happen after a line with an error?

### Solution

Only the function for a line changes. After a successful calculation it calls `vars_set(vars, "ans", value)`. The parser needs no change, because `ans` is a normal variable. After an error nothing is stored, so `ans` keeps the last good result. Before the first result `ans` is unknown, and the user gets the message for an unknown name. You may want to refuse `ans = 5`, since the next result would overwrite it.

### Key points

- Start with the simplest structure that fits, behind an interface that allows a change.
- Let the main loop take streams, so that whole sessions can be tested.
- Handle lines that are too long, and throw their rest away.
- Store a result only when the whole line was correct.
- Table tests make it cheap to add a case for every bug that you find.

### Questions

Question: Why is an array with linear search acceptable for the variables here?
Answer: There are at most 32 short names, so a search takes well under a microsecond and all entries lie together in memory. It needs no allocation and has few places for bugs. The interface hides the choice, so a hash table can replace it if the number grows.

Question: How do you test a program that reads from the keyboard?
Answer: Separate the loop from the source of the input. The function takes FILE pointers for input and output. The real program passes stdin and stdout, and a test passes a temporary file with a prepared session and compares what was written.

Question: What happens in a program that uses fgets when a line is longer than the buffer?
Answer: fgets returns the first part without a line break, and the next call returns the rest as if it were a new line. The program must notice the missing line break, and either grow the buffer or report the line and skip the rest.
