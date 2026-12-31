# BookReader

A personal chess study tool: chapters of chess books become lessons to read and exercises to solve on a board, in Serbian.

## Language

### Book material

**Chapter**:
A unit of a book that is processed in one go and yields lessons and exercises.

**Lesson** (lekcija):
A position with its variations and the author's full text translated to Serbian, which the reader steps through without being tested.
_Avoid_: Theory, article

**Exercise** (vežba):
A position in which the reader must find the solver's moves in every variation of the solution.
_Avoid_: Puzzle, task, quiz

### Moves

**Variation** (varijanta):
A sequence of moves from a position, either the mainline or a sideline.
_Avoid_: Line, branch

**Mainline** (glavna varijanta):
The variation the author treats as principal at a given branching point.

**Sideline** (sporedna varijanta):
Any variation at a branching point other than the mainline.
_Avoid_: Subvariation

### Solving

**Solver** (rešavač):
The side whose moves the reader must find in an exercise.
_Avoid_: Player, user

**Opponent** (protivnik):
The other side in an exercise, whose replies are played for the reader.

**Points-first order**:
The order of solving in which, at every opponent branching point, replies whose lines carry an award come first, then the mainline, then the remaining sidelines. Each line is completed before the next one starts.

**Try** (probni potez):
A solver's move the author mentions but does not accept as the solution.

### Scoring

**Award** (poeni):
Points the author attaches to a move in the solution, earned when every solver's move leading to it, since the previous award on the same line, was found without a mistake or help. Sidelines the author gives no points for cost nothing. The first answer to a move decides, so an equally good move keeps the points even if a mistake follows it.

**First attempt** (prvi pokušaj):
The only attempt at an exercise that counts towards the chapter score. Later attempts are practice.

**Chapter score** (skor poglavlja):
The sum of points from first attempts, graded on the author's own scale once every exercise is finished.

### Visualization

**Visualization exercise** (vežba vizuelizacije):
A position and a given sequence of moves which the reader plays through in the head, then answers questions about the resulting position. The moves are given, not searched for.
_Avoid_: Exercise (that is a position whose moves must be found)

**Final position** (završna pozicija):
The position after the last given move of a visualization exercise, which the reader never sees before answering.

**Ply** (polupotez):
One move by one side. The length of a visualization exercise is counted in plies.
_Avoid_: Half-move

**Visibility level** (stepen):
How much of the board the reader sees while following the moves: the starting position, an empty board, or nothing.

**Clarity** (jasnoća):
The reader's own rating, 1 to 3, of how clearly the final position was seen, given before the answer is checked.

**Depth barrier** (granica):
The greatest number of plies at which the reader still answers at least 80% of visualization exercises correctly, tracked separately for each visibility level.

**Warm-up** (zagrevanje):
A few pieces shown briefly, then hidden, which the reader puts back from memory.
