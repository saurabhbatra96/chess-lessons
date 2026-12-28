You are a queen up with eight seconds left. Your opponent has a bare king and will not resign, because your flag falling is worth half a point to them. This is the most common way to throw away a won bullet game, and it is entirely a matter of technique.

The mates below are not the shortest ones. They are the ones that can be played without thinking, which is what counts when there is no time left to think.

## Two Heavy Pieces: The Ladder

With two rooks, or with a queen and a rook, the pieces take turns to give check. Each check takes one more rank, while the other piece holds the rank behind. The king is walked to the edge of the board.

```board
fen: 8/8/6k1/R7/1R6/8/8/2K5 w - - 0 1
caption: The rook on a5 holds the fifth rank. Rb6+ takes the sixth, Ra7+ takes the seventh, and Rb8 is mate.
best: b4b6
arrows: b4b6
```

Two rules keep the ladder safe. Start with the rooks **far from the king**, so that it cannot attack them. And if the king does walk towards a rook, swing that rook to the far side of the board before you go on. Played like this every move is a check, and a check can never be stalemate.

```mate
id: mate-ladder
caption: The Ladder
fen: 8/8/8/4k3/8/8/R7/1R4K1 w - - 0 1
clock: 12
```

```mate
id: mate-queen-rook
caption: Queen and Rook
fen: 8/8/4k3/8/8/8/Q7/1R4K1 w - - 0 1
clock: 8
```

## The Queen Alone: A Knight's Move Away

A lone queen cannot give mate without her king, but she can do most of the work first. Put the queen **a knight's move from the enemy king**. Each time the king steps, the queen steps the same way and keeps the same distance. The king is driven to the edge without a single calculation.

Then **stop**. Once the king is on the edge, leave the queen one rank or file away to hold it there, and walk your own king up. Following the king into the corner with one more knight's move is the classic stalemate.

```board
fen: 7k/4Q3/8/5K2/8/8/8/8 w - - 0 1
caption: The king is in the corner, so the queen stays where it is. Kg6 comes first, and mate follows. Qf7, a knight's move away once more, is stalemate.
best: f5g6
avoid: e7f7
arrows: f5g6
```

```mate
id: mate-queen
caption: The Queen Alone
fen: 8/8/8/4k3/8/8/8/1Q2K3 w - - 0 1
clock: 15
```

## The Rook Alone

King and rook against king is a win, but it can take sixteen accurate moves, and no trick makes it automatic. With under ten seconds left it is often out of reach. The practical lesson belongs to the move before: **when you choose what to keep, keep the queen, or keep two pieces**. If a pawn can still be promoted, promote it before you start the hunt.

```mate
id: mate-rook
caption: The Rook Alone
fen: 8/8/8/4k3/8/8/8/R3K3 w - - 0 1
clock: 30
```

## Too Much Material

The second queen is the piece that stalemates people. With two queens against a bare king, nearly every move wins and a handful draw, and with no time you will find the handful. So: **when in doubt, give check**. A check cannot be stalemate, and with that much material the checks only run out at mate.

```mate
id: mate-two-queens
caption: Two Queens, Five Seconds
fen: 7k/8/8/2Q5/8/1Q6/8/6K1 w - - 0 1
clock: 5
```

Run these until each can be done with time to spare. Then they will hold when your hand is shaking, which is when you will need them.
