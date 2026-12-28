# The Madras Mate

A chess course in newspaper form: short articles and graded puzzles for players rated roughly 1000 to 2000. It is a static site with no server or accounts, and it is built for GitHub Pages.

It contains 63 lessons across ten sections and 2,590 graded puzzles: tactics, strategy, positional play, the Jobava London for White, the French and King's Indian for Black, an opening gallery, endgames, guess-the-move classics, and a bullet section of timed drills.

The openings go deeper than the rest, with puzzles rated 1300 to 2200. Each has one repertoire at two depths. Core lines are the few to know by reflex, and the bullet drill serves only those, with three seconds a move. Deep lines are for longer games. The rapid drill has no clock and brings lines back after 1, 3, 7, 21 and 60 days.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the site locally |
| `npm test` | Unit tests for solving, rating and review |
| `npm run validate` | Checks every lesson, and tests the move claims in diagrams with Stockfish. Set `ONLY=slug,slug` to check some lessons |
| `npm run test:e2e` | Browser tests against a production build served from a sub-path |
| `npm run build` | Builds to `dist/` |
| `npm run puzzles` | Builds puzzles for new lessons from the Lichess database. Set `REBUILD=slug,slug` to replace existing sets |
| `npm run blunders` | Rebuilds the safe-or-blunder positions from the puzzle set, using Stockfish |

The puzzle files in `public/data/` are committed, so a normal build does not need the database. To rebuild them, download [`lichess_db_puzzle.csv.zst`](https://database.lichess.org/#puzzles) to `.cache/`.

## Deploying

Push to `main`, and set the repository's Pages source to **GitHub Actions** under Settings > Pages. `.github/workflows/pages.yml` tests, builds and publishes the site. Paths are relative, so any repository name works.

## Writing lessons

Lessons are Markdown files in `content/<section>/`, listed in `content/course.json`. Fenced blocks add chess content: `board`, `puzzle`, `line`, `game` and `choice`.

````markdown
```board
fen: 6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1
caption: White to move and mate at once.
best: d1d8
arrows: d1d8
```

```puzzle
id: uRxw7
prompt: Look for the open file.
```
````

A `line` is a repertoire line with notes that the reader can step through and be tested on. In a repertoire section each `line` also needs `tier: core` or `tier: deep`, and no two lines may recommend different moves in the same position. A `game` is the same with a `from` move for guess-the-move play. A `choice` offers candidate moves with an `answer`. Every line move and choice is engine-tested, so `npm run validate` rejects unsound recommendations.

In a `board` block, `best` lists moves the engine must agree with, `avoid` lists moves it must find losing, and `mate: yes` asserts checkmate. A `puzzle` id must exist in that lesson's puzzle file. `npm run validate` enforces all of this.

### Timed drills

The Bullet section adds blocks that put a clock on the board. The clock runs only while it is the reader's move, and each drill keeps a personal best under its `id`.

````markdown
```race
id: race-jobava-e6
caption: The Jobava Against ...e6
side: w
clock: 14
moves: 1.d4 d5 2.Nc3 Nf6 3.Bf4 e6 4.Nb5 Na6 5.e3 Be7 6.Nf3 O-O 7.Be2 c6 8.Nc3 Nc7 9.O-O
```

```sprint
id: forks-and-pins
caption: Forks, Pins and Skewers
from: forks pins skewers
bands: warmup club
plies: 4
clock: 60
```

```mate
id: mate-ladder
caption: The Ladder
fen: 8/8/8/4k3/8/8/R7/1R4K1 w - - 0 1
clock: 12
```
````

| Block | What it is | What `npm run validate` checks |
|---|---|---|
| `race` | A line played from memory against the clock. `arrows: yes` shows each move, so only the hand is timed | The line is sound, matches the repertoire lessons, and ends on the reader's move |
| `sprint` | Puzzles dealt from the lessons in `from` (or `all`), limited to `bands` and to lines of `plies` or fewer. Three mistakes end it | The lessons exist and can deal at least twenty puzzles |
| `verdicts` | A move is shown and called safe or a blunder, from `public/data/bullet/blunders.json` | Every move in the file is legal |
| `mate` | Free play against a bare king, which takes loose pieces and runs for the centre | The engine can mate that defender within the clock at a second a move |
| `minute` | One clock across a `line`, `checks` blunder checks, `puzzles` puzzles and a `fen` to mate from | All of the above |
| `premove` | Queue a move or wait. Untimed. `verdict` is `safe` or `trap` | A safe premove holds against every legal reply. A trap loses to the `reply` shown, from a position that was not already lost |

To add art, see `art/PROMPTS.md`.

## Credits

- Puzzles: [Lichess puzzle database](https://database.lichess.org/#puzzles), CC0.
- Chess pieces: Colin M. L. Burnett, CC BY-SA 3.0 and GPLv2+, recoloured. The recoloured set in `public/pieces/` is shared under the same terms.
- Classic games: [PGN Mentor](https://www.pgnmentor.com/files.html) player collections.
- Rules: [chess.js](https://github.com/jhlywa/chess.js), BSD. Stockfish (GPLv3) is a development-only checking tool and is not part of the published site.
