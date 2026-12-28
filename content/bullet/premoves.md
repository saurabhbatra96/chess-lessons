A premove is a move entered while your opponent is still thinking. The moment their move arrives, yours is played, and your clock hardly moves. In a time scramble it is the only way to move for nothing, and a player who does not premove is giving time odds to one who does.

It is also the only move in chess that you play without seeing the position. That is the whole danger, and it gives the rule.

## The Rule

**Premove only what you would play against any reply.** In practice that means one of four cases.

- **They have one legal move.** A check with a single answer, or a recapture that is forced. You already know the position you will be moving in.
- **A recapture on a square where your own piece stands.** If they do not capture, the premove is illegal, and it is simply cancelled. Check only that you are happy to take back whichever piece makes the capture.
- **A set-up move that nothing can touch.** The first moves of an opening, or a king walking towards a distant pawn.
- **A mating pattern with the king far away.** The ladder with two rooks is the usual case.

Each position below asks one question: queue the move, or wait? Either answer plays the position out.

```premove
fen: rnbqkb1r/pppppppp/5n2/8/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 1 2
premove: g7g6
reply: c2c4
verdict: safe
question: You are Black, and you play the King's Indian. The game has begun 1.d4 Nf6. Premove 2...g6?
text: Safe. No second move by White can punish it, and the bishop wants to go to g7 whatever happens. Your first move is different: 1...Nf6 is right against 1.d4 but not against 1.e4, so look before you play that one.
```

```premove
fen: r3R1k1/5ppp/8/8/8/8/5PPP/4R1K1 b - - 0 1
premove: e1e8
reply: a8e8
verdict: safe
question: You are White, and have just given check on e8. Premove the second rook to e8?
text: Safe. Black has one legal move, ...Rxe8, so you already know the position your move will be played in. It is mate.
```

## The Two Ways It Goes Wrong

The first is **contact**. If an enemy piece can attack something of yours in one move, a quiet premove will take no notice of it.

```premove
fen: r1bq1rk1/ppp2pp1/2np1n1p/2b1p3/2B1P3/2NPBN1P/PPP1QPP1/R4RK1 b - - 0 1
premove: a1d1
reply: c6d4
verdict: trap
question: You are White in a quiet middlegame, and want to bring the last rook into play. Premove Rad1?
text: Wait. The knight on c6 can jump to d4 and attack your queen. A premoved rook move takes no notice, and the queen is lost. When their pieces can touch yours, look first.
```

The second is **stalemate**, which catches players who are winning easily. Near a cornered king, a move that is mate against one reply can leave no legal move at all after another.

```premove
fen: 6k1/3Q4/6K1/8/8/8/8/8 b - - 0 1
premove: d7f7
reply: g8h8
verdict: trap
question: You are White. If the king goes to f8, Qf7 is mate. Premove Qf7?
text: Wait. Against ...Kf8 it is mate, but against ...Kh8 it is stalemate: the king is not in check, and it has no square. A premove has to be right against every reply, not only the one you expect.
```

The cure is not to stop premoving. It is to find the move that works against everything.

```premove
fen: 6k1/3Q4/6K1/8/8/8/8/8 b - - 0 1
premove: d7d8
reply: g8h8
verdict: safe
question: The same position. This time the move in your hand is Qd8. Premove it?
text: Safe. Qd8 is mate whether the king goes to f8 or to h8. Near a cornered king, look for the move that gives check against everything.
```

```premove
fen: 8/8/1R2k3/R7/8/8/8/6K1 b - - 0 1
premove: a5a7
reply: e6e7
verdict: safe
question: You are White, climbing the ladder with two rooks. The king must step back to the seventh rank. Premove Ra7+?
text: Safe. Wherever the king goes, it is too far from a7 to attack the rook. With the king this far away, each step of the ladder can be premoved.
```

## Playing Against Premoves

Your opponent premoves too, and you can tell when: the reply comes back at once. A premoved recapture is aimed at a single square. So before you make the capture that everyone expects, look for an in-between move, a check or a different capture played first. Their queued move is then either cancelled, which costs them the time they meant to save, or it is played into a position it was never meant for.

For the same reason, do not queue a quiet move of your own when your opponent has a check to give or a second way to capture.
