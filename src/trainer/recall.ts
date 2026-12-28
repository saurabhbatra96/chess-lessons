import { Chess } from 'chess.js';
import { Board } from '../board/board';
import type { RepertoireLine } from './repertoire';

export type Pace = 'rapid' | 'bullet';

export interface DrillResult {
  /** Moves the reader had to find. */
  asked: number;
  /** Moves found at the first attempt and, in bullet, inside the time limit. */
  found: number;
  /** Mean seconds per move found. */
  seconds: number;
}

export interface DrillOptions {
  onLine: (line: RepertoireLine, clean: boolean) => void;
  onDone: (result: DrillResult) => void;
}

export const BULLET_SECONDS = 3;
const REPLY_DELAY = { rapid: 350, bullet: 60 };
const REVEAL_DELAY = { rapid: 1400, bullet: 900 };
const RAPID_TRIES = 2;

const labelOf = (ply: number) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '...' : '.'}`;

/** Plays the reader through repertoire lines: untimed with notes, or against a clock for each move. */
export function mountRecall(host: HTMLElement, queue: RepertoireLine[], pace: Pace, options: DrillOptions): void {
  const root = document.createElement('div');
  root.className = 'recall puzzle';
  const board = new Board();
  const clock = document.createElement('div');
  clock.className = 'recall__clock';
  clock.hidden = pace === 'rapid';
  const status = document.createElement('p');
  status.className = 'puzzle__status';
  status.setAttribute('role', 'status');
  const note = document.createElement('p');
  note.className = 'walker__note';
  const actions = document.createElement('div');
  actions.className = 'puzzle__actions';
  const next = document.createElement('button');
  next.type = 'button';
  next.hidden = true;
  actions.append(next);
  root.append(board.el, clock, status, note, actions);
  host.replaceChildren(root);

  let index = 0;
  let asked = 0;
  let found = 0;
  let spent = 0;

  const say = (text: string, tone = '') => {
    status.textContent = text;
    status.dataset.tone = tone;
  };
  const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

  /** Resolves with the move played, or null once the time limit has passed. */
  const readMove = (fen: string, limit: number) =>
    new Promise<string | null>((resolve) => {
      let timer = 0;
      const finish = (uci: string | null) => {
        window.clearTimeout(timer);
        board.onMove = null;
        board.setInteractive(null);
        resolve(uci);
      };
      board.onMove = finish;
      board.setInteractive(new Chess(fen));
      if (limit > 0) timer = window.setTimeout(() => finish(null), limit);
    });

  const startClock = () => {
    const bar = document.createElement('span');
    bar.style.animationDuration = `${BULLET_SECONDS}s`;
    clock.replaceChildren(bar);
  };

  /** Asks for one move and reports whether it was found cleanly. */
  const ask = async (fen: string, uci: string, san: string, ply: number): Promise<boolean> => {
    asked++;
    const started = performance.now();
    const tries = pace === 'rapid' ? RAPID_TRIES : 1;
    for (let attempt = 0; attempt < tries; attempt++) {
      if (pace === 'bullet') startClock();
      const played = await readMove(fen, pace === 'bullet' ? BULLET_SECONDS * 1000 : 0);
      clock.replaceChildren();
      if (played === uci) {
        if (attempt > 0) return false;
        found++;
        spent += (performance.now() - started) / 1000;
        return true;
      }
      if (attempt + 1 < tries) say('Not the repertoire move. Look again.', 'wrong');
      else say(`${played ? 'The move is' : 'Too slow:'} ${labelOf(ply)}${san}.`, 'wrong');
    }
    await wait(REVEAL_DELAY[pace]);
    return false;
  };

  const playLine = async (line: RepertoireLine) => {
    const game = new Chess();
    let clean = true;
    root.dataset.side = line.side;
    root.dataset.lineId = line.id;
    next.hidden = true;
    board.setOrientation(line.side);
    board.setPosition(game.fen());
    note.textContent = '';
    const turnText = `Line ${index + 1} of ${queue.length}. ${line.side === 'w' ? 'White' : 'Black'} to move.`;

    for (const [ply, san] of line.moves.entries()) {
      const before = game.fen();
      const isReader = game.turn() === line.side;
      const move = game.move(san);
      if (isReader) {
        say(turnText);
        const right = await ask(before, move.lan, move.san, ply);
        if (!host.isConnected || !root.isConnected) return;
        clean &&= right;
      } else {
        await wait(REPLY_DELAY[pace]);
      }
      if (!root.isConnected) return;
      if (pace === 'bullet') board.setPosition(game.fen(), move.lan);
      else await board.animate(move.lan, game.fen());
      if (pace === 'rapid') note.textContent = line.notes.get(ply) ?? note.textContent;
    }

    options.onLine(line, clean);
    index++;
    delete root.dataset.side;
    if (pace === 'bullet') {
      await wait(REVEAL_DELAY.bullet / 2);
      if (root.isConnected) advance();
      return;
    }
    say(clean ? `Clean: ${line.caption}.` : `To repeat tomorrow: ${line.caption}.`, clean ? 'right' : '');
    next.textContent = index < queue.length ? 'Next line' : 'See the result';
    next.hidden = false;
  };

  const advance = () => {
    const line = queue[index];
    if (line) void playLine(line);
    else options.onDone({ asked, found, seconds: found ? spent / found : 0 });
  };

  next.addEventListener('click', advance);
  advance();
}
