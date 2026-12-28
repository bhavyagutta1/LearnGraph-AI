# LearnGraph AI: Research

**Event:** Gemini 4 Sprints, Hyderabad | **Track:** Education | **Participation:** Individual
**RPI stage:** 1 of 3 (Research) | **Date:** 28 December 2026

## 1. The idea in one line

LearnGraph AI finds the earlier concept a student is missing, teaches it, then checks that they have learned it.

## 2. The problem

Engineering students often know that an answer is wrong but not why. The real cause is frequently an earlier concept. A student stuck on Dynamic Programming may actually be stuck on recursion.

Common results:

- They memorize solutions and cannot solve a changed version.
- They attempt advanced topics before the basics are ready.
- They get general explanations that miss their actual mistake.
- They do not know what to study next.

These points come from the project brief. They have not been tested with students yet (see section 8).

## 3. Users

| User | Need |
|---|---|
| **Primary:** engineering students in Computer Science and related branches | Find and fix the concept that is blocking them |
| **Possible later:** faculty and training teams | See which concepts a class is missing |

Only the primary user is in scope today.

## 4. What the evidence says

**AI that simply gives answers can hurt learning.** In a trial with nearly 1,000 high school maths students, those who practised with a standard chat tool scored 17% worse than the control group once the tool was removed. A version designed to give hints largely avoided that harm, but its students scored about the same as the control group in the exam. [Wharton summary](https://knowledge.wharton.upenn.edu/article/without-guardrails-generative-ai-can-harm-education), [PNAS paper](https://ideas.repec.org/a/nas/journl/v122y2025pe2422633122.html)

*What we take from it:* guide the student, then test without help. Do not promise better exam results.

**Teaching by prerequisites is an established approach.** ALEKS uses adaptive questions to work out what a student knows and is ready to learn next. [Springer study](https://link.springer.com/doi/10.1007/s40593-019-00176-0)

*What we take from it:* the method is credible, and we must not claim to have invented it.

**AI can suggest prerequisites, but the results need checking.** Researchers are actively comparing AI-predicted prerequisites with expert-defined ones. [arXiv 2507.18479](https://arxiv.org/html/2507.18479v1) We found no study covering Gemini 4 on engineering topics.

*What we take from it:* validate every generated graph and label it as AI-generated.

## 5. Existing alternatives

| Alternative | What it does well | Where LearnGraph AI differs |
|---|---|---|
| Gemini Guided Learning, ChatGPT Study Mode | Guide students step by step instead of just answering ([Pearson overview](https://pearson.com/international-schools/international-schools-blog/2026/02/what-is-gemini_s-guided-learning-and-chatgpts-study-mode-.html)) | We show a visible concept map and use it to choose what is taught |
| ALEKS | Mature adaptive testing; its school product covers maths and science for grades 3-12 ([McGraw Hill](https://mheducation.com/prek-12/program/microsites/MKTSP-GAB02M0.html)) | We focus on engineering topics, accept code and written answers, and create maps on demand |
| Coding practice sites | Large problem sets and automatic pass or fail results | We look for the concept behind the failure |
| Video courses | Complete, structured content | We start from the student's own mistake |

The last two rows are general knowledge, not checked against specific products.

## 6. What makes it different

No single part is new. The value is the full loop:

1. Diagnose the student's own answer.
2. **Confirm** the gap with short check questions.
3. Use the graph to find the earliest missing concept.
4. Teach only that concept.
5. Re-test, update the graph and return to the original topic.

**Line for judges:** "A chatbot answers the question you asked. LearnGraph finds the question you should have asked first."

## 7. Is it possible in one day?

| Question | Finding |
|---|---|
| Can every listed subject work? | Yes, if Gemini creates each topic's graph on demand. Hand-building about 50 entries is not realistic. |
| Can every subject be checked for accuracy? | No. We review two topics, test six and label the rest. |
| Can Gemini return structured data? | Yes. Google's `gemini-api` skill documents JSON output with a fixed schema. |
| Which model? | `gemini-4-hydrogen`, Google's fast, lower-cost Gemini 4 model. |
| What does it cost? | $1.50 per million input tokens and $7.50 per million output tokens ([Google](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-hydrogen/)). Our estimate is about $0.10 per full student journey. |
| Can it be hosted publicly? | Yes, on Cloud Run, if the event project has billing and the right permissions. |

## 8. What we have not confirmed

- Submission deadline, required items and judging criteria
- Whether the event account can use `gemini-4-hydrogen` and Cloud Run
- Credit limit on the event account
- Real student feedback. Asking 2-3 people at the event to try it would help.

## 9. Research decision

**Go ahead,** with one topic-independent engine, graphs generated on demand, two reviewed demo topics and honest labels on everything else.
