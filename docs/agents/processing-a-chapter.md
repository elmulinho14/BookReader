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
- `{[%pts 2]}` marks where the author awards points. It must sit on a move that gets played while solving.
- `{[%partial 1]}` marks a weaker solver move the author still gives points for: the number is the most the rest of the exercise can then be worth. For an equally good alternative, use the full remaining points.
- An alternative for the **opponent** is a sideline the reader must solve, if it contains a reply. An alternative for the **solver** is a refuted try, shown only when played and in the review.
- A comment on an opponent's move is visible before the reader answers it: keep spoilers out.
- Lines given only in words stay comments.
- When the lesson gives moves before a diagram, add an entry from the starting position whose `id` starts with a letter (see chapter 2), then the diagram itself.
