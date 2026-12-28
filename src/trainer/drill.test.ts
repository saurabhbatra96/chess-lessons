import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { Clock, clockFace } from './clock';
import { defend } from './defender';
import { ownMoves } from './drill';

describe('Clock', () => {
  const at = { now: 0 };
  const clock = () => new Clock(10_000, () => at.now);

  it('runs only between start and stop', () => {
    at.now = 0;
    const c = clock();
    at.now = 5_000;
    expect(c.remaining).toBe(10_000);
    c.start();
    at.now = 7_000;
    c.stop();
    at.now = 20_000;
    expect(c.remaining).toBe(8_000);
    expect(c.used).toBe(2_000);
  });

  it('drops the flag once, when the time is gone', () => {
    at.now = 0;
    const c = clock();
    let flags = 0;
    c.onFlag = () => flags++;
    c.start();
    at.now = 9_999;
    c.poll();
    expect(flags).toBe(0);
    at.now = 12_000;
    c.poll();
    c.poll();
    expect(flags).toBe(1);
    expect(c.flagged).toBe(true);
    expect(c.remaining).toBe(0);
    c.start();
    expect(c.remaining).toBe(0);
  });

  it('takes a penalty off, and can flag on it', () => {
    at.now = 0;
    const c = clock();
    let flags = 0;
    c.onFlag = () => flags++;
    c.penalise(4_000);
    expect(c.remaining).toBe(6_000);
    c.penalise(7_000);
    expect(flags).toBe(1);
  });

  it('resets to a full clock', () => {
    at.now = 0;
    const c = clock();
    c.penalise(20_000);
    c.reset();
    expect(c.flagged).toBe(false);
    expect(c.remaining).toBe(10_000);
  });

  it('shows tenths, rounding up so the face reads zero only when the flag falls', () => {
    expect(clockFace(60_000)).toBe('1:00.0');
    expect(clockFace(14_250)).toBe('0:14.3');
    expect(clockFace(1)).toBe('0:00.1');
    expect(clockFace(0)).toBe('0:00.0');
  });
});

describe('defend', () => {
  it('takes a piece left unguarded next to the king', () => {
    expect(defend('8/8/8/8/8/2k5/2Q5/6K1 b - - 0 1')?.san).toBe('Kxc2');
  });

  it('does not take a guarded piece, because it cannot', () => {
    expect(defend('8/8/8/8/8/2k5/2Q5/2R3K1 b - - 0 1')?.captured).toBeUndefined();
  });

  it('heads for the middle of the board when nothing is loose', () => {
    expect(defend('7k/8/8/8/8/8/8/R3K3 b - - 0 1')?.san).toBe('Kg7');
  });

  it('steps next to a loose rook to win a move', () => {
    expect(defend('8/8/8/3k4/8/1R6/8/6K1 b - - 0 1')?.san).toBe('Kc4');
  });

  it('has no move when mated or stalemated', () => {
    expect(defend('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toBeNull();
  });

  it('always returns a legal move', () => {
    const game = new Chess('8/8/8/4k3/8/8/R7/1R4K1 b - - 0 1');
    const move = defend(game.fen());
    expect(() => game.move(move!.san)).not.toThrow();
  });
});

describe('ownMoves', () => {
  it('counts only the moves of the side being drilled', () => {
    expect(ownMoves({ side: 'w', moves: ['e4', 'e5', 'Nc3'] })).toBe(2);
    expect(ownMoves({ side: 'b', moves: ['e4', 'e5', 'Nc3'] })).toBe(1);
    expect(ownMoves({ side: 'b', moves: ['Kd7', 'Ra7+'], start: '8/8/1R2k3/R7/8/8/8/6K1 b - - 0 1' })).toBe(1);
  });
});
