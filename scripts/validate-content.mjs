// Checks every lesson: FENs, arrows, puzzle ids, lines and games, and engine-tests move claims.
// board: best (moves that must hold up), avoid (moves that must lose), mate (position is checkmate).
// choice: answer must outscore every other option.
// line: every move by `side` must be sound, and the final position playable for that side.
// race: a line played against the clock; held to the same standard unless it only follows arrows.
// sprint: must draw on lessons that have enough short puzzles in the bands named.
// mate: the engine must be able to mate the drill's defender at a second a move within the clock.
// premove: a safe premove must hold against every reply, a trap must lose to the reply shown.
// repertoire sections: each position must have one recommended move, so that drills can mark answers.
// Set ONLY=slug,slug to check some lessons.
import { existsSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { defend } from '../src/trainer/defender.ts';
import { evaluate as engineEvaluate, search } from './engine.mjs';

const DEPTH = 16;
const LINE_DEPTH = 13;
const BEST_MARGIN = 60; // centipawns a "best" move may trail the engine's own choice
const AVOID_MARGIN = 250; // centipawns an "avoid" move must lose
const LINE_MARGIN = 110; // centipawns a repertoire move may trail, to allow for gambits
const LINE_FLOOR = -110; // the worst final evaluation accepted for the repertoire side
const CHOICE_LEAD = 20; // centipawns the answer must lead the other options by
const CHOICE_BEST_MARGIN = 70; // centipawns the answer may trail the engine's own choice
const DECISIVE = 800; // centipawns treated as clearly winning
const PREMOVE_DEPTH = 12;
const PREMOVE_SAFE = 120; // centipawns a safe premove may cost, against any reply
const PREMOVE_TRAP = 150; // centipawns a trapped premove must cost, against the reply shown
const MATE_DEPTH = 14;
const SPRINT_MIN = 20; // positions a sprint must be able to deal
const DRILLS = ['race', 'sprint', 'verdicts', 'mate', 'minute'];

/** Evaluates `fen` for the side to move, optionally restricted to one root move. */
const evaluate = (fen, move, depth = DEPTH) => engineEvaluate(fen, move, depth);

const course = JSON.parse(readFileSync('content/course.json', 'utf8'));
const problems = [];
const only = process.env.ONLY?.split(',');
const tally = { lessons: 0, diagrams: 0, inline: 0, claims: 0, lines: 0, games: 0, choices: 0, drills: 0, premoves: 0 };

const parseMoves = (text) =>
  text
    .replace(/\d+\.+/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));

function parseBlock(text) {
  const block = { fields: {}, notes: [], options: [], lists: {} };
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
  if (block.fields.after) {
    const game = new Chess();
    for (const san of parseMoves(block.fields.after)) game.move(san);
    block.fields.fen = game.fen();
  }
  return block;
}

const isLegal = (fen, uci) => {
  try {
    new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return true;
  } catch {
    return false;
  }
};

/** Replays a block's moves, reporting problems, and returns each position and move. */
function replay(block, report) {
  const { start, moves } = block.fields;
  const game = new Chess(start);
  const steps = [];
  for (const san of parseMoves(moves ?? '')) {
    const before = game.fen();
    try {
      const move = game.move(san);
      steps.push({ before, san: move.san, uci: move.lan, turn: move.color });
    } catch {
      report(`illegal move ${san} after "${steps.map((s) => s.san).join(' ')}"`);
      return null;
    }
  }
  const parts = (start ?? game.fen().replace(/.*/, 'x w - - 0 1')).split(' ');
  const startFull = start ? +parts[5] : 1;
  const startsBlack = parts[1] === 'b';
  for (const [label, text] of block.notes) {
    const match = label.match(/^(\d+)(\.+)(.+)$/);
    if (!match || !text) {
      report(`bad note "${label}"`);
      continue;
    }
    const ply = (+match[1] - startFull) * 2 + (match[2].length > 1 ? 1 : 0) - (startsBlack ? 1 : 0);
    if (steps[ply]?.san.replace(/[+#]/g, '') !== match[3].replace(/[+#]/g, '')) {
      report(`note "${label}" does not match the move played (${steps[ply]?.san})`);
    }
  }
  return { steps, final: game.fen(), side: block.fields.side };
}

async function checkBoard({ fields }, report) {
  tally.diagrams++;
  let game;
  try {
    game = new Chess(fields.fen);
  } catch (err) {
    report(`bad FEN ${fields.fen}: ${err.message}`);
    return;
  }
  if (!fields.caption) report(`diagram without caption: ${fields.fen}`);
  if ('mate' in fields && !game.isCheckmate()) report(`not checkmate: ${fields.fen}`);
  const best = (fields.best ?? '').split(/\s+/).filter(Boolean);
  const avoid = (fields.avoid ?? '').split(/\s+/).filter(Boolean);
  for (const uci of [...best, ...avoid]) {
    if (!isLegal(fields.fen, uci)) {
      report(`illegal claimed move ${uci} in ${fields.fen}`);
      return;
    }
  }
  if (!best.length && !avoid.length) return;
  const root = await evaluate(fields.fen);
  for (const uci of best) {
    tally.claims++;
    const score = await evaluate(fields.fen, uci);
    if (score < root - BEST_MARGIN) report(`"best" ${uci} scores ${score}, engine has ${root}: ${fields.fen}`);
  }
  for (const uci of avoid) {
    tally.claims++;
    const score = await evaluate(fields.fen, uci);
    if (score > root - AVOID_MARGIN) report(`"avoid" ${uci} scores ${score}, engine has ${root}: ${fields.fen}`);
  }
}

async function checkChoice({ fields, options }, report) {
  tally.choices++;
  if (options.length < 2 || !options.some((o) => o.uci === fields.answer)) {
    report(`choice needs options including its answer: ${fields.fen}`);
    return;
  }
  for (const option of options) {
    if (!isLegal(fields.fen, option.uci)) {
      report(`illegal option ${option.uci} in ${fields.fen}`);
      return;
    }
    if (!option.text) report(`option ${option.uci} has no explanation`);
  }
  const root = await evaluate(fields.fen);
  const answer = await evaluate(fields.fen, fields.answer);
  tally.claims++;
  if (answer < root - CHOICE_BEST_MARGIN) report(`answer ${fields.answer} scores ${answer}, engine has ${root}: ${fields.fen}`);
  for (const option of options) {
    if (option.uci === fields.answer) continue;
    tally.claims++;
    const score = await evaluate(fields.fen, option.uci);
    if (score > answer - CHOICE_LEAD) report(`option ${option.uci} scores ${score}, answer ${fields.answer} has ${answer}: ${fields.fen}`);
  }
}

async function checkLine(block, report) {
  tally.lines++;
  const played = replay(block, report);
  if (!played) return;
  const { steps, final, side } = played;
  if (side !== 'w' && side !== 'b') report('line needs side: w or b');
  // Long technical endings can need a deeper search than opening lines.
  const depth = +block.fields.depth || LINE_DEPTH;
  for (const step of steps) {
    if (step.turn !== side) continue;
    tally.claims++;
    const root = await evaluate(step.before, undefined, depth);
    const score = await evaluate(step.before, step.uci, depth);
    // A move that stays decisively winning is sound, however much faster another might win.
    if (score < DECISIVE && score < root - LINE_MARGIN) report(`line move ${step.san} scores ${score}, engine has ${root}: ${step.before}`);
  }
  const game = new Chess(final);
  if (!game.isGameOver()) {
    const end = await evaluate(final, undefined, depth);
    const forSide = game.turn() === side ? end : -end;
    if (forSide < LINE_FLOOR) report(`line ends at ${forSide} for ${side}: ${final}`);
  }
}

const puzzleSets = new Map();
for (const section of course.sections) {
  for (const lesson of section.lessons) {
    if (lesson.themes || lesson.openings) {
      puzzleSets.set(lesson.slug, JSON.parse(readFileSync(`public/data/${section.id}/${lesson.slug}.json`, 'utf8')));
    }
  }
}
const words = (text) => (text ?? '').split(/\s+/).filter(Boolean);
const play = (game, uci) => game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
const drillIds = new Set();

/** A drill's line must be sound, and must end on the player's own move so the clock stops there. */
async function checkRaceLine(fields, report) {
  const block = { fields, notes: [] };
  const played = replay(block, report);
  if (!played) return;
  if (played.steps.at(-1)?.turn !== fields.side) report(`drill line must end on a move by ${fields.side}: ${fields.moves}`);
  if (fields.arrows !== 'yes') await checkLine(block, report);
}

function checkPool(fields, report) {
  const slugs = words(fields.from);
  const bands = words(fields.bands ?? 'warmup club');
  const plies = +(fields.plies ?? 4);
  let pool = 0;
  for (const slug of slugs.includes('all') ? puzzleSets.keys() : slugs) {
    const set = puzzleSets.get(slug);
    if (!set) {
      report(`drill draws on ${slug}, which has no puzzles`);
      continue;
    }
    pool += set.filter((p) => bands.includes(p.band) && p.moves.length <= plies).length;
  }
  if (pool < SPRINT_MIN) report(`drill ${fields.id} can deal only ${pool} puzzles`);
}

/** Has the engine mate the drill's own defender, and checks the clock allows a second a move. */
async function checkMate(fen, clock, report) {
  let game;
  try {
    game = new Chess(fen);
  } catch (err) {
    report(`bad FEN ${fen}: ${err.message}`);
    return;
  }
  const defender = game.turn() === 'w' ? 'b' : 'w';
  if (game.board().flat().some((piece) => piece && piece.color === defender && piece.type !== 'k')) {
    report(`mate drill needs a bare king to hunt: ${fen}`);
    return;
  }
  let moves = 0;
  while (!game.isGameOver() && moves < 60) {
    tally.claims++;
    play(game, (await search(game.fen(), undefined, MATE_DEPTH)).best);
    moves++;
    const reply = game.isGameOver() ? null : defend(game.fen());
    if (reply) game.move(reply.san);
  }
  if (!game.isCheckmate()) report(`engine could not mate the defender from ${fen}`);
  else if (clock < moves) report(`mate drill allows ${clock}s for a mate that takes ${moves} moves: ${fen}`);
}

function checkVerdicts(report) {
  const path = 'public/data/bullet/blunders.json';
  if (!existsSync(path)) {
    report('blunder checks are missing: run npm run blunders');
    return;
  }
  const items = JSON.parse(readFileSync(path, 'utf8'));
  for (const kind of [true, false]) {
    if (items.filter((item) => item.blunder === kind).length < SPRINT_MIN * 2) report('too few blunder checks');
  }
  for (const item of items) {
    try {
      const game = new Chess(item.fen);
      play(game, item.move);
      if (item.blunder) play(game, item.reply);
    } catch {
      report(`blunder check ${item.id} has an illegal move`);
    }
  }
}

async function checkDrill(kind, { fields, lists }, report) {
  tally.drills++;
  const clock = +fields.clock;
  if (!fields.id || drillIds.has(fields.id)) report(`drill needs an id of its own: ${fields.id}`);
  drillIds.add(fields.id);
  if (!fields.caption) report(`drill ${fields.id} has no caption`);
  if (!(clock > 0)) report(`drill ${fields.id} needs a clock in seconds`);

  if (kind === 'race') await checkRaceLine(fields, report);
  if (kind === 'sprint') checkPool(fields, report);
  if (kind === 'verdicts') checkVerdicts(report);
  if (kind === 'mate') await checkMate(fields.fen, clock, report);
  if (kind === 'minute') {
    const lines = lists.line ?? [];
    const fens = lists.fen ?? [];
    if (!lines.length || !fens.length) report(`drill ${fields.id} needs at least one line and one fen`);
    for (const entry of lines) {
      const [side, moves] = entry.split('|').map((part) => part.trim());
      await checkRaceLine({ side, moves }, report);
    }
    for (const fen of fens) await checkMate(fen, clock, report);
    checkPool(fields, report);
    checkVerdicts(report);
  }
}

/** Tests a premove against the replies it could meet, scoring every position for the side that queued it. */
async function checkPremove({ fields }, report) {
  tally.premoves++;
  const { fen, premove, reply, verdict } = fields;
  if (verdict !== 'safe' && verdict !== 'trap') report(`premove needs verdict: safe or trap: ${fen}`);
  if (!fields.question || !fields.text) report(`premove needs a question and a text: ${fen}`);
  let start;
  try {
    start = new Chess(fen);
  } catch (err) {
    report(`bad FEN ${fen}: ${err.message}`);
    return;
  }
  if (!isLegal(fen, reply)) {
    report(`illegal reply ${reply} in ${fen}`);
    return;
  }
  const base = -(await evaluate(fen, undefined, PREMOVE_DEPTH));
  /** The premover's score once `uci` has been answered by the premove, or null if it is cancelled. */
  const outcome = async (uci) => {
    const game = new Chess(fen);
    play(game, uci);
    if (!isLegal(game.fen(), premove)) return null;
    tally.claims++;
    const best = await evaluate(game.fen(), undefined, PREMOVE_DEPTH);
    const played = await evaluate(game.fen(), premove, PREMOVE_DEPTH);
    return { best, played };
  };

  if (verdict === 'trap') {
    const result = await outcome(reply);
    // The lesson is the premove, so the position must not be lost before it is made.
    if (base < LINE_FLOOR) report(`premove position is already lost for the premover (${base}): ${fen}`);
    if (!result) report(`premove ${premove} is cancelled by ${reply}, so it is no trap: ${fen}`);
    else if (result.played > Math.min(base, result.best) - PREMOVE_TRAP) {
      report(`premove ${premove} after ${reply} scores ${result.played} (was ${base}, best ${result.best}), so it is no trap: ${fen}`);
    }
    return;
  }
  if (!(await outcome(reply))) report(`premove ${premove} is cancelled by the reply shown, ${reply}: ${fen}`);
  for (const move of start.moves({ verbose: true })) {
    const result = await outcome(move.lan);
    if (result && result.played < DECISIVE && result.played < base - PREMOVE_SAFE) {
      report(`"safe" premove ${premove} scores ${result.played} after ${move.san} (was ${base}): ${fen}`);
    }
  }
}

/** Checks a side's lines against each other. It needs no engine, so it always covers the whole repertoire. */
function checkRepertoire() {
  const chosen = { w: new Map(), b: new Map() };
  for (const section of course.sections.filter((s) => s.repertoire)) {
    for (const { slug } of section.lessons) {
      const path = `content/${section.id}/${slug}.md`;
      if (!existsSync(path)) continue;
      const captions = new Set();
      for (const [, body] of readFileSync(path, 'utf8').matchAll(/```line\n([\s\S]*?)```/g)) {
        const { caption, tier, side, start, moves } = parseBlock(body).fields;
        if (start) continue;
        if (tier !== 'core' && tier !== 'deep') problems.push(`${slug}: "${caption}" needs tier: core or deep`);
        if (captions.has(caption)) problems.push(`${slug}: two lines are called "${caption}"`);
        captions.add(caption);
        const played = replay({ fields: { moves }, notes: [] }, () => {});
        for (const step of played?.steps ?? []) {
          if (step.turn !== side) continue;
          const position = step.before.split(' ').slice(0, 4).join(' ');
          const earlier = chosen[side].get(position);
          if (earlier && earlier.san !== step.san) {
            problems.push(`${slug}: "${caption}" plays ${step.san} where "${earlier.caption}" plays ${earlier.san}`);
          }
          if (!earlier) chosen[side].set(position, { san: step.san, caption });
        }
      }
    }
  }
  // Races and minutes play the repertoire from memory, so they must follow it. Arrow drills show the moves instead.
  for (const section of course.sections) {
    for (const { slug } of section.lessons) {
      const path = `content/${section.id}/${slug}.md`;
      if (!existsSync(path)) continue;
      for (const [, body] of readFileSync(path, 'utf8').matchAll(/```(?:race|minute)\n([\s\S]*?)```/g)) {
        const { fields, lists } = parseBlock(body);
        if (fields.arrows === 'yes' || fields.start) continue;
        const lines = lists.line?.map((entry) => entry.split('|').map((part) => part.trim())) ?? [[fields.side, fields.moves]];
        for (const [side, moves] of lines) {
          for (const step of replay({ fields: { moves }, notes: [] }, () => {})?.steps ?? []) {
            const taught = chosen[side].get(step.before.split(' ').slice(0, 4).join(' '));
            if (step.turn === side && taught?.san !== step.san) {
              problems.push(`${slug}: drill ${fields.id} plays ${step.san}, but the repertoire has ${taught?.san ?? 'no move'} there`);
            }
          }
        }
      }
    }
  }
}
checkRepertoire();

for (const section of course.sections) {
  for (const lesson of section.lessons) {
    if (only && !only.includes(lesson.slug)) continue;
    tally.lessons++;
    const path = `content/${section.id}/${lesson.slug}.md`;
    const report = (msg) => problems.push(`${lesson.slug}: ${msg}`);
    if (!existsSync(path)) {
      report('lesson file missing');
      continue;
    }
    const hasSet = Boolean(lesson.themes || lesson.openings);
    const puzzles = hasSet ? JSON.parse(readFileSync(`public/data/${section.id}/${lesson.slug}.json`, 'utf8')) : [];
    const source = readFileSync(path, 'utf8');
    let exercises = 0;

    for (const [, lang, body] of source.matchAll(/```(board|puzzle|line|game|choice|premove|race|sprint|verdicts|mate|minute)\n([\s\S]*?)```/g)) {
      const block = parseBlock(body);
      if (lang === 'puzzle') {
        tally.inline++;
        exercises++;
        if (!puzzles.some((p) => p.id === block.fields.id)) report(`puzzle ${block.fields.id} is not in this lesson's set`);
      } else if (lang === 'board') {
        await checkBoard(block, report);
      } else if (lang === 'choice') {
        exercises++;
        await checkChoice(block, report);
      } else if (lang === 'line') {
        exercises++;
        await checkLine(block, report);
      } else if (lang === 'premove') {
        exercises++;
        await checkPremove(block, report);
      } else if (DRILLS.includes(lang)) {
        exercises++;
        await checkDrill(lang, block, report);
      } else {
        exercises++;
        tally.games++;
        if (replay(block, report) && !block.fields.from) report('game needs from: <move number>');
      }
    }
    if (exercises < 1) report('no exercises');
  }
}

console.log(
  `${tally.lessons} lessons, ${tally.diagrams} diagrams, ${tally.inline} in-line puzzles, ${tally.lines} lines, ` +
    `${tally.games} games, ${tally.choices} choices, ${tally.drills} timed drills, ${tally.premoves} premoves, ` +
    `${tally.claims} engine-tested move claims.`,
);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('All content checks passed.');
process.exit(0);
