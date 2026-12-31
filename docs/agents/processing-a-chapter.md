# Processing a chapter

When the user says "obradi poglavlje N", turn that chapter into `content/<book>/chapter-NN.yaml`. The app picks the file up by itself. `content/` and `books/` are gitignored because they hold copyrighted text: never commit or publish them.

1. **Read the pages as images** (render with pymupdf at ~170 dpi). The PDF text layer garbles moves and symbols, so use it only for prose.
2. **Write the YAML**, following `content/yusupov-1/chapter-01.yaml`:
   - `lesson`: one entry per diagram, in book order, with the author's full text in Serbian (latin).
   - `exercises`: one entry per exercise, with its solution, `stars` and `theme`.
   - `scoring`: the chapter's own maximum and grades.
3. **Check it**: `npm run check -- --engine`, then `scripts/check-diagrams.py` (usage in its header). Both must be clean.
4. **Report** anything uncertain. Never correct the book silently: set `check: <reason>` on the entry, and `image: diagrams/<file>` with a crop of the original diagram.

The user solves the exercises: do not reveal solutions in chat.

## Movetext

PGN with nested variations. Write `+` and `#` where the book has them; the parser rejects wrong ones. Evaluations (`+-`, `=`) are separate tokens.

- `{comment}` after a move belongs to that move. Straight after `(`, it introduces the variation.
- `{[%pts 2]}` marks where the author awards points. It must sit on a move that gets played while solving. The points stand for the moves leading to it, so place it exactly where the book prints it; sidelines without points of their own never cost any.
- `{[%partial 1]}` marks a weaker solver move the author still gives points for: the number is the most the rest of the exercise can then be worth. For an equally good alternative, use the full remaining points.
- `{[%good]}` marks a solver alternative the author also calls good where no points hang on it. The reader is told so and asked for the main move; without it the alternative counts as a mistake.
- An alternative for the **opponent** is a sideline the reader must solve, if it contains a reply. An alternative for the **solver** is a refuted try, shown only when played and in the review.
- A comment on an opponent's move is visible before the reader answers it: keep spoilers out.
- Lines given only in words stay comments.
- The game moves leading to an exercise go in a comment before the first move, which shows only in the review. A lesson diagram without moves needs `text`. The author's closing words go in `outro`.
- When the lesson gives moves before a diagram, add an entry from the starting position whose `id` starts with a letter (see chapter 2), then the diagram itself.

## Delivering the chapter

`content/` is its own git repository, pushed to the **private** repo `BookReader-data`; the app on the reader's devices reads chapters from its `main` branch. When a chapter passes the checks, commit it inside `content/` and push `main`. Never push `content/` anywhere public. The `progress` branch belongs to the app: leave it alone.

Exercise ids are the key under which scores are saved, so do not rename the ids of a chapter that has been delivered.

## Visualization exercises

These live in one file, `content/anderson-1/visualization.yaml`: `title, author, intro, chapters: [ {number, title, intro, exercises: [ {id, players, event, fen, moves, before, after, ask?} ]} ]`. `before` is shown with the moves, `after` only once the answers are in. The app makes up the questions itself, so only `ask` is needed for an extra one from the author.

`scripts/extract-visualization.py` reads positions, moves and English text from the PDF. Use an exercise as it is only when it is `verified`; look at the page for the rest. From chapter 7 on some exercises end with "How does White win?", which the app cannot ask yet. Where the author's verdict and the answer diagram disagree, keep the verdict and add a note.
