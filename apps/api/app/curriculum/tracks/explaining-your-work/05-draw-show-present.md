---
title: Draw, show and present
level: intermediate
---

## Draw your architecture on a whiteboard
"Can you draw that?" comes in most technical interviews, on a wall, on paper or in a shared drawing program. The drawing is not art. It is a tool that lets two people speak about the same thing. **Architecture** here means the main parts of a system and how they work together.

### Before the first line

Decide what the picture should show. One picture has one topic: the parts, or the way of one request, or the tables, or the machines. If you mix them, nobody can read it.

Then say it: "I will draw the main parts and then follow one order through them."

### The simple language of boxes

You need only a few signs, and you should say what they mean:

- A box is a program that runs.
- A cylinder is something that stores data.
- An arrow goes from the one who asks to the one who answers.
- A label on the arrow says what passes: "order", "list, at 18:00".
- A dashed line is something that happens later or in the background.
- A frame around boxes shows what belongs together, for example what is yours.

Five to seven boxes are enough. Start on the left with the person who uses it and go to the right.

```text
 shop             our system                       outside
+--------+  order  +--------+  save  +----------+
| tablet | ------> | server | -----> | database |
+--------+ <------ +--------+        +----------+
            ok                            |
                                          | all orders, 18:00
                                          v
                                     +----------+  list  +--------+
                                     | list job | -----> | bakery |
                                     +----------+        +--------+
```

### Speak while you draw

Draw one box, say what it does, then draw the next. If you draw in silence for three minutes and then turn around, the listener has missed the thoughts. A good order:

1. The user and the first contact.
2. The path of the most important request, up to the place where data is stored.
3. The answer on its way back.
4. What happens in the background.
5. Now the hard places: mark one with a star and say, "This is where we had trouble."

Write big. Leave space, because the interviewer will add something. Ask "Is the size all right?" if you share a screen.

### Your part

Draw a line around your part or use a second color: "I built what is inside this frame. The tablet page is by a colleague, and I know how it talks to the server, but not how it is built inside." It answers the question about your part before it comes.

### Go deeper in the right place

When the overview is there, ask: "Where shall I go into detail?" If they leave it to you, take your most interesting place and draw it new on a free spot, larger. Do not press more details into the overview.

For a request with several steps, a list with time from top to bottom is often clearer than a picture:

```text
1  tablet -> server     save order 812, 40 rolls
2  server -> database   is it before 18:00? then insert
3  server -> tablet     saved, version 3
4  tablet               shows a green line
```

### Questions that follow each drawing

- What happens if this arrow fails?
- Which of these boxes exists only once?
- Where does the data live, and how long?
- Who may use this arrow?
- Which part do you deploy alone, and which ones only together?

Walk along each arrow before the interview and answer the first question for each. "If the tablet gets no answer, it keeps the order and sends it again. The server recognizes the number of the order, so nothing is saved twice."

### If you never drew it before

Draw it at home three times. The first time you will notice that you do not know what an arrow means. The second time it will be too full. The third time it is usually good. Do it from memory and compare it with the code.

### Private systems

You may draw a simplified version without names: "server", "stock system of the customer". Say that you leave out details that you may not show.

### Exercise

Draw the parts of this program with boxes and arrows, as text: users upload a photo; the server stores it and answers at once; a second program makes a small version of each photo later and stores it as well; the page shows the small version as soon as it exists.

### Solution

```text
+------+  photo  +--------+  file  +---------+
| page | ------> | server | -----> | storage |
+------+ <------ +--------+        +---------+
           ok        :                |    ^
                     : task      file |    | small version
                     v                v    |
                +-------+  next   +---------------+
                | tasks | ------> | resize worker |
                +-------+         +---------------+
```

The text drawing is rough, and that is fine. What counts is what you say with it: the solid way is what the user waits for, and the dotted line to the tasks happens in the background. The worker takes the next task, reads the file from the storage and writes the small version back. The first question will be what happens when the worker stops: the tasks wait, new photos have no small version for some time, and the page shows a placeholder.

### Key points

- One picture shows one topic, with five to seven boxes, arrows with labels, and you explain the signs.
- Speak while you draw, along the path of one request.
- Mark your own part and the hard place.
- Know for each arrow what happens when it fails.

### Questions

Question: How do you begin when you are asked to draw the architecture of your project?
Answer: I say what the picture will show, start with the user, and follow the most important request to the storage and back. I speak while I draw and use few boxes with labeled arrows. After the overview I ask where they want details.

Question: What makes an architecture drawing hard to understand?
Answer: Too many boxes, arrows without a label or with unclear meaning, and mixing topics such as tables, machines and requests in one picture. Internal names without an explanation also block the listener. I would rather draw a second picture for a second topic.

Question: The interviewer points at an arrow and asks what happens if it fails. How do you prepare for this?
Answer: Before the interview I go through each connection and write down what the user sees, whether data is lost and how it is repaired. In the talk I go through that case step by step. If I do not know, I say what I would expect and how I would test it.

## Walk through your code and give a demo
Some interviews want to see your project itself. You share the screen, show the program, or open the code. Without a plan, this becomes a tour through folders that nobody enjoys.

### A demo that works

A **demo** shows the program in use. It should last three to five minutes and tell a small story with one user and one goal.

1. Say who you are playing: "I am a shop manager, it is five o'clock, and I need more rolls than usual tomorrow."
2. Do the main thing from beginning to end.
3. Show one place where the program thinks for the user, such as a warning.
4. Show one error case on purpose: "If I enter 4,000 instead of 400, it asks back."
5. Stop, and say what you did not show.

Do not show each menu. Do not start with registering and logging in, but have a user ready.

### Prepare against bad luck

- Test data that make sense: "Bakery North", not "test123 asdf".
- Large text, few open windows, no private messages on the screen.
- A recording or a few screenshots, in case the network or the service fails.
- The live version opened a few minutes before, because some hosting services put unused programs to sleep.
- A saved state that surely works. Do not change anything in the last hour.

If something fails, say what you see, try once more, and then use the recording. "It cannot reach the server. I will show you the recording and look for the reason later" sounds professional. Five minutes of searching with someone watching does not.

### A tour through the code

Choose the path yourself and tell it before: "I will show you what happens when an order is saved. That is four files."

1. **Structure in 20 seconds**: "Here are the pages, here the rules, here everything that talks to the database."
2. **The entrance**: the place at which the request arrives.
3. **The core**: the function that you want to be judged by.
4. **A test** for this function.
5. **One place that you do not like**, with a reason.

Look at the code with the eyes of the listener. They read it for the first time. Scroll slowly, say the line number, and give them ten seconds of silence for each new screen.

### Explain a function

Say first what it promises, then how it works, then why it is written like that. Do not read the lines aloud.

```python
def next_open_day(day, closed_days, limit=30):
    """Return the first day from `day` on that is not closed."""
    for offset in range(limit):
        candidate = day + offset
        if candidate not in closed_days:
            return candidate
    raise ValueError("no open day within the limit")


print(next_open_day(10, {10, 11, 13}))
```

Output:
```text
12
```

**Weak example.** "Here is a for loop, it goes through the range, and here is an if, and if it is not in there, then we return it."

**Stronger example to adapt.** "This function finds the next day on which the shop is open. Closed days come as a set, so looking one up is fast. The important part is the limit: if someone marks each day as closed by mistake, it stops with an error after 30 days instead of running forever. That had happened to us once. I would call the days real dates today, not numbers."

It names the purpose, a choice, a reason from real life and an improvement.

### Questions about code

- "Why is this here and not there?" Explain the border between the parts.
- "What happens with an empty list?" Follow the code and say what it really does.
- "How would you test this?" Name the normal case, the edges and an error.
- "What if you had to change X?" Show the places that would be touched. Few places are a good sign.

If you find an error while showing, say so: "I see it right now: with a limit of zero it would report an error, although nobody has looked. That is not good." Finding your own errors makes a good impression.

### Someone else's code in your repository

Say it before they ask: "This file was created by the framework, and that one is from a colleague." In group projects, show only parts that you can explain.

### Exercise

You have four minutes to show a page on which club members book a tennis court. Write the story of the demo in four steps, and choose the error case.

### Solution

1. "I am Omar, and I want to play on Thursday evening." The page opens with a logged-in user and a filled calendar. 2. He chooses 18:00 and sees the booking in the calendar at once. 3. The error case: a second window with another member tries the same hour and gets the message that it was just taken, with two free hours next to it. 4. Omar cancels, and the hour becomes free in the second window. Then: "I did not show the page for the caretaker, who can close courts." The error case is chosen well because it demonstrates the only difficult thing about such a program: two people at the same time.

### Key points

- A demo is a story with one user and one goal, plus one error case on purpose.
- Prepare data, a logged-in user and a recording.
- For code, announce the path: structure, entrance, core, test, a place you do not like.
- Explain a function by its promise, then its choices and reasons, never line by line.

### Questions

Question: What do you do when your live demo fails in an interview?
Answer: I say calmly what I see, try once again, and then switch to a recording or screenshots that I prepared. I do not search for the error in front of them for minutes. Afterwards I can say what I suspect and how I would check it.

Question: How do you present a function to someone who has never seen your code?
Answer: First its purpose and what it promises, with an example of input and result. Then one or two decisions with their reasons, and what happens at the edges. I do not read the lines aloud, because they can do that themselves.

Question: Which place in your code would you show if you could choose only one?
Answer: The one in which a rule of the real problem is solved and that I wrote myself, together with its test. It should be short enough to understand in a few minutes. I add what I would improve in it today.

## Give a technical presentation
For some jobs you give a talk of 10 to 45 minutes, about a project or a given topic, to several people. Afterwards they ask questions. The rules from the earlier lessons stay the same, but a talk has no one who guides you with questions. You must build the way yourself.

### Read the task

Clarify before you write the first slide: how long is the talk, and how long are the questions? Who listens, and what do they know? Do they want one project, an overview, or a solution to their case? Is there a screen, and which one? Can you send the slides before?

### One message

Finish this sentence: "When they leave the room, they should remember that..." For example: "...most lost orders came from two people at the same form, and one number in each row solved it." Everything that does not help this sentence goes out, even if it was much work.

### A structure for 20 minutes

| Minutes | Part |
|---|---|
| 0 to 2 | The problem with one real case |
| 2 to 4 | Who I am here: team, my part, limits |
| 4 to 8 | Overview of the solution, with one drawing |
| 8 to 15 | The one difficult point, in depth |
| 15 to 18 | What came out, with a source |
| 18 to 20 | What I would do differently, and the message again |

Begin with the case and not with an agenda. "On a Tuesday in March, a shop had no rolls, although it had ordered 400" gets attention at once.

### Slides

- One thought on each slide, and the title says this thought as a sentence: "Two people overwrite each other" instead of "Problem analysis".
- Few words, large letters. If you read out the slide, the audience does not need you.
- Show code only in small pieces, up to about ten lines, with the important line marked.
- Build a drawing step by step, box by box.
- One chart answers one question. Name the axes, and say what one should see.
- No customer data and nothing internal. Ask if you are not sure.

About one slide per one or two minutes is a good measure. Put extra slides after the end, for questions that you expect.

### Practice

Say the whole talk aloud with a clock at least twice, and once in front of somebody. Most talks are longer on the second try than you thought. Decide in advance what you will skip if time gets short: "If I am at minute 12 and not yet at the difficult point, I skip the second drawing." Learn only the first two sentences and the last one by heart.

### In the room

- Stand so that you see people, and speak to one person for one sentence, then to the next.
- After a new slide, be quiet for two seconds.
- If a question comes in the middle, answer briefly, or put it aside openly: "That comes in three minutes. If I forget it, please remind me."
- If you notice a mistake on a slide, correct it at once.
- Finish in time. Nobody minds a talk that is two minutes shorter.

### Questions after the talk

1. Let the person finish, and repeat a long question in short form, so everybody has heard it.
2. Answer in one or two sentences first.
3. If you do not know, say so: "I have not measured that. I would expect..., and I would test it by..."
4. If somebody wants to discuss for a long time, offer to continue afterwards.

The questions often count more than the talk, because nobody can prepare them for you. Collect the ten questions you would ask, and practice the three worst.

**Example to adapt.** "You only had 20 shops. Does that say anything about a large system?" "About load, no. The error itself does not depend on the size, two people are enough for it. With more shops it would only have been noticed earlier."

### Exercise

You have ten minutes instead of twenty for the same project. What do you cut, and what stays?

### Solution

The case at the beginning stays, but in one minute. Team and part shrink to one sentence. The overview gets one drawing and two minutes. The difficult point stays the center with about four minutes, because it carries the message. The result takes one minute, "what I would do differently" one sentence, and the message closes the talk. That is about nine minutes. Speaking twice as fast is not a way to shorten something, and cutting the difficult point would leave a talk that anybody could give.

### Key points

- Clarify time, audience and task, and find one message.
- Begin with a real case, give one overview, go deep once, and end with a sourced result.
- One thought per slide, and the title says it as a sentence.
- Practice aloud with a clock and decide beforehand what you can skip.
- For questions: short answer first, and an honest "not measured" if it is so.

### Questions

Question: How do you structure a 20-minute talk about a project?
Answer: I start with a real case that shows the problem, then say what my part was, give an overview with one drawing, and go deep into one difficult point. I close with the result and what I would change. One message connects everything, and I leave out what does not serve it.

Question: You notice in the middle of the talk that you are five minutes behind. What do you do?
Answer: I skip the part that I had marked in advance as possible to skip, and say so in one sentence. I keep the difficult point and the ending. I do not speak faster, and I do not take the time from the questions.

Question: Someone asks a question after your talk that you cannot answer. What do you say?
Answer: I say that I do not know or did not measure it, add what I would expect and why, and how I would find out. I do not guess with a confident voice. If it is important to them, I offer to send the answer later, and then I do it.
