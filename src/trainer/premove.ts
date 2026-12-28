import { Chess, type Color } from 'chess.js';
import { Board } from '../board/board';

export interface PremoveSpec {
  /** The position, with the opponent to move. */
  fen: string;
  /** The move the reader is thinking of queueing. */
  premove: string;
  /** The move the opponent then plays. */
  reply: string;
  /** Whether the premove holds up against everything. */
  safe: boolean;
  question: string;
  text: string;
}

const STEP = 650;
const colorName = (c: Color) => (c === 'w' ? 'White' : 'Black');
const toMove = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

/** A premove decision: queue the move now, or wait and look. Either answer plays the position out. */
export function mountPremove(host: HTMLElement, spec: PremoveSpec): void {
  const them = spec.fen.split(' ')[1] as Color;
  const you: Color = them === 'w' ? 'b' : 'w';
  const arrow = { from: spec.premove.slice(0, 2), to: spec.premove.slice(2, 4) };

  const root = document.createElement('div');
  root.className = 'premove choice puzzle';
  const board = new Board();
  board.setOrientation(you);
  const status = document.createElement('p');
  status.className = 'puzzle__status';
  status.setAttribute('role', 'status');
  const prompt = document.createElement('p');
  prompt.className = 'puzzle__hint';
  prompt.textContent = spec.question;
  const list = document.createElement('div');
  list.className = 'choice__options';
  const feedback = document.createElement('p');
  feedback.className = 'choice__feedback';
  root.append(board.el, status, prompt, list, feedback);
  host.replaceChildren(root);

  // Bumped on every answer, so an earlier play-through stops.
  let run = 0;
  const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

  const reset = () => {
    root.dataset.side = them;
    board.setPosition(spec.fen, null, [arrow]);
    status.textContent = `${colorName(them)} to move. You are ${colorName(you)}.`;
    delete status.dataset.tone;
  };

  const answer = async (queued: boolean, button: HTMLButtonElement) => {
    const token = ++run;
    const right = queued === spec.safe;
    for (const b of list.querySelectorAll('button')) {
      b.classList.remove('choice__option--picked');
      delete b.dataset.result;
    }
    button.classList.add('choice__option--picked');
    button.dataset.result = right ? 'right' : 'wrong';
    feedback.textContent = '';
    reset();

    // Play it out as it would go with the premove queued, whichever answer was given.
    const game = new Chess(spec.fen);
    await wait(STEP);
    if (token !== run || !host.isConnected) return;
    const reply = game.move(toMove(spec.reply));
    await board.animate(spec.reply, game.fen());
    if (token !== run || !host.isConnected) return;
    root.dataset.side = you;
    let played = `${reply.san}.`;
    try {
      const move = game.move(toMove(spec.premove));
      await board.animate(spec.premove, game.fen());
      played = `${reply.san}, and ${move.san} plays itself.`;
    } catch {
      played = `${reply.san}, and the premove is cancelled.`;
    }
    if (token !== run || !host.isConnected) return;
    delete root.dataset.side;
    status.textContent = `${right ? 'Right.' : 'No.'} ${played}`;
    status.dataset.tone = right ? 'right' : 'wrong';
    feedback.textContent = spec.text;
  };

  for (const [label, queued] of [['Premove it', true], ['Wait and look', false]] as const) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => void answer(queued, button));
    list.append(button);
  }
  reset();
}
