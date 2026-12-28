import { Chess } from 'chess.js';
import { marked, type Token, type TokensList } from 'marked';
import { Board } from './board/board';
import { allLessons, hasPuzzles, loadPuzzles, sectionOf, type PublishedSection } from './data';
import { bestFor, clipMiss, recordBest, recordResult } from './store';
import { mountChoice } from './trainer/choice';
import { mountDrill, type DrillDeps, type DrillKind, type DrillSpec, type Verdict } from './trainer/drill';
import { mountPuzzle } from './trainer/player';
import { mountPremove } from './trainer/premove';
import type { RepertoireLine } from './trainer/repertoire';
import { mountWalker } from './trainer/walker';

const sources = import.meta.glob('../content/*/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export const lessonSource = (slug: string): string | undefined =>
  sources[`../content/${sectionOf(slug)?.id}/${slug}.md`];

const DRILLS = ['race', 'sprint', 'verdicts', 'mate', 'minute'];

/** How many line drills, guess-the-move games and timed drills a lesson contains. */
export const drillCount = (slug: string): number =>
  lessonSource(slug)?.match(new RegExp(`^\`\`\`(line|game|${DRILLS.join('|')})\\b`, 'gm'))?.length ?? 0;

const parseMoves = (text: string): string[] =>
  text
    .replace(/\d+\.+/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));

interface Block {
  fields: Record<string, string>;
  notes: [string, string][];
  options: { uci: string; text: string }[];
  /** Every value given for a key, for the keys a block may repeat. */
  lists: Record<string, string[]>;
}

function parseBlock(text: string): Block {
  const block: Block = { fields: {}, notes: [], options: [], lists: {} };
  for (const line of text.split('\n')) {
    const at = line.indexOf(':');
    if (at <= 0) continue;
    const key = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim();
    const split = value.indexOf('|');
    (block.lists[key] ??= []).push(value);
    if (key === 'note') block.notes.push([value.slice(0, split).trim(), value.slice(split + 1).trim()]);
    else if (key === 'option') block.options.push({ uci: value.slice(0, split).trim(), text: value.slice(split + 1).trim() });
    else block.fields[key] = value;
  }
  // `after` names a position by the moves that reach it, instead of a typed FEN.
  if (block.fields.after) {
    const game = new Chess();
    for (const san of parseMoves(block.fields.after)) game.move(san);
    block.fields.fen = game.fen();
  }
  return block;
}

/** Converts a note label such as "3...d5" to a ply index, counting from the block's first move. */
function plyOf(label: string, start: string | undefined): number {
  const match = label.match(/^(\d+)(\.+)/) as RegExpMatchArray;
  const parts = start?.split(' ');
  const startFull = parts ? +parts[5] : 1;
  const startsBlack = parts?.[1] === 'b';
  return (+match[1] - startFull) * 2 + (match[2].length > 1 ? 1 : 0) - (startsBlack ? 1 : 0);
}

const notesOf = ({ fields, notes }: Block): Map<number, string> =>
  new Map(notes.map(([label, text]) => [plyOf(label, fields.start), text]));

/** Every repertoire line in a section, in reading order. Lines from a set position are examples, not repertoire. */
export function linesIn(section: PublishedSection): RepertoireLine[] {
  return section.lessons.flatMap(({ slug }) =>
    [...(lessonSource(slug) ?? '').matchAll(/^```line\n([\s\S]*?)^```/gm)].flatMap(([, body]) => {
      const block = parseBlock(body);
      if (block.fields.start) return [];
      const { caption, tier, side, moves } = block.fields;
      return {
        id: `${slug}/${caption}`,
        slug,
        caption,
        tier: tier === 'core' ? 'core' : 'deep',
        side: side as 'w' | 'b',
        moves: parseMoves(moves),
        notes: notesOf(block),
      } satisfies RepertoireLine;
    }),
  );
}

function diagram({ fields }: Block): HTMLElement {
  const figure = document.createElement('figure');
  figure.className = 'diagram';
  const board = new Board();
  const side = fields.fen.split(' ')[1] as 'w' | 'b';
  board.setOrientation((fields.orientation as 'w' | 'b') || side);
  const arrows = (fields.arrows ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4) }));
  board.setPosition(fields.fen, null, arrows);
  const caption = document.createElement('figcaption');
  caption.textContent = fields.caption ?? '';
  figure.append(board.el, caption);
  return figure;
}

function inlinePuzzle({ fields }: Block, slug: string): HTMLElement {
  const holder = document.createElement('div');
  holder.className = 'inline-puzzle';
  loadPuzzles(slug)
    .then((puzzles) => {
      const puzzle = puzzles.find((p) => p.id === fields.id);
      if (!puzzle) throw new Error(`Puzzle ${fields.id} not found`);
      mountPuzzle(holder, puzzle, {
        prompt: fields.prompt,
        onResult: (_, outcome) => recordResult(puzzle, slug, outcome),
      });
    })
    .catch(() => {
      holder.textContent = 'This puzzle could not be loaded.';
    });
  return holder;
}

function walkerBlock(block: Block, kind: 'line' | 'game'): HTMLElement {
  const { fields } = block;
  const figure = document.createElement('figure');
  figure.className = 'inline-puzzle';
  const heading = document.createElement('figcaption');
  heading.className = 'walker__title';
  heading.textContent = fields.caption ?? '';
  const host = document.createElement('div');
  figure.append(heading, host);
  const side = fields.side as 'w' | 'b';
  const isGame = kind === 'game';
  mountWalker(host, {
    start: fields.start,
    moves: parseMoves(fields.moves),
    side,
    notes: notesOf(block),
    testFrom: isGame ? (+fields.from - 1) * 2 + (side === 'b' ? 1 : 0) : 0,
    attempts: isGame ? 1 : 2,
    testLabel: isGame ? 'Guess the moves' : 'Test yourself',
    revealPrefix: isGame ? 'The game continued' : 'The line is',
    spoilerFree: isGame,
  });
  return figure;
}

function choiceBlock({ fields, options }: Block): HTMLElement {
  const holder = document.createElement('div');
  holder.className = 'inline-puzzle';
  mountChoice(holder, fields.fen, fields.question, fields.answer, options);
  return holder;
}

const words = (text: string | undefined): string[] => (text ?? '').split(/\s+/).filter(Boolean);

/** Reads a timed drill from its block. */
function drillSpec(kind: DrillKind, { fields, lists }: Block): DrillSpec {
  const lines =
    kind === 'race'
      ? [{ side: fields.side as 'w' | 'b', moves: parseMoves(fields.moves), start: fields.start }]
      : (lists.line ?? []).map((entry) => {
          const [side, moves] = entry.split('|');
          return { side: side.trim() as 'w' | 'b', moves: parseMoves(moves) };
        });
  return {
    id: fields.id,
    kind,
    caption: fields.caption ?? '',
    clock: +fields.clock,
    strikes: +(fields.strikes ?? 3),
    penalty: +(fields.penalty ?? 5),
    lines,
    arrows: fields.arrows === 'yes',
    from: words(fields.from),
    bands: words(fields.bands ?? 'warmup club'),
    plies: +(fields.plies ?? 4),
    fens: lists.fen ?? [],
    checks: +(fields.checks ?? 0),
    puzzles: +(fields.puzzles ?? 0),
  };
}

export interface DrillEntry {
  spec: DrillSpec;
  /** The lesson the drill belongs to. */
  slug: string;
}

/** Every timed drill in the course, in lesson order. */
export const allDrills: DrillEntry[] = allLessons.flatMap((lesson) =>
  [...(lessonSource(lesson.slug) ?? '').matchAll(new RegExp(`^\`\`\`(${DRILLS.join('|')})\\n([\\s\\S]*?)\`\`\``, 'gm'))].map(
    ([, kind, body]) => ({ spec: drillSpec(kind as DrillKind, parseBlock(body)), slug: lesson.slug }),
  ),
);

export const findDrill = (id: string): DrillEntry | undefined => allDrills.find((d) => d.spec.id === id);

let verdicts: Promise<Verdict[]> | undefined;

const drillDeps: DrillDeps = {
  async loadPuzzles(spec) {
    const slugs = spec.from.includes('all') ? allLessons.filter(hasPuzzles).map((l) => l.slug) : spec.from;
    const sets = await Promise.all(slugs.map(loadPuzzles));
    return sets.flatMap((set, i) =>
      set
        .filter((p) => spec.bands.includes(p.band) && p.moves.length <= spec.plies)
        .map((puzzle) => ({ puzzle, slug: slugs[i] })),
    );
  },
  loadVerdicts() {
    verdicts ??= fetch(`${import.meta.env.BASE_URL}data/bullet/blunders.json`).then((res) => {
      if (!res.ok) throw new Error('Could not load the blunder checks');
      return res.json() as Promise<Verdict[]>;
    });
    verdicts.catch(() => {
      verdicts = undefined;
    });
    return verdicts;
  },
  best: bestFor,
  record: recordBest,
  onMiss: ({ puzzle, slug }) => clipMiss(puzzle, slug),
};

/** Mounts a timed drill on its own, outside a lesson. */
export const mountDrillById = (host: HTMLElement, id: string): boolean => {
  const entry = findDrill(id);
  if (entry) mountDrill(host, entry.spec, drillDeps);
  return Boolean(entry);
};

function drillBlock(block: Block, kind: DrillKind): HTMLElement {
  const figure = document.createElement('figure');
  figure.className = 'inline-puzzle';
  const heading = document.createElement('figcaption');
  heading.className = 'walker__title';
  heading.textContent = block.fields.caption ?? '';
  const holder = document.createElement('div');
  figure.append(heading, holder);
  mountDrill(holder, drillSpec(kind, block), drillDeps);
  return figure;
}

function premoveBlock({ fields }: Block): HTMLElement {
  const holder = document.createElement('div');
  holder.className = 'inline-puzzle';
  mountPremove(holder, {
    fen: fields.fen,
    premove: fields.premove,
    reply: fields.reply,
    safe: fields.verdict === 'safe',
    question: fields.question ?? '',
    text: fields.text ?? '',
  });
  return holder;
}

const BLOCKS = new Set(['board', 'puzzle', 'line', 'game', 'choice', 'premove', ...DRILLS]);

/** Renders a lesson: a single column of prose, broken up by diagrams and exercises. */
export function renderLesson(host: HTMLElement, slug: string, source: string): void {
  const tokens = marked.lexer(source);
  let prose: Token[] = [];

  const flush = () => {
    if (!prose.length) return;
    const list = Object.assign(prose, { links: tokens.links }) as TokensList;
    const block = document.createElement('div');
    block.className = 'prose';
    block.innerHTML = marked.parser(list);
    host.append(block);
    prose = [];
  };

  for (const token of tokens) {
    if (token.type === 'code' && BLOCKS.has(token.lang ?? '')) {
      flush();
      const block = parseBlock(token.text);
      if (token.lang === 'board') host.append(diagram(block));
      else if (token.lang === 'puzzle') host.append(inlinePuzzle(block, slug));
      else if (token.lang === 'choice') host.append(choiceBlock(block));
      else if (token.lang === 'premove') host.append(premoveBlock(block));
      else if (DRILLS.includes(token.lang as string)) host.append(drillBlock(block, token.lang as DrillKind));
      else host.append(walkerBlock(block, token.lang as 'line' | 'game'));
    } else if (token.type === 'heading') {
      flush();
      const heading = document.createElement('h2');
      heading.className = 'subhead';
      heading.textContent = token.text;
      host.append(heading);
    } else {
      prose.push(token);
    }
  }
  flush();
}
