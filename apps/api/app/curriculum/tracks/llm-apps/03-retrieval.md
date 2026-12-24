---
title: Answers from your own documents
level: intermediate
---

## Retrieval augmented generation from question to answer
A model knows only its training data and what stands in the prompt. Your handbook, your contracts and yesterday's prices are in neither. **Retrieval augmented generation**, or RAG, solves this: search your own documents for the passages that fit the question, put them into the prompt, and let the model answer from them. It is the most common design of LLM applications at work.

### The two halves

**Before any question** (indexing):

1. Load the documents and extract clean text.
2. Split them into passages, called **chunks**.
3. Store each chunk with its source in a search index.

**For each question** (answering):

1. Search the index for the best few chunks.
2. Build a prompt with these chunks and the question.
3. Let the model answer, with a reference to the chunks it used.
4. Check the answer and show the sources.

Here is the whole idea in one small program. The search only counts shared words, and the program stops at the finished prompt, which is the text that a real model would get. The parts are the same as in a large system.

```python
CHUNKS = [
    ("refunds.md", "Refunds are paid within five days after the return arrives."),
    ("shipping.md", "Standard shipping takes three days. Express takes one day."),
    ("gifts.md", "Gift cards are valid for three years and cannot be refunded."),
]


def words(text):
    return {w.strip(".,?").lower() for w in text.split()}


def search(question, k=2):
    scored = [(len(words(question) & words(t)), s, t) for s, t in CHUNKS]
    best = sorted(scored, key=lambda row: -row[0])[:k]
    return [(source, text) for score, source, text in best if score > 0]


def build_prompt(question, found):
    parts = [f'<source id="{n}" file="{s}">\n{t}\n</source>'
             for n, (s, t) in enumerate(found, 1)]
    return "\n".join([
        *parts,
        "Answer only from the sources and name them like [1].",
        "If the sources do not contain the answer, reply: not found.",
        f"Question: {question}",
    ])


question = "How many days does express shipping take?"
print(build_prompt(question, search(question)))
print(search("Do you repair bicycles?"))
```

Output:
```text
<source id="1" file="shipping.md">
Standard shipping takes three days. Express takes one day.
</source>
<source id="2" file="refunds.md">
Refunds are paid within five days after the return arrives.
</source>
Answer only from the sources and name them like [1].
If the sources do not contain the answer, reply: not found.
Question: How many days does express shipping take?
[]
```

The second question finds nothing. Then the app should say so and not call the model at all. An empty search is information, and a system that hides it will invent answers.

### Why not simply train the model on the documents?

People often ask this in interviews. Compare:

| Need | RAG | Fine-tuning on documents |
|---|---|---|
| New or changed fact | update the index in seconds | train again |
| Source of an answer | known | unknown |
| Different rights for users | filter in the search | impossible, all is in the weights |
| Deleting a document | remove it from the index | train again without it |
| Good for | facts | style, format, special tasks |

Training puts knowledge in the weights only in a blurred way, and the model may mix it up. So: retrieval for facts, fine-tuning for behavior. Both can be combined.

### Why not put everything in the prompt?

If all your text fits in the context window and you have few questions, do exactly that. It is simple and nothing can be missed by the search. With more text it becomes slow and expensive, since every question pays for all documents, and the model uses facts less reliably when they are hidden in a mass of unrelated text.

### Where it goes wrong

A wrong answer has one of these causes, and each needs another cure:

1. **The document is missing** or its text was extracted badly. Fix the loading.
2. **The search missed the right chunk.** Fix chunks, search or ranking.
3. **The chunk was found, but the model ignored or misread it.** Fix the prompt, or send fewer chunks.
4. **The document itself is wrong or old.** Fix the content and show dates.

Always look at the retrieved chunks first. If the right passage was not found, no wording of the prompt can help. Beginners lose days on the prompt while the search is broken.

> Access rights belong in the search. If a user may not read a document, its chunks must not be fetched for that user. A line in the prompt such as "do not reveal salaries" is no protection.

### Exercise

A user asks "Can I refund a gift card?". Run the search above in your head: which words of the question occur in `gifts.md` and in `refunds.md`? What does this show about search by equal words?

### Solution

The words are can, i, refund, a, gift and card. The gift text has "gift", but "cards" and "refunded" are other forms, so it matches one word. The refunds text has "refunds", which is not "refund", so it matches none. The right chunk still wins, but only just. Equal words are a weak signal: other word forms and synonyms are missed. The next lesson uses meaning instead, and the one on hybrid search combines both.

### Key points

- RAG searches your documents, puts the best passages in the prompt and lets the model answer from them.
- Use retrieval for facts and fine-tuning for behavior.
- When an answer is wrong, first check whether the right chunk was retrieved.
- Apply access rights in the search, not in the prompt.
- Let the system say "not found".

### Questions

Question: What is retrieval augmented generation, and which problem does it solve?
Answer: Before the model answers, the application searches a document collection and puts the best passages in the prompt. So the model can use private and recent facts, and the answer can point to its sources. It also makes updates and access rights easy, since the facts live in an index and not in the weights.

Question: Your RAG system gives a wrong answer. How do you find the cause?
Answer: I look at the chunks that were retrieved. If the right passage is not there, I check whether the document was loaded, how it was split and how the search ranked it. If it was there, the problem is the prompt, too much other text, or the model. If the passage itself is wrong, the content must be fixed.

Question: When is RAG not needed?
Answer: When all the text fits comfortably in the prompt and there are few requests, when the facts are in a database that a query can answer exactly, or when the task needs no outside facts, such as rewriting a text.

Question: Why is fine-tuning a poor way to teach a model the company handbook?
Answer: The model stores facts only in a blurred way, it cannot name a source, and each change needs new training. Rights per user are impossible. An index can be updated at once and filtered for each user.

## Embeddings and search by meaning
A customer writes "I want my money back". The help page is titled "Refunds". They share no word, and still mean the same. **Embeddings** make this visible to a program. They turn text into numbers in such a way that similar meaning gives similar numbers.

### Text as a point

An **embedding model** reads a text and returns a list of numbers, a vector, often with several hundred to a few thousand numbers. The numbers have no names. Only the comparison counts: texts with similar meaning point in similar directions. The usual measure is **cosine similarity**, the cosine of the angle between two vectors. The value 1 means the same direction, and about 0 means no relation.

```python
import numpy as np

vectors = {
    "refund": [0.9, 0.1, 0.0],
    "I want my money back": [0.8, 0.2, 0.1],
    "parcel has not arrived": [0.1, 0.9, 0.1],
    "sunny weather": [0.0, 0.1, 0.9],
}


def cosine(a, b):
    a, b = np.array(a), np.array(b)
    return float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b)))


query = vectors["I want my money back"]
for text, vector in vectors.items():
    print(f"{cosine(query, vector):.2f}  {text}")
```

Output:
```text
0.98  refund
1.00  I want my money back
0.36  parcel has not arrived
0.15  sunny weather
```

These vectors were written by hand to show the idea. A real model learned them from many millions of pairs of texts, for example a question and its answer. In training, vectors of matching pairs are pulled together, and the others are pushed apart.

### How a search works

1. When a document is indexed, embed each chunk and store the vector next to the text.
2. When a question comes, embed the question with the **same** model.
3. Find the stored vectors with the highest similarity.

With some thousand chunks, comparing with all of them takes milliseconds. For millions you need a special index that finds almost all of the nearest vectors much faster. A vector database, or an extension of a normal database, does this for you.

Some models were trained with different forms for questions and passages and need a short prefix, such as `query:` and `passage:`, or a setting for the kind of input. Read the description of your model. If you leave this out, the search still works, only worse, and nothing tells you.

### What embeddings are bad at

- **Exact strings.** Order codes, error numbers, part numbers and rare names carry little meaning. `E-4021` and `E-4012` look almost the same to the model.
- **Negation.** "The device is waterproof" and "The device is not waterproof" are often close together, because they are about the same thing.
- **Numbers and dates.** "Costs under 50" is a filter for a database, not a direction.
- **Always an answer.** The search returns the nearest chunks even when nothing fits. You need a limit for the similarity, found by looking at good and bad matches of your own data. A value from another project does not transfer, since each model has its own range.

### Similar is not the same as useful

A question and its answer are not similar texts in every way. "How long does a refund take?" is closest to other questions about refunds, not always to the sentence with the number of days. Models trained for search handle this better than models trained only to find similar sentences. So choose a model made for search, and test it on your own questions. Public rankings help to make a short list, but your texts, your language and your subject decide.

When you compare models, look at quality on your test questions, the languages covered, the longest text it accepts (longer text may be cut without a message), the size of the vector, which decides the memory, and whether it can run on your own machines.

### Changing the model

Vectors from two models cannot be compared, even if they have the same length. A new model means embedding all chunks again. So store the original text and the name of the embedding model with each vector, build the new index next to the old one, compare both on test questions, and then switch.

### Other uses

Embeddings are useful beyond search. You can find duplicates among support tickets, group feedback by topic, recommend similar articles, or pick the best few-shot examples for an input. A simple classifier on top of embeddings, such as logistic regression, is often a cheap and fast alternative to a call to a large model.

### Exercise

You index 200,000 chunks. Each vector has 768 numbers of 4 bytes. How much memory do the vectors need? Would you need a special index?

### Solution

```python
size = 200_000 * 768 * 4
print(round(size / 1e6), "MB")
```

Output:
```text
614 MB
```

It fits easily in the memory of one machine. An exact comparison of one question with all vectors is about 150 million multiplications, which a modern processor does in some tens of milliseconds. For a few requests per second this is enough. A special index becomes useful with more chunks or more traffic.

### Key points

- An embedding is a vector for the meaning of a text, and close directions mean related texts.
- Question and chunks must be embedded with the same model, in the form the model expects.
- Embeddings are weak at exact codes, negation and numbers.
- The nearest chunk is not always a good one, so set a limit from your own data.
- A new embedding model means a new index.

### Questions

Question: What is an embedding, and how is it used for search?
Answer: It is a list of numbers that a model computes for a text, so that texts with similar meaning have similar directions. All chunks are embedded in advance. The question is embedded with the same model, and the chunks with the highest similarity are returned.

Question: Users who search for an exact order code get poor results from your embedding search. Why, and what helps?
Answer: A code has almost no meaning for the embedding model, so different codes look alike. I add keyword search, which matches exact strings, and combine both lists. If the input looks like a code, I can also query the database directly.

Question: You switch to a better embedding model for new documents only. What happens?
Answer: Vectors of two models lie in different spaces, so their similarities have no meaning, and results get worse without any error. All documents must be embedded again with the new model, best in a second index, before the switch.

Question: The search returns five chunks for a question that your documents do not cover. How do you handle this?
Answer: Nearest neighbor search always returns something. I set a limit for the score, chosen on questions with and without an answer, and tell the model to say that nothing was found. I test this with questions that have no answer.

## Loading and splitting documents
Search finds chunks, and the model sees only chunks. So the way you split a document decides what can be found and understood. Bad splitting is one of the most frequent causes of bad answers, and it is easy to look at: read twenty of your own chunks.

### Get clean text first

Text from web pages contains menus and cookie notices. PDF files hold letters with positions, not paragraphs, so columns get mixed, tables fall apart, and headers repeat on each page. Scans hold only pictures and need text recognition. Before anything else:

- Remove menus, footers and page numbers, and join words that were cut at a line end.
- Keep headings, lists and tables as structure, for example as Markdown.
- Store with each document its source, title, date, language and who may read it.
- Remove exact duplicates and old versions. Five copies of one page fill all places in the search result.

### Why split at all

A long text gets one vector, and this vector is an average of all its topics, so it matches nothing well. The model also gets too much text around the one fact that matters. But a chunk that is too small loses its meaning. "It takes five days" helps nobody if the sentence before it, which says what takes five days, is in another chunk.

### Ways to split

**Fixed size with overlap.** Take a number of tokens and repeat some of them in the next chunk, so that a fact at the border is complete in at least one of them.

```python
def fixed(words, size, overlap):
    step = size - overlap
    last = max(len(words) - overlap, 1)
    return [" ".join(words[i : i + size]) for i in range(0, last, step)]


text = "refunds take five days after we receive the returned item"
for chunk in fixed(text.split(), size=5, overlap=2):
    print("|", chunk)
```

Output:
```text
| refunds take five days after
| days after we receive the
| receive the returned item
```

It is simple and works for any text, but it cuts sentences in half.

**By structure.** Split at headings first, then at paragraphs, then at sentences, and only as far as needed to stay under the limit. Small neighbors are joined. This keeps things together that the author wrote together, and it is the best start for most documents.

```python
def by_structure(document, limit):
    chunks, title, current = [], "", []

    def close():
        if current:
            chunks.append(f"{title}: " + " ".join(current))
            current.clear()

    for block in document.strip().split("\n\n"):
        if block.startswith("## "):
            close()
            title = block[3:]
        else:
            size = sum(len(b.split()) for b in current)
            if size + len(block.split()) > limit:
                close()
            current.append(block)
    close()
    return chunks


page = """## Refunds

They are paid within five days.

Gift cards cannot be refunded.

Shipping costs are only paid back if the item was broken.

## Repairs

Send the item with form R2."""
for chunk in by_structure(page, limit=12):
    print("|", chunk)
```

Output:
```text
| Refunds: They are paid within five days. Gift cards cannot be refunded.
| Refunds: Shipping costs are only paid back if the item was broken.
| Repairs: Send the item with form R2.
```

Each chunk starts with its heading. Without it, "They are paid within five days" would be useless.

**By meaning.** Compare the embeddings of neighboring sentences and cut where the similarity drops. It costs more and is not always better, so test it against splitting by structure.

### Size

There is no right number. 200 to 500 tokens is a common start. Short facts, such as questions and answers, want small chunks. Explanations and contracts want larger ones. Try two or three sizes on your test questions and measure how often the right passage is found. The chunk must also fit in the longest input of your embedding model, because extra text is often cut without a warning.

### Search small, read large

Small chunks are found well, and large ones are understood well. You can have both:

- **Parent document.** Search in small chunks, but give the model the whole section around the hit.
- **Neighbors.** Add the chunk before and the one after.
- **Context line.** Put a sentence in front of each chunk before indexing: title, section, product, year. It can be written by a model that sees the whole document. A chunk "The limit is 30" becomes "Travel policy 2026, hotels: the limit is 30".

### Tables, code and pictures

Do not cut a table in the middle. Keep it whole, repeat the header row if it must be split, or write each row as a sentence with the column names. Split code by function or class. Describe pictures in text with a model that reads images, and index the description. If exact numbers matter, load the table in a database and let the model ask for it through a tool.

### Keeping the index fresh

Documents change. Give each chunk an id made from the document and its position, and store a hash of the text. On an update, compute the chunks again, embed only those whose hash is new, and **delete** the chunks that no longer exist. Forgotten old chunks are a common reason for answers that were right last year.

### Exercise

`fixed(words, size=200, overlap=50)` runs on a text of 1,000 words. How many chunks do you get, and how many words are stored in total? Work it out before you look.

### Solution

The step is 150, and the starts are 0, 150, 300, 450, 600, 750 and 900. The chunk that starts at 750 ends at 950, so one more is needed, and it holds only the 100 words from 900 to 1,000. That gives 7 chunks and 6 times 200 plus 100, so 1,300 words. The overlap costs 30 percent more storage and embedding work, and the same sentence can appear twice in a search result, so remove near duplicates before you build the prompt.

### Key points

- Clean the text and keep its structure before you split it.
- Split along headings and paragraphs, and put the title into each chunk.
- Small chunks are found better, and large ones are understood better. Search small and give the model more.
- Choose the size by measuring on your own questions.
- On updates, delete old chunks as well as adding new ones.

### Questions

Question: What happens if chunks are too large or too small?
Answer: A large chunk mixes several topics, so its vector matches nothing well, and the model gets much irrelevant text. A small one is found precisely but may miss the context that makes it understandable. I test some sizes on real questions and often search small chunks but pass the surrounding section.

Question: Why do chunks overlap, and what is the drawback?
Answer: A fact at a border would be cut in two, and the overlap keeps it whole in one chunk. The drawback is more storage and embedding work, and the same sentence can appear twice in the results, so duplicates should be removed.

Question: The assistant still quotes a rule that was removed from the handbook months ago. What is the likely cause?
Answer: The index still holds the old chunks. The update added new ones but did not delete those that no longer exist. I would use stable ids per document, compare hashes on each update and delete what is gone, and show the date of the source with the answer.

Question: How would you handle PDF files with many tables?
Answer: I use an extraction tool that keeps tables as rows and columns, keep each table whole with its title, or write rows as sentences with column names. If users ask for sums or exact values, I load the tables into a database and let the model query it through a tool.

## Hybrid search and reranking
Search by meaning misses exact words, and search by words misses meaning. Good systems use both, join the two lists, and then let a slower and more exact model sort the best hits. This three-step design finds the right passage much more often than one method alone.

### Keyword search with BM25

The standard formula for keyword search is **BM25**. It gives a document points for each word of the question that it contains:

- A **rare** word counts more than a common one. "Invoice" says more than "the".
- More occurrences count more, but less and less each time. The tenth "refund" adds almost nothing.
- **Long** documents get less for the same count, because they contain more words anyway.

```python
from collections import Counter
from math import log

DOCS = {
    "d1": "error e4021 means the paper tray is empty",
    "d2": "error e4012 means the cover is open",
    "d3": "the printer does not print because there is no paper",
}
TERMS = {name: text.split() for name, text in DOCS.items()}
AVERAGE = sum(len(t) for t in TERMS.values()) / len(TERMS)


def bm25(query, k1=1.5, b=0.75):
    scores = {}
    for name, terms in TERMS.items():
        counts, score = Counter(terms), 0.0
        for word in query.split():
            having = sum(word in t for t in TERMS.values())
            rarity = log(1 + (len(TERMS) - having + 0.5) / (having + 0.5))
            length = 1 - b + b * len(terms) / AVERAGE
            tf = counts[word]
            score += rarity * tf * (k1 + 1) / (tf + k1 * length)
        scores[name] = round(score, 2)
    return sorted(scores.items(), key=lambda item: -item[1])


print(bm25("error e4021"))
```

Output:
```text
[('d1', 1.48), ('d2', 0.51), ('d3', 0.0)]
```

`k1` controls how quickly repeated words stop adding points, and `b` how strongly long texts are held back. The code `e4021` occurs in one document only, so it decides the ranking. Embeddings would see little difference between `d1` and `d2`.

### Joining two lists

You cannot simply add the scores. BM25 gives values such as 1.4 or 17, and cosine similarity gives values below 1. **Reciprocal rank fusion** looks only at the positions. Each list gives a document `1 / (60 + rank)`, and the shares are added. The constant 60 keeps the first place from deciding everything.

```python
def fuse(*lists, constant=60):
    points = {}
    for ranked in lists:
        for rank, name in enumerate(ranked, start=1):
            points[name] = points.get(name, 0) + 1 / (constant + rank)
    return sorted(points, key=lambda name: -points[name])


by_words = ["d1", "d2", "d7", "d4"]
by_meaning = ["d3", "d1", "d4", "d9"]
print(fuse(by_words, by_meaning))
```

Output:
```text
['d1', 'd4', 'd3', 'd2', 'd7', 'd9']
```

A document that is good in both lists goes to the top. You need no training and no scaling, so it is a strong default. If you have many labeled questions, you can instead learn weights for scaled scores.

### Reranking

An embedding model turns question and chunk into vectors **separately**. That is why it is fast: the chunk vectors are computed in advance. But the model never sees the two together. A **reranker**, usually a **cross-encoder**, reads question and chunk as one text and returns one score for how well they fit. It notices that "not waterproof" does not answer "is it waterproof?" with yes. It is far too slow for all chunks, so it gets only the best 20 to 100.

| Step | Works on | Aim |
|---|---|---|
| Keyword and vector search | all chunks | miss nothing: 50 to 100 candidates |
| Reranker | these candidates | the best on top |
| Prompt | 3 to 10 chunks | enough facts, little noise |

If you have no reranker, a language model can score the candidates too, at a higher cost. Measure whether the gain is worth the added delay.

### Repair the question first

Users write short, vague or dependent questions. Some cures come before the search:

- **Use the history.** "And for gift cards?" means nothing alone. Let the model rewrite it as "Can gift cards be refunded?" from the last turns. For chats this is the most valuable of these steps.
- **Split** a question with two parts into two searches, and join the results.
- **Several wordings.** Search with three versions of the question and fuse the lists.
- **A made-up answer.** Let the model write a possible answer and search with its vector, since an answer is often more similar to the passage than the question is. The made-up text is only for the search and never shown.
- **Pull out filters.** "Invoices from May" becomes a condition on the date.

Each step adds a call and some delay, so add only what your tests show to be useful.

### Diversity

The best five chunks may be five versions of one paragraph. **Maximal marginal relevance** picks chunks one by one and prefers those that fit the question and differ from what was already picked. Removing near copies has a similar effect and is simpler.

### Exercise

Without a program: in the fusion example, which document would win if `by_meaning` were `["d4", "d3", "d1"]`? Compute the points of `d1` and `d4` roughly.

### Solution

`d1` has rank 1 and rank 3: 1/61 + 1/63, about 0.0323. `d4` has rank 4 and rank 1: 1/64 + 1/61, about 0.0320. So `d1` wins narrowly. Two good places beat one first place and one middle place, and the difference is small, because the constant 60 flattens the scores.

### Key points

- BM25 rewards rare words, damps repetition and corrects for length. It is best for codes and names.
- Join lists by rank with reciprocal rank fusion, because the scores have different scales.
- A cross-encoder reads question and chunk together, so it is more exact but slow, and it sorts only the candidates.
- In a chat, rewrite the follow-up question so that it stands alone before you search.

### Questions

Question: Why combine keyword search with vector search?
Answer: They fail in different places. Keyword search finds exact codes, names and rare words but misses synonyms. Vector search finds similar meaning but is weak at exact strings. The combination finds the right passage more often than either one.

Question: Why does reciprocal rank fusion use ranks instead of scores?
Answer: The scores of BM25 and of cosine similarity have different ranges and shapes, so a sum would be ruled by one of them. Ranks are comparable. Each list adds one divided by a constant plus the rank, so documents that are high in both lists win.

Question: What is the difference between a bi-encoder and a cross-encoder?
Answer: A bi-encoder embeds question and chunk separately, so chunk vectors can be stored and searched fast. A cross-encoder reads both together and gives one score, which is more exact but must run for each pair. So the first finds candidates and the second sorts them.

Question: In your chat, the first question works, but follow-ups such as "and how long does that take?" find nothing useful. What do you do?
Answer: The search sees only the last message, which has no subject. I let a small model rewrite it with the last turns as a complete question and search with that. I keep the original wording for the answer.

## Measuring retrieval and grounded answers
A RAG system has two parts that can fail, so it needs two kinds of measurement: did the search find the right passage, and did the answer stay with it? If you measure only the final answer, you do not know what to repair.

### Build the test set

Collect 50 to 200 real questions, and for each the passages that answer it. Take questions from support mails and search logs. If you have none, let a model write questions for random chunks, and correct them by hand, because generated questions copy the words of the chunk and are too easy. Include:

- questions with codes and names, and questions in other words than the text,
- questions that need two passages,
- questions that your documents **cannot** answer.

### Measures for the search

- **Recall at k**: the share of the right passages that are among the first `k` results. This is the main number, because what is not found cannot be used.
- **Precision at k**: the share of the first `k` results that are right. Low values mean much noise in the prompt.
- **Reciprocal rank**: 1 divided by the position of the first right result. The mean over all questions is called **MRR**.
- **nDCG** also handles degrees, such as "exact answer" and "somewhat useful", and gives more credit to good results at the top.

```python
def recall_at(k, ranked, right):
    return len(set(ranked[:k]) & right) / len(right)


def reciprocal_rank(ranked, right):
    for position, chunk in enumerate(ranked, start=1):
        if chunk in right:
            return 1 / position
    return 0.0


tests = [
    (["c4", "c1", "c9"], {"c1"}),
    (["c2", "c3", "c7"], {"c2", "c7"}),
    (["c5", "c6", "c8"], {"c3"}),
]
for k in (1, 3):
    mean = sum(recall_at(k, r, right) for r, right in tests) / len(tests)
    print(f"recall at {k}: {mean:.2f}")
print(f"MRR: {sum(reciprocal_rank(r, s) for r, s in tests) / len(tests):.2f}")
```

Output:
```text
recall at 1: 0.17
recall at 3: 0.67
MRR: 0.50
```

These measures need no language model, so they run in seconds. Use them for every decision about chunk size, embedding model and fusion. Choose `k` as the number of chunks that you really put in the prompt.

### Measures for the answer

- **Faithfulness**, or groundedness: is each statement of the answer supported by the chunks in the prompt?
- **Relevance**: does it answer the question that was asked?
- **Correctness**: does it agree with the known right answer?
- **Refusal**: does it say "not found" when the passage is missing, and only then?

An answer can be faithful and wrong, if the source is wrong. And it can be right but not faithful, if the model used its own knowledge. The second case is dangerous, because next time that knowledge may be false.

For faithfulness, a model can split the answer into single statements and check each against the chunks. A later lesson shows how to trust such a judge.

### Sources that code can check

Ask the model to name a source number after each statement, and to copy the exact words that support it. Then test both with ordinary code.

```python
import re

SOURCES = {
    1: "Refunds are paid within five days after the return arrives.",
    2: "Gift cards are valid for three years.",
}


def check(answer):
    found = []
    for sentence in re.split(r"(?<=\])\s+", answer.strip()):
        match = re.search(r'"(.+?)" \[(\d+)\]$', sentence)
        if not match:
            found.append(("no quote", sentence))
        elif match[1] not in SOURCES.get(int(match[2]), ""):
            found.append(("quote not in source", sentence))
        else:
            found.append(("ok", sentence))
    return found


answer = """You get your money soon: "paid within five days" [1]
Gift cards last long: "valid for five years" [2]
You can also call us. [2]"""
for result, sentence in check(answer):
    print(f"{result:20} {sentence}")
```

Output:
```text
ok                   You get your money soon: "paid within five days" [1]
quote not in source  Gift cards last long: "valid for five years" [2]
no quote             You can also call us. [2]
```

The second quote was changed by the model, and the test found it. Accept small differences in spaces and case, but not in words or numbers. A correct quote does not prove that the conclusion is right, but it removes most inventions, and readers can check the rest with one click.

### From a bad number to a repair

| What you see | Likely cause | Try |
|---|---|---|
| Low recall at 50 | text not indexed, or bad chunks | look at the chunks, add keyword search |
| High recall at 50, low at 5 | bad order | a reranker |
| Good recall, wrong answers | too much noise, unclear prompt | fewer chunks, better prompt, quotes |
| Invented answers without a passage | no way out | score limit, "not found" rule |
| Good tests, unhappy users | the test set is not like real use | add real questions |

Go through this table from the top. Work on the answer is wasted while the search still fails.

### Exercise

System A has recall at 5 of 0.90 and faithful answers in 70 percent of the cases. System B has recall of 0.70 and faithful answers in 95 percent. Where would you work first in each?

### Solution

In A the search is good, but the answers leave the sources. I would work on the prompt: fewer chunks, quotes for each statement and a check in code, or another model. In B the model behaves well, but in 30 percent of the cases the passage is missing. No prompt can repair that, so I would look at the failed questions and improve chunks, add keyword search or a reranker.

### Key points

- Measure search and answer separately, on real questions with known passages.
- Recall at k comes first, because the model cannot use what was not found.
- Faithful means supported by the given sources. It is not the same as correct.
- Ask for quotes with source numbers, and compare them with the sources in code.
- Include questions without an answer in the test set.

### Questions

Question: How do you evaluate a RAG system?
Answer: In two parts. For the search I use questions with known passages and compute recall at k and MRR. For the answer I check whether each statement is supported by the passages, whether the question is answered and whether the system declines when the passage is missing. Then I know which part to repair.

Question: What is the difference between a faithful and a correct answer?
Answer: Faithful means that the given sources support every statement. Correct means that it agrees with reality. An answer from an outdated document is faithful but wrong, and an answer from the model's own knowledge can be correct but not faithful.

Question: Recall at 50 is 0.95, but recall at 5 is 0.55. What do you do?
Answer: The right passages are found but stand too low in the list. That is a ranking problem, so I add a reranker for the top 50, or tune the fusion of keyword and vector search. New chunking or a new embedding model is not the first thing to try.

Question: How can you check citations without another model?
Answer: I ask for the exact words from the source together with its number, and test in code whether these words occur in that source. A changed or invented quote is found at once. It does not prove that the conclusion is right, but it is cheap and strict.
