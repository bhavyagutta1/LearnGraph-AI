# LearnGraph AI: Business Requirements Document

**Version:** 1.0 (fresh start) | **Status:** Draft, waiting for approval | **Date:** 28 December 2026
**RPI stage:** 2 of 3 (Plan)

## 1. Goal

Build a live web app that finds the concept an engineering student is missing, teaches it, and checks that they learned it, **for any topic in the catalog**.

### Success today means

1. A public Cloud Run link works on a phone or laptop.
2. A student can complete the full learning journey.
3. Every diagnosis, lesson, question and written-answer evaluation comes from a real Gemini 4 call.
4. The same engine works across all three domains.
5. Adding a subject needs only a catalog entry, with no engine change.

## 2. Users

Engineering students, mainly Computer Science. No login is needed.

## 3. Subject catalog

All entries can be selected today. The student can also type any topic within a subject.

### Domain A: Coding and DSA

| Subject | Topics |
|---|---|
| Programming Fundamentals | Variables and Data Types, Operators, Conditional Statements, Loops, Functions, Recursion, Object-Oriented Programming |
| Data Structures | Arrays, Strings, Linked Lists, Stacks, Queues, Hashing, Trees, Binary Search Trees, Heaps, Graphs, Tries |
| Algorithms | Searching, Sorting, Binary Search, Two Pointers, Sliding Window, Recursion and Backtracking, Greedy Algorithms, Dynamic Programming, Graph Algorithms, Shortest Path Algorithms, Disjoint Set Union |
| Complexity Analysis | Time Complexity, Space Complexity, Big-O Notation, Best/Average/Worst Cases |

### Domain B: Engineering core subjects

| Subject | Suggested topics |
|---|---|
| Operating Systems | Deadlocks, CPU Scheduling, Paging |
| Database Management Systems | Normalization, Transactions, Indexing |
| Computer Networks | TCP Handshake, IP Addressing, Routing |
| Object-Oriented Programming | Inheritance, Polymorphism, Encapsulation |
| Software Engineering | SDLC Models, Testing Levels, Coupling and Cohesion |
| Theory of Computation | Finite Automata, Regular Languages, Turing Machines |
| Compiler Design | Lexical Analysis, Parsing, Code Optimization |
| Computer Organization and Architecture | Pipelining, Cache Memory, Instruction Cycle |
| Cloud Computing* | Virtualization, Service Models |
| Distributed Systems* | Consensus, CAP Theorem |
| Artificial Intelligence* | Search Strategies, Knowledge Representation |
| Machine Learning* | Overfitting, Gradient Descent |
| Cybersecurity* | Encryption, SQL Injection Prevention |

*Listed as future expansion in the brief. Included because they need no extra engine work.*

### Domain C: Programming languages

| Subject | Suggested topics |
|---|---|
| Java | Inheritance, Exceptions, Collections |
| Python | Mutable Default Arguments, List Comprehensions, Decorators |
| C++ | Pointers, References, Memory Management |
| JavaScript | Closures, Promises, Scope and Hoisting |

## 4. Student journey

| Step | Student sees | System does |
|---|---|---|
| 1. Choose | Domain, subject, topic | Loads a reviewed graph or asks Gemini to create one |
| 2. Submit | Box for a question, answer or code | Checks that the input is not empty or too long |
| 3. Diagnose | Likely misunderstanding, with the reason | Gemini diagnoses against the topic's graph |
| 4. Confirm | 1-3 short check questions | App marks them and finds the root gap |
| 5. Map | Interactive graph with the gap highlighted | App colours the graph from evidence |
| 6. Learn | Short lesson on that one gap | Gemini teaches using the student's own mistake |
| 7. Re-test | A new question | Gemini writes it; answer is evaluated |
| 8. Progress | Updated graph and next concept | App chooses the next step from the graph |

If the first answer is already correct, skip the lesson and offer a harder question.

## 5. Functional requirements

### P0: must work

| ID | Requirement |
|---|---|
| F1 | Show every domain, subject and topic from a catalog file |
| F2 | Accept a typed topic within the selected subject |
| F3 | Create a graph with Gemini for any topic without a reviewed one |
| F4 | Check every graph before use (section 6) |
| F5 | Accept text for all topics and code for coding topics |
| F6 | Return a specific diagnosis with its type, reason and suspected concept |
| F7 | Separate these types: concept gap, missing prerequisite, logic error, syntax error, calculation slip, incomplete answer, no error, unsure |
| F8 | Confirm the gap with 1-3 check questions |
| F9 | Choose the root gap using the graph, not Gemini's opinion |
| F10 | Show an interactive graph: zoom, move and select a concept |
| F11 | Teach only the root gap, with a small example and one checkpoint |
| F12 | Create a new question on the gap and evaluate the answer |
| F13 | Update the graph and recommend the next concept |
| F14 | Label each graph "Reviewed" or "AI-generated" |
| F15 | Label backup content and never present it as live Gemini output |

### P1: if time allows

- Difficulty changes with results (three levels)
- Session progress panel
- Lessons in Telugu or Hindi

### Not today

Login, saved history, analytics, file or image upload, running student code, teacher dashboard.

## 6. Knowledge graph rules

**Two link types**

- **Requires:** must be understood first. Recursion is required for Dynamic Programming. Only this type decides the teaching order.
- **Part of:** belongs inside the topic. Tabulation is part of Dynamic Programming.

**Every graph must have**

- 5-10 concepts, each with a unique ID and a one-line description
- At least one "requires" link
- No loops in the "requires" links
- No links to missing concepts
- At least three common mistakes, each linked to a concept

If a graph fails, ask Gemini to fix it once, then show a clear error.

**Colours**

| Colour | Meaning |
|---|---|
| Green | Student answered correctly on this concept |
| Red | Student answered incorrectly on this concept |
| Amber | Suspected but not confirmed |
| Grey | Not checked |

Each colour also has a text label, so it does not rely on colour alone. Green means "evidence so far", not proof of mastery.

**Root gap rule:** the failed concept that has no failed prerequisites. If the student passes every check, teach the originally suspected concept or treat the mistake as a slip.

## 7. Who decides what

| Decision | Owner |
|---|---|
| Create graph, diagnose, teach, write questions | Gemini |
| Evaluate written answers and code | Gemini, against a marking guide |
| Mark multiple-choice answers | App |
| Validate data, find root gap, choose next concept, set colours | App |

**Question safety:** a second Gemini call solves each multiple-choice question without seeing the answer. If the two answers differ, discard the question and create one more. This reduces wrong questions but cannot remove them all.

## 8. Non-functional requirements

| Area | Requirement |
|---|---|
| Speed | Show progress for every Gemini call. Aim for under 15 seconds per step, to be measured. |
| Reliability | One retry, then a clear message with a "Try again" button |
| Security | No key in the browser or source code. Student text is treated as data, not instructions. |
| Cost control | Input limit of 4,000 characters, a call limit per session and a daily limit for the app |
| Privacy | Do not ask for names or personal details. Do not log student answers. |
| Usability | Works on phone and laptop, readable without training |
| Maintainability | No topic names in engine code |

## 9. Acceptance tests

| # | Test | Pass when |
|---|---|---|
| T1 | Dynamic Programming (reviewed) | A recursion mistake leads to recursion as the root gap |
| T2 | DBMS Normalization (reviewed) | A dependency mistake leads to functional dependencies |
| T3 | Linked Lists, with code | Full journey completes |
| T4 | Operating Systems: Deadlocks | Full journey completes |
| T5 | Computer Networks: TCP Handshake | Full journey completes |
| T6 | Python: Mutable Default Arguments, with code | Full journey completes |
| T7 | A typed topic not in the list | A valid, labelled graph appears |
| T8 | Correct answer submitted | App does not invent a mistake |
| T9 | Empty, very long or unrelated input | Clear message, no crash |
| T10 | Gemini unavailable | Clear error, no fake result |
| T11 | Search the engine code for topic names | None found |
| T12 | Public link on a phone using mobile data | T1 completes |

## 10. Assumptions and open points

- The event account can use `gemini-4-hydrogen` and Cloud Run. **Test this first.**
- The deadline, submission items and judging criteria are **not confirmed**.
- Progress is kept only for the current session and may be lost if the app restarts.
- AI-generated graphs and lessons may contain mistakes.

## 11. Approval

- [ ] Scope approved
- [ ] Demo topics approved: Dynamic Programming and DBMS Normalization
- [ ] Ready to implement
