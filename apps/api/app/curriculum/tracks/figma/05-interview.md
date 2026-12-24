---
title: Interview preparation
level: advanced
---

## Questions about design in developer interviews
Interviews for frontend, app and full stack roles often have a part about design. Sometimes it is a direct question, such as "How do you work with designers?". Sometimes you get a picture or a Figma link and one hour to build it. This lesson shows what the interviewer looks for and where candidates slip.

### What is being tested

| Question | What it is really about |
|---|---|
| How do you turn a design into code? | a method, not talent |
| What do you do if the design is incomplete? | asking early and with proposals |
| How do you make this responsive? | layout rules in place of copied numbers |
| How did you handle a conflict with a designer? | respect and options with costs |
| What is a design token? | experience with systems |
| Is this design accessible? | an eye for contrast, focus and labels |

You are not expected to be a designer. You should be able to say **why** something looks wrong, and name the rule: "The labels are as far from their own field as from the next one."

### Terms that are mixed up

| Pair | The difference |
|---|---|
| Frame and group | a box with rules, and a loose bundle |
| Component and instance | the definition, and one use of it |
| Variant and state | a chosen version, and something the browser or app decides |
| Variable and style | one value, and a bundle of properties |
| Base and meaning token | what exists, and what it is for |
| Hug and fill | follows the content, and takes the free room |
| Gap and padding | between children, and at the inner edge |
| Style guide and design system | the look, and the look with components, rules and process |
| Wireframe and prototype | a rough picture of the structure, and something you can click |
| UI and UX | the surface, and the whole experience of the user |

### Tricky points

- **"The design says 342 pixels, so I set the width to 342."** The number is a result of the frame and its padding. The rule is "fill".
- **"Hover is a prop because it is a variant."** The browser decides it, so it is CSS.
- **"Pixel perfect means that every pixel is equal."** Fonts are drawn differently on each system. A better goal is: the same tokens, the same structure, and the right behavior at every width.
- **"Dark mode is a filter over the page."** It needs its own values for the meaning tokens, and pictures and shadows need care.
- **"We made the text gray with opacity."** On another background, the contrast changes.
- **"The contrast is 4.4, that is nearly fine."** The rule has a limit and no rounding.
- **"I hide the outline, and it looks cleaner."** Keyboard users lose their place.
- **"A link that looks like a button is a button."** What it does decides: a link goes to an address, and a button does something here.

### The practical task

You get a design and one or two hours. A good order:

1. Look at everything for five minutes. Write down the parts, the repeated components and the missing states.
2. Say or write your assumptions, for example "I cut long titles after two lines."
3. Write the HTML with meaningful elements for the whole screen.
4. Set the tokens for color, space and type.
5. Build the layout from the outside in, narrow width first.
6. Add states: hover, focus, empty, error.
7. Check with a long text, a narrow window and the Tab key.
8. Write a short note about what you would do with more time.

A complete simple screen beats half of a perfect one. Commit in small steps, because many interviewers read the history. If the task allows questions, ask one or two good ones. That is part of the test.

### Talking about your work

Prepare two stories. One is about a design that you improved together with a designer, and one is about a time when you disagreed. For each: the situation, what you proposed, the result, and what you would do differently. "I showed the designer a running version on the second day, and we removed two of five steps" says more than "I am a team player".

Also prepare something about a design system, even a small one: which tokens you had, how a component got into the system, and what did not work.

### Exercise

Answer in under a minute: "You get a new design. What are your first steps?"

### Solution

"First I check that I look at the final version, and read the reason in the ticket. Then I go through the structure: which components exist already, which tokens are used, what is new. I write down what is missing, usually empty, loading and error states, long texts and the widths between phone and desktop, and send the designer a short list with proposals. After that I write semantic HTML and build the layout from the outside in with our components. I show a running version early, and at the end I check the keyboard, contrast and large text."

The answer has an order, shows the questions, and ends with checks.

### Key points

- Interviewers test your method, your questions and your eye for rules, and not your drawing.
- Explain differences with a rule, such as closeness, contrast or visual order.
- In a practical task, state assumptions, finish a simple complete version, and add states.
- Prepare one story about working well with a designer and one about a disagreement.

### Questions

Question: What does pixel perfect mean to you?
Answer: Not that two screenshots are identical, since browsers draw text differently. For me it means that spacing, sizes, colors and type use the right tokens, the structure is the same, and it behaves well at all widths and with real content. I check details together with the designer.

Question: What is the difference between a wireframe, a mockup and a prototype?
Answer: A wireframe is a rough drawing of the structure without a final look. A mockup shows the final look as a still picture. A prototype can be clicked and shows how the steps connect, and it may be rough or detailed.

Question: When is an element a link and when is it a button?
Answer: If it leads to another address, it is a link, and users can open it in a new tab. If it does something on the page, such as saving or opening a dialog, it is a button. How it looks does not matter for this choice.

Question: How do you explain to a designer that a layout does not work with real data?
Answer: I show it with real data in the browser or in a copy of the frame, because a picture convinces faster than words. Then I bring one or two proposals, such as wrapping, cutting the text or another order, and we choose together.

## Scenarios from daily work with designers
These cases come up in interviews, and also in the first months of a job. Give your own answer first. The solution shows one good way and the reasons for it.

### How to build an answer

Most of these cases have the same skeleton:

1. **Name the interest behind the request.** The designer wants people to notice something, the manager wants a date, the developer wants less risk.
2. **Bring a fact.** A measured contrast, a count of screens, a running example.
3. **Offer two ways** with their costs.
4. **Decide who decides.** Questions of look belong to design, risk and effort to development, and value and order to the product owner.
5. **Write it down** where the next person finds it.

### One case with the skeleton

The case: "The designer wants a custom select box with icons and search. The native one is ugly, they say. You have three days for the whole form."

The interest is that people find the right entry quickly, and that the form fits the brand. The fact: the list has 8 entries, and a custom box needs keyboard control, a screen reader pattern, touch behavior and tests, which takes several days by itself. The two ways: style the closed state of the native box with our border, height and arrow, which takes an hour and keeps the good behavior on phones. Or use the accessible select component of a library and give it our look, which takes about a day. With 8 entries, search has little use, so I recommend the first way now. If a later form has 200 entries, the second one is right. The designer decides on the look, and the product owner about the extra day. The result goes into the ticket and the design file.

Notice that the answer does not say "impossible". It also does not say yes and then miss the date.

### What the listener hears

- "Designers never think about real data" tells the listener that you blame people.
- "I just build what is drawn" tells them that problems will be found late.
- "I changed it, it was better" tells them that nobody can trust the design file any more.
- "I showed it with real names and we chose together" tells them that you solve problems.

### Exercise

**Late change.** It is Thursday, the release is on Monday. The designer sends a new version of the main page with another layout and new pictures. The product owner is excited. What do you do?

### Solution

I open the compare view and split the change into parts: new texts and pictures, new colors, the new layout. Then I say what each part means until Monday. Texts and pictures are safe. The layout touches the header, which is used on 30 pages, and leaves no time for tests on phones.

My proposal is to ship the small parts on Monday, and the layout a week later behind a switch, so we can show it to a few users first. The decision about the risk is made by the product owner, with these facts. I would also ask how the change came so late, but after the release and without blame. Perhaps the designer had no regular moment to see the page before.

### Exercise

**No designer.** You work in a small company without a designer. The boss asks you for a new settings page "that looks good". How do you go about it?

### Solution

I do not invent a new style. I take the spacing scale, the text sizes and the components of the existing pages. If there are none, I choose an accessible component library and keep its defaults.

First I collect the settings and group them by what users want to do, not by database tables. Each group gets a title, and the important or common ones come first. One column is enough, labels stand above the fields, and there is one primary button. Dangerous things, such as deleting the account, get their own area at the end. Then I show a simple version to two people who will use it and watch where they stop. That finds more problems than another day of polishing.

### Exercise

**The system does not have it.** The design uses a stepper with five steps. Your design system has no such component, and its team says "in three months". You need it in two weeks. What now?

### Solution

First I ask if five steps are needed. Perhaps two short pages do the job, or a simple text "Step 2 of 5" with a title, which can be made from existing parts.

If the stepper is needed, I build it in our product, with the tokens of the system and the behavior written down: keyboard, names for screen readers, narrow width. I tell the system team before I start and ask for their expected names of the props. Then our version can move into the system later, and other teams can already use it as a base. I would not copy a component from somewhere with its own colors, because it would be a foreign part that nobody maintains.

### Exercise

**The dashboard that nobody can read.** A designer gives you a dashboard with light gray numbers of 11 pixels on white. Customers have complained about the old one. The designer says: "It is clean and modern." What do you say?

### Solution

I start with the shared goal: people should read the numbers quickly. Then I measure. The gray has a contrast of about 3 to 1, and the rule for this size asks for 4.5 to 1. I also show the page on an ordinary laptop with bright light, which often works better than the rule.

I offer ways to keep it calm: a darker gray for the numbers, light gray only for lines, a size of at least 14 for values, and more empty space. If color is only used where something is wrong, the page still looks clean. If the designer disagrees, a short test with three customers decides. The contrast rule itself is not a matter of taste, so for that point I stay firm and friendly.

### Key points

- Look for the interest behind a request before you talk about the solution.
- Bring a fact or a running example, and then two options with their costs.
- Late changes can be split into safe parts and risky parts.
- Without a designer, use existing patterns, group by user tasks, and watch people use it.
- Stay firm on accessibility rules and flexible on taste.

### Questions

Question: Tell me about a time when you disagreed with a designer.
Answer: A strong answer names the topic, the interest of both sides, the fact or test you brought, and the result. For example: "The filter was hidden behind an icon. I showed that few users opened it, we tested a visible bar with five people, and kept it. Since then we look at the numbers together before a redesign."

Question: The designer is on holiday, and an important state is missing. What do you do?
Answer: I choose the solution that is closest to an existing pattern, mark it as an assumption in the ticket, and keep it easy to change. If someone else can decide, I ask that person. When the designer returns, I show it first.

Question: Your team builds everything exactly as drawn, and users still complain. What could be missing?
Answer: Drawings show the look and not whether it helps. I would look at real use: watch a few users, check where they stop, and read support requests. Missing states, slow loading and unclear texts are common causes that a static design does not show.

Question: How do you decide which design details are worth arguing about?
Answer: I look at the effect on users and at how often it appears. Contrast, focus, clear texts and errors matter always. A shared component matters because it repeats on many screens. A single small offset on a rare page is not worth a discussion.
