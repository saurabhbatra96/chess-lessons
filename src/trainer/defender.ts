import { Chess, type Move, type Square } from 'chess.js';

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const FILES = 'abcdefgh';

/** How far a square is from the middle of the board: 1 in the centre, 7 on the rim. */
const rim = (square: string): number => {
  const f = Math.abs(2 * FILES.indexOf(square[0]) - 7);
  const r = Math.abs(2 * (+square[1] - 1) - 7);
  return Math.max(f, r) * 10 + f + r;
};

const neighbours = (square: string): Square[] => {
  const out: Square[] = [];
  const f = FILES.indexOf(square[0]);
  const r = +square[1];
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      const nf = f + df;
      const nr = r + dr;
      if ((df || dr) && nf >= 0 && nf < 8 && nr >= 1 && nr <= 8) out.push(`${FILES[nf]}${nr}` as Square);
    }
  }
  return out;
};

/**
 * Chooses a move for a king being hunted down. It takes anything left unguarded, steps next to
 * a loose piece when it can, and otherwise stays as near the middle as the attackers allow.
 * It is no tablebase, but it punishes the mistakes that matter with no time left: a piece
 * left in reach, and a king given no move.
 */
export function defend(fen: string): Move | null {
  const game = new Chess(fen);
  const moves = game.moves({ verbose: true });
  if (!moves.length) return null;
  const them = game.turn() === 'w' ? 'b' : 'w';

  const score = (move: Move): number => {
    if (move.captured) return -1000 - VALUE[move.captured];
    const harasses = neighbours(move.to).some((square) => {
      const piece = game.get(square);
      return piece && piece.color === them && piece.type !== 'k' && !game.isAttacked(square, them);
    });
    return rim(move.to) - (harasses ? 25 : 0);
  };

  return moves
    .map((move) => ({ move, value: score(move) }))
    .sort((a, b) => a.value - b.value || (a.move.lan < b.move.lan ? -1 : 1))[0].move;
}
