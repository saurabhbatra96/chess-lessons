import { Chess, type Color } from 'chess.js';
import { Board } from '../board/board';
import type { Puzzle } from '../types';
import { Clock, clockFace, seconds } from './clock';
import { defend } from './defender';
import { PuzzleSession } from './session';

export type DrillKind = 'race' | 'sprint' | 'verdicts' | 'mate' | 'minute';

/** A candidate move to be called safe or a blunder. */
export interface Verdict {
  id: string;
  fen: string;
  move: string;
  blunder: boolean;
  /** The punishment, when the move is a blunder. */
  reply?: string;
  replySan?: string;
}

export interface SprintPuzzle {
  puzzle: Puzzle;
  slug: string;
}

export interface LineSpec {
  side: Color;
  moves: string[];
  start?: string;
}

export interface DrillSpec {
  id: string;
  kind: DrillKind;
  caption: string;
  /** Seconds on the clock. */
  clock: number;
  /** Mistakes allowed before a sprint ends. */
  strikes: number;
  /** Seconds a mistake costs, where mistakes do not end the drill. */
  penalty: number;
  /** race: the line to play. minute: the openings, one of which is dealt. */
  lines: LineSpec[];
  /** race: show each move as an arrow, so that only the hand is timed. */
  arrows: boolean;
  /** sprint and minute: lessons whose puzzles are dealt, their bands, and the longest line in plies. */
  from: string[];
  bands: string[];
  plies: number;
  /** mate: the position. minute: the endings, one of which is dealt. */
  fens: string[];
  /** minute: how many blunder checks and puzzles are dealt. */
  checks: number;
  puzzles: number;
}

export interface DrillDeps {
  loadPuzzles(spec: DrillSpec): Promise<SprintPuzzle[]>;
  loadVerdicts(): Promise<Verdict[]>;
  best(id: string): number | undefined;
  /** Keeps a result if it beats the best so far, and says whether it did. */
  record(id: string, value: number): boolean;
  onMiss(item: SprintPuzzle): void;
}

const SETUP_MS = 220;
const BEAT_MS = 110;
const MISS_MS = 1300;
const colorName = (c: Color) => (c === 'w' ? 'White' : 'Black');
const toMove = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
const arrowOf = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4) });

const shuffled = <T,>(items: T[]): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
const pick = <T,>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

/** The number of moves the player makes in a line. */
export const ownMoves = (line: LineSpec): number => {
  const first = (line.start?.split(' ')[1] ?? 'w') as Color;
  return line.moves.filter((_, i) => (i % 2 === 0) === (first === line.side)).length;
};

interface Choice {
  label: string;
  key: string;
  pick: () => void;
}

/** What a stage may do with the drill it is part of. */
interface Ctx {
  board: Board;
  clock: Clock;
  say(text: string, tone?: string): void;
  side(side: Color): void;
  /** Tags the drill with what is on the board, for the browser tests. */
  tag(key: string, value: string): void;
  /** False once the run this stage belongs to has ended. */
  alive(): boolean;
  after(ms: number, fn: () => void): void;
  /** Shows answer buttons, or clears them. */
  choices(options: Choice[] | null): void;
  hit(): void;
  /** A wrong move that only costs the time it took. */
  slip(): void;
  /** Records a mistake. Returns false if it ended the run. */
  miss(text: string): boolean;
  next(): void;
  fail(text: string): void;
}

interface Stage {
  phase: string;
  run(ctx: Ctx): void;
}

function lineStage(line: LineSpec, arrows: boolean, phase: string): Stage {
  return {
    phase,
    run(ctx) {
      const game = new Chess(line.start);
      const fens = [game.fen()];
      const ucis: string[] = [];
      for (const san of line.moves) {
        ucis.push(game.move(san).lan);
        fens.push(game.fen());
      }
      let ply = 0;
      let tries = 0;

      const ask = () => {
        if (arrows || tries >= 2) ctx.board.showArrows([arrowOf(ucis[ply])]);
        ctx.board.setInteractive(new Chess(fens[ply]));
        ctx.clock.start();
      };
      const step = () => {
        if (ply >= ucis.length) return ctx.next();
        if (fens[ply].split(' ')[1] === line.side) {
          tries = 0;
          ask();
          return;
        }
        void ctx.board.animate(ucis[ply], fens[ply + 1]).then(() => {
          if (!ctx.alive()) return;
          ply++;
          step();
        });
      };

      ctx.board.setOrientation(line.side);
      ctx.board.setPosition(fens[0]);
      ctx.side(line.side);
      ctx.tag('line', line.moves.join(' '));
      ctx.say(`${colorName(line.side)} to move.`);
      ctx.board.onMove = (uci) => {
        if (!ctx.alive()) return;
        if (uci !== ucis[ply]) {
          tries++;
          ctx.slip();
          ctx.say(tries >= 2 ? 'Not that move. Follow the arrow.' : 'Not that move.', 'wrong');
          ask();
          return;
        }
        ctx.clock.stop();
        ctx.board.setInteractive(null);
        ctx.board.setPosition(fens[ply + 1], uci);
        ctx.say(`${colorName(line.side)} to move.`);
        ctx.hit();
        ply++;
        step();
      };
      step();
    },
  };
}

function puzzleStage(item: SprintPuzzle, phase: string, onMiss: (item: SprintPuzzle) => void): Stage {
  return {
    phase,
    run(ctx) {
      const session = new PuzzleSession(item.puzzle);
      const open = () => {
        ctx.board.setInteractive(session.game);
        ctx.clock.start();
      };
      ctx.board.setOrientation(session.solver);
      ctx.board.setPosition(item.puzzle.fen);
      ctx.side(session.solver);
      ctx.tag('puzzleId', item.puzzle.id);
      ctx.say(`${colorName(session.solver)} to move.`);
      ctx.after(SETUP_MS, () => {
        void ctx.board.animate(session.setupMove, session.fen).then(() => {
          if (ctx.alive()) open();
        });
      });
      ctx.board.onMove = (uci) => {
        if (!ctx.alive()) return;
        ctx.clock.stop();
        ctx.board.setInteractive(null);
        const expected = session.expected;
        const answer = session.game.moves({ verbose: true }).find((m) => m.lan === expected)?.san ?? expected;
        const result = session.attempt(uci);
        if (result.status === 'wrong') {
          ctx.board.showArrows([arrowOf(expected)]);
          onMiss(item);
          if (ctx.miss(`It was ${answer}.`)) ctx.after(MISS_MS, ctx.next);
          return;
        }
        ctx.board.setPosition(session.fenBeforeReply, uci);
        if (result.status === 'solved') {
          ctx.hit();
          ctx.after(BEAT_MS, ctx.next);
          return;
        }
        void ctx.board.animate(result.reply, session.fen).then(() => {
          if (ctx.alive()) open();
        });
      };
    },
  };
}

function verdictStage(item: Verdict, phase: string): Stage {
  return {
    phase,
    run(ctx) {
      const side = item.fen.split(' ')[1] as Color;
      const after = new Chess(item.fen);
      const { san } = after.move(toMove(item.move));
      let open = true;

      const answer = (saysBlunder: boolean) => {
        if (!open || !ctx.alive()) return;
        open = false;
        ctx.clock.stop();
        ctx.choices(null);
        if (saysBlunder === item.blunder) {
          ctx.hit();
          ctx.after(BEAT_MS, ctx.next);
          return;
        }
        if (item.blunder) ctx.board.setPosition(after.fen(), item.move, item.reply ? [arrowOf(item.reply)] : []);
        const text = item.blunder ? `${san} was a blunder: ${item.replySan ?? 'it loses at once'}.` : `${san} was safe.`;
        if (ctx.miss(text)) ctx.after(MISS_MS, ctx.next);
      };

      ctx.board.setOrientation(side);
      ctx.board.setPosition(item.fen, null, [arrowOf(item.move)]);
      ctx.side(side);
      ctx.tag('verdictId', item.id);
      ctx.say(`${colorName(side)} is about to play ${san}.`);
      ctx.choices([
        { label: 'Safe', key: 's', pick: () => answer(false) },
        { label: 'Blunder', key: 'b', pick: () => answer(true) },
      ]);
      ctx.clock.start();
    },
  };
}

function mateStage(fen: string, phase: string): Stage {
  return {
    phase,
    run(ctx) {
      const game = new Chess(fen);
      const side = game.turn();
      const open = () => {
        ctx.board.setInteractive(game);
        ctx.clock.start();
      };
      ctx.board.setOrientation(side);
      ctx.board.setPosition(fen);
      ctx.side(side);
      ctx.tag('mate', fen);
      ctx.say(`${colorName(side)} to move. Mate before the flag falls.`);
      ctx.board.onMove = (uci) => {
        if (!ctx.alive()) return;
        ctx.clock.stop();
        ctx.board.setInteractive(null);
        game.move(toMove(uci));
        ctx.board.setPosition(game.fen(), uci);
        ctx.hit();
        if (game.isCheckmate()) return ctx.next();
        if (game.isStalemate()) return ctx.fail('Stalemate. The won game is a draw.');
        const reply = defend(game.fen());
        if (!reply || game.isInsufficientMaterial()) return ctx.fail('Nothing left to mate with. Drawn.');
        game.move(reply.san);
        void ctx.board.animate(reply.lan, game.fen()).then(() => {
          if (!ctx.alive()) return;
          if (game.isInsufficientMaterial()) return ctx.fail(`${reply.san}. Nothing left to mate with. Drawn.`);
          open();
        });
      };
      open();
    },
  };
}

/** Deals the stages of one run, in order. Sprints deal until the set runs out. */
async function planFor(spec: DrillSpec, deps: DrillDeps): Promise<Stage[]> {
  const puzzleStages = async (count: number, phase: string) => {
    const pool = shuffled(await deps.loadPuzzles(spec));
    // Easier bands first, so a sprint warms up before it bites.
    pool.sort((a, b) => spec.bands.indexOf(a.puzzle.band) - spec.bands.indexOf(b.puzzle.band));
    return pool.slice(0, count).map((item) => puzzleStage(item, phase, deps.onMiss));
  };
  const verdictStages = async (count: number, phase: string) =>
    shuffled(await deps.loadVerdicts())
      .slice(0, count)
      .map((item) => verdictStage(item, phase));

  switch (spec.kind) {
    case 'race':
      return [lineStage(spec.lines[0], spec.arrows, 'the line')];
    case 'sprint':
      return puzzleStages(Infinity, 'the sprint');
    case 'verdicts':
      return verdictStages(Infinity, 'the sprint');
    case 'mate':
      return [mateStage(spec.fens[0], 'the mate')];
    case 'minute':
      return [
        lineStage(pick(spec.lines), false, 'the opening'),
        ...(await verdictStages(spec.checks, 'the middlegame')),
        ...(await puzzleStages(spec.puzzles, 'the tactics')),
        mateStage(pick(spec.fens), 'the ending'),
      ];
  }
}

type Ending = 'done' | 'flag' | 'strikes' | 'failed';

/** Says how a best result reads for each kind of drill. */
export function bestText(spec: DrillSpec, value: number | undefined): string {
  if (value === undefined) return 'No best yet.';
  switch (spec.kind) {
    case 'race':
      return `Best: ${seconds(spec.clock * 1000 - value)} seconds.`;
    case 'mate':
      return `Best: mate in ${seconds(spec.clock * 1000 - value)} seconds.`;
    case 'minute':
      return `Best: ${seconds(value)} seconds to spare.`;
    default:
      return `Best: ${value}.`;
  }
}

/** Mounts a timed drill in `host`. The clock runs only while it is the player's move. */
export function mountDrill(host: HTMLElement, spec: DrillSpec, deps: DrillDeps): void {
  const board = new Board();
  const clock = new Clock(spec.clock * 1000);
  const root = document.createElement('div');
  root.className = 'drill puzzle';
  root.tabIndex = 0;
  root.dataset.drill = spec.id;
  root.dataset.state = 'ready';

  const head = document.createElement('div');
  head.className = 'drill__head';
  const face = document.createElement('span');
  face.className = 'drill__clock';
  face.setAttribute('role', 'timer');
  const tally = document.createElement('span');
  tally.className = 'drill__tally';
  head.append(face, tally);

  const status = document.createElement('p');
  status.className = 'puzzle__status';
  status.setAttribute('role', 'status');
  const panel = document.createElement('div');
  panel.className = 'choice__options drill__choices';
  panel.hidden = true;
  const actions = document.createElement('div');
  actions.className = 'puzzle__actions';
  const go = document.createElement('button');
  go.type = 'button';
  go.className = 'puzzle__next';
  go.textContent = 'Start the clock';
  actions.append(go);
  const best = document.createElement('p');
  best.className = 'puzzle__meta drill__best';
  root.append(head, board.el, status, panel, actions, best);
  host.replaceChildren(root);

  let run = 0;
  let stages: Stage[] = [];
  let stage = 0;
  let hits = 0;
  let slips = 0;
  let strikes = 0;
  let choices: Choice[] = [];
  const usesStrikes = spec.kind === 'sprint' || spec.kind === 'verdicts';

  const say = (text: string, tone = '') => {
    status.textContent = text;
    status.dataset.tone = tone;
  };

  const showTally = () => {
    if (usesStrikes) {
      tally.textContent = `${hits} right · ${'×'.repeat(strikes)}${'·'.repeat(spec.strikes - strikes)}`;
    } else if (spec.kind === 'race') {
      tally.textContent = `Move ${Math.min(hits + 1, ownMoves(spec.lines[0]))} of ${ownMoves(spec.lines[0])}`;
    } else if (spec.kind === 'mate') {
      tally.textContent = hits ? `${hits} ${hits === 1 ? 'move' : 'moves'}` : '';
    } else {
      const phase = stages[stage]?.phase ?? '';
      tally.textContent = phase.replace(/^the /, '').replace(/^./, (c) => c.toUpperCase());
    }
  };

  const showBest = () => {
    best.textContent = bestText(spec, deps.best(spec.id));
  };

  const preview = () => {
    const line = spec.kind === 'race' ? spec.lines[0] : undefined;
    const fen = spec.kind === 'mate' ? spec.fens[0] : (line?.start ?? new Chess().fen());
    board.setOrientation(spec.kind === 'mate' ? (fen.split(' ')[1] as Color) : (line?.side ?? 'w'));
    board.setPosition(fen);
  };

  const summary = (ending: Ending, failure: string): { text: string; value: number | null } => {
    const left = clock.remaining;
    const used = seconds(clock.used);
    const flag = ending === 'flag' ? 'Flag. ' : '';
    switch (spec.kind) {
      case 'race': {
        const moves = ownMoves(spec.lines[0]);
        if (ending !== 'done') return { text: `Flag. You reached move ${hits + 1} of ${moves}.`, value: null };
        const each = clock.used / moves;
        const pace = spec.arrows
          ? ` Forty moves at that pace cost ${Math.round((each * 40) / 1000)} of your sixty seconds.`
          : each <= 1000
            ? ' Under a second a move.'
            : ' The target is a second a move.';
        const slipped = slips ? ` ${slips} ${slips === 1 ? 'slip' : 'slips'}.` : '';
        return { text: `${moves} moves in ${used} seconds: ${seconds(each)} a move.${pace}${slipped}`, value: left };
      }
      case 'mate':
        if (ending === 'done') return { text: `Mate in ${hits} moves and ${used} seconds.`, value: left };
        return { text: ending === 'flag' ? 'Flag. No mate, no win.' : failure, value: null };
      case 'minute':
        if (ending === 'done') return { text: `The whole game, with ${seconds(left)} seconds to spare.`, value: left };
        return { text: ending === 'flag' ? `Flag. It fell in ${stages[stage]?.phase}.` : failure, value: null };
      default: {
        const why = ending === 'strikes' ? `${failure} Struck out. ` : ending === 'done' ? 'The whole set. ' : flag;
        return { text: `${why}${hits} right in ${used} seconds.`, value: hits || null };
      }
    }
  };

  const end = (ending: Ending, failure = '') => {
    run++;
    clock.stop();
    board.setInteractive(null);
    panel.hidden = true;
    choices = [];
    delete root.dataset.side;
    root.dataset.state = ending;
    const { text, value } = summary(ending, failure);
    const isBest = value !== null && deps.record(spec.id, value);
    say(`${text}${isBest ? ' A new best.' : ''}`, ending === 'done' || (usesStrikes && hits > 0) ? '' : 'wrong');
    showBest();
    go.textContent = 'Again';
    go.hidden = false;
    go.focus({ preventScroll: true });
  };

  const advance = () => {
    stage++;
    if (stage >= stages.length) return end('done');
    showTally();
    stages[stage].run(ctx());
  };

  /** Builds the handle a stage works through. It goes dead as soon as the run ends. */
  function ctx(): Ctx {
    const token = run;
    const alive = () => token === run && root.isConnected;
    return {
      board,
      clock,
      say,
      alive,
      side: (side) => {
        root.dataset.side = side;
      },
      tag: (key, value) => {
        root.dataset[key] = value;
      },
      after: (ms, fn) => {
        window.setTimeout(() => {
          if (alive()) fn();
        }, ms);
      },
      choices: (options) => {
        choices = options ?? [];
        panel.hidden = !options;
        panel.replaceChildren(
          ...choices.map((choice) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = choice.label;
            button.addEventListener('click', choice.pick);
            return button;
          }),
        );
        // Clicking an answer removes the button that held the focus; take it back so the keys still work.
        if (document.activeElement === document.body) root.focus({ preventScroll: true });
      },
      hit: () => {
        hits++;
        showTally();
      },
      slip: () => {
        slips++;
      },
      miss: (text) => {
        if (usesStrikes) {
          strikes++;
          showTally();
          if (strikes >= spec.strikes) {
            end('strikes', text);
            return false;
          }
        } else {
          clock.penalise(spec.penalty * 1000);
          if (clock.flagged) return false;
        }
        say(usesStrikes ? text : `${text} ${spec.penalty} seconds gone.`, 'wrong');
        return true;
      },
      next: () => {
        if (alive()) advance();
      },
      fail: (text) => {
        if (alive()) end('failed', text);
      },
    };
  }

  const start = async () => {
    const token = ++run;
    go.hidden = true;
    root.dataset.state = 'loading';
    say('Setting the clock.');
    try {
      stages = await planFor(spec, deps);
    } catch {
      if (token !== run) return;
      go.hidden = false;
      root.dataset.state = 'ready';
      say('This drill could not be loaded.', 'wrong');
      return;
    }
    if (token !== run || !root.isConnected) return;
    stage = -1;
    hits = 0;
    slips = 0;
    strikes = 0;
    clock.reset();
    root.dataset.state = 'running';
    root.focus({ preventScroll: true });
    advance();
  };

  clock.onTick = (left) => {
    // A reader who leaves the page mid-drill takes the clock with them.
    if (root.dataset.state === 'running' && !root.isConnected) {
      run++;
      root.dataset.state = 'left';
      clock.stop();
      return;
    }
    face.textContent = clockFace(left);
    face.dataset.low = String(left < Math.min(10_000, spec.clock * 250));
  };
  clock.onFlag = () => end('flag');
  go.addEventListener('click', () => void start());
  root.addEventListener('keydown', (e) => {
    const choice = choices.find((c) => c.key === e.key.toLowerCase());
    if (!choice || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    choice.pick();
  });

  preview();
  clock.reset();
  showTally();
  showBest();
  say(
    usesStrikes
      ? `${spec.clock} seconds. ${spec.strikes} mistakes end the run.`
      : `${spec.clock} seconds on your clock. It runs only on your move.`,
  );
}
