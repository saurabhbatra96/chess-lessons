With ten seconds left on both clocks, a bullet game stops being about the position. The side that can keep making legal, safe moves will win, and the evaluation hardly matters. This is a skill of its own, and its rules would be bad advice in any other kind of chess.

## If You Are Ahead on the Clock

Your opponent has to move at once. Your job is to make that hard.

- **Keep the pieces on.** Every exchange makes their moves easier to find.
- **Make moves that need an answer.** A check, an attack on a loose piece, a pawn one step from promotion. Each one costs them a look, and a look is a second.
- **Stay safe yourself.** You do not need to win the position. You need to not lose it for a few more seconds.
- **Do not resign.** A lost position with fifteen seconds against five is not lost.

## If You Are Ahead on the Board

Now the danger is that you win the argument and lose the game.

- **Trade.** Queens first. Fewer pieces mean fewer surprises, and more moves that can be made by hand.
- **Give material back for simplicity.** An extra piece in a tangle is worth less than a smaller advantage in a position you can play without looking.
- **Choose the mate you know.** The ladder in five seconds beats a prettier mate in eight.
- **Keep your king away from checks.** A king that cannot be checked lets you premove.

## Safe Moves in a Stream

When there is no time to look, move pieces that are protected, to squares that are protected, far from the enemy pieces. A rook going back and forth between two guarded squares is a perfectly good plan for the last three seconds of a level position. Scrambles are not lost for want of a plan. They are lost by a piece put down next to a king or a knight, with no time to notice.

## What Happens When a Flag Falls

Running out of time loses the game only if your opponent could still give mate. **Against a bare king, a fallen flag is a draw**, on Lichess and on Chess.com alike. Chess.com also calls it a draw against a king with a single bishop or knight. Lichess is stricter there, and awards the win if any mate at all could still be built.

So when your flag cannot be saved, **take their last pawn**, even at the cost of a piece.

```board
fen: 8/6k1/8/4b3/8/8/1p4K1/1R6 w - - 0 1
caption: White has two seconds and cannot make them last. Rxb2 gives up the rook for the last pawn. King and bishop cannot mate, and the game is drawn on the spot.
best: b1b2
arrows: b1b2
```

Read the same rule from the other side. When you are the one with the time, **keep a pawn**. It is the difference between winning on time and drawing on time.

## With an Increment

In games such as 2+1, every move adds a second to your clock, so a move played at once gains time. With three seconds left and a safe position, make a few quick and harmless moves, a king step or a rook along its rank, and let the clock climb back before you try anything that needs thought.

## The Minute

The last drill is a whole bullet game on one clock: an opening from your repertoire, three blunder checks, three tactics, and a mate to finish. You have sixty seconds, and they run only on your move. A mistake costs five seconds, because a mistake in a game costs more than the time it took.

```minute
id: the-minute
caption: The Minute
clock: 60
penalty: 5
line: w | 1.d4 d5 2.Nc3 Nf6 3.Bf4 e6 4.Nb5 Na6 5.e3 Be7 6.Nf3 O-O 7.Be2 c6 8.Nc3 Nc7 9.O-O
line: w | 1.d4 d5 2.Nc3 Nf6 3.Bf4 c5 4.e3 cxd4 5.exd4 a6 6.Nf3 Nc6 7.Ne5 e6 8.Be2 Bd6 9.O-O
line: b | 1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.Be2 cxd4 7.cxd4 Nh6 8.Nc3 Nf5
line: b | 1.d4 Nf6 2.Bf4 g6 3.e3 Bg7 4.Nf3 d6 5.Be2 O-O 6.O-O Nbd7 7.h3 Qe8 8.c3 e5 9.Bh2 Qe7
checks: 3
puzzles: 3
from: forks pins discovered back-rank mating-patterns how-to-solve
bands: warmup
plies: 4
fen: 8/8/8/4k3/8/8/R7/1R4K1 w - - 0 1
fen: 8/8/4k3/8/8/8/Q7/1R4K1 w - - 0 1
```

## A Ten-Minute Session

Speed fades without use, and comes back quickly with it. Before you play, run through this.

1. The Floor, twice.
2. Two opening races, one with each colour.
3. One Move, and then Safe or Blunder?
4. A sprint from Tactics at a Glance.
5. One mating drill.
6. The Minute.

All of them are listed, with your best results, on the [Bullet page](#/section/bullet). Then play a few games, and afterwards look at one thing only: where the time went.
