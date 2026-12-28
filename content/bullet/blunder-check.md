Watch a few bullet games between club players and count how they end. Very few are won by a combination. Most are handed over: a knight left where a pawn can take it, a queen that stays on a square a bishop has just attacked, a king that walks into mate in one. Speed without a blunder check is only a faster way of losing pieces.

The slow version of the check is in the first tactics lesson: checks, captures and threats, for both sides. There is no time for that here. In bullet the check shrinks to two questions, each asked at its own moment.

## When They Move: What Did That Do?

Every move changes two things. The piece that moved **attacks something new**, and it **stops guarding something old**. Look at both before you look at anything of your own: one glance at where the piece has landed, and one along the lines it has opened behind it.

```board
fen: r4rk1/ppb2ppp/2pq1n2/8/3P4/2N5/PPP2PPP/R1BQ1RK1 w - - 0 1
caption: White to move. Black's queen has just come to d6. Developing the bishop to g5 looks natural, and it allows mate on h2.
avoid: c1g5
best: g2g3
arrows: d6h2
```

White was about to develop a piece. But the queen's move lined it up with the bishop on c7, and both now look at h2. A pawn to g3 shuts the diagonal. The player who asks what the last move did sees this in a second. The player who goes on with a plan made a move ago is mated.

## Before You Let Go: Is It Safe, and What Was It Guarding?

The second question is about your own move. Is the square you are going to attacked? And what did the piece protect where it stood?

```board
fen: 3r2k1/ppp2ppp/5b2/8/8/2N4P/PPP2PP1/3R2K1 w - - 0 1
caption: White to move. The knight would like to go to b5 or to e4, but it is the only guard of the rook on d1.
avoid: c3b5 c3e4
best: d1d8
```

Either knight move loses a rook to ...Rxd1+. There is nothing wrong with b5 or e4. The mistake lies in the square the knight leaves behind.

## Keep Them Protected

There is a way to make both questions cheaper: **keep your pieces defended**. A loose piece has to be remembered on every move, and in bullet you will forget it. A protected piece buys you one careless move. When there is nothing better to do, a move that connects your pieces is never wasted.

## Two Drills

The first drill is the attacking half. Each position is won by a single move, usually a mate in one or a piece that can simply be taken. The whole skill lies in seeing it.

```sprint
id: one-move
caption: One Move
from: all
bands: warmup club
plies: 2
clock: 60
```

The second is the defending half, and it is the one that saves the most games. You are shown a move that is about to be played. Call it **safe** or a **blunder**. Every blunder in the set was played in a real game and lost on the spot, and every safe move is sound. Three mistakes end the run, so guessing does not pay. On a keyboard, press S or B.

```verdicts
id: safe-or-blunder
caption: Safe or Blunder?
clock: 60
```

If your score in this drill is held down by the clock and not by the strikes, you have the right problem.
