// Builds public/data/bullet/blunders.json, the positions for the "safe or blunder" drill.
// Every puzzle in the course starts with a real game move that lost on the spot. Half the
// chosen positions show that move; the other half show the engine's own choice instead.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { search } from './engine.mjs';

const DEPTH = 13;
const MAX_RATING = 1300; // one-glance punishments only
const MAX_PLIES = 4;
const FAIR = [-150, 400]; // the position must still be a game before the move
const MIN_DROP = 300; // centipawns the blunder must throw away
const LOST = -150; // and it must leave the mover clearly worse
const SAFE_FLOOR = -100; // the sound alternative must leave the mover in the game
const PER_KIND = 130;

const course = JSON.parse(readFileSync('content/course.json', 'utf8'));
const seen = new Set();
const candidates = [];
for (const section of course.sections) {
  for (const lesson of section.lessons) {
    if (!lesson.themes && !lesson.openings) continue;
    for (const p of JSON.parse(readFileSync(`public/data/${section.id}/${lesson.slug}.json`, 'utf8'))) {
      if (seen.has(p.id) || p.rating >= MAX_RATING || p.moves.length > MAX_PLIES) continue;
      seen.add(p.id);
      candidates.push(p);
    }
  }
}

// A fixed order, so that a rebuild keeps the same positions and the same split.
candidates.sort((a, b) => (a.id < b.id ? -1 : 1));

const san = (fen, uci) =>
  new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;

const out = { blunder: [], safe: [] };
let tested = 0;
for (const p of candidates) {
  if (out.blunder.length >= PER_KIND && out.safe.length >= PER_KIND) break;
  tested++;
  const [blunder, reply] = p.moves;
  const root = await search(p.fen, undefined, DEPTH);
  if (root.score < FAIR[0] || root.score > FAIR[1] || root.best === blunder) continue;
  const after = (await search(p.fen, blunder, DEPTH)).score;
  if (root.score - after < MIN_DROP || after > LOST) continue;

  // Alternate, so the two kinds stay level and no position appears with both answers.
  const kind = out.blunder.length <= out.safe.length ? 'blunder' : 'safe';
  if (kind === 'safe' && root.score < SAFE_FLOOR) continue;
  if (kind === 'blunder') {
    const next = new Chess(p.fen);
    next.move({ from: blunder.slice(0, 2), to: blunder.slice(2, 4), promotion: blunder[4] });
    out.blunder.push({ id: p.id, fen: p.fen, move: blunder, blunder: true, reply, replySan: san(next.fen(), reply) });
  } else {
    out.safe.push({ id: p.id, fen: p.fen, move: root.best, blunder: false });
  }
}

const items = [...out.blunder, ...out.safe].sort((a, b) => (a.id < b.id ? -1 : 1));
mkdirSync('public/data/bullet', { recursive: true });
writeFileSync('public/data/bullet/blunders.json', JSON.stringify(items));
console.log(`Tested ${tested} of ${candidates.length} positions: ${out.blunder.length} blunders, ${out.safe.length} safe moves.`);
if (out.blunder.length < 80 || out.safe.length < 80) {
  console.error('Too few positions for the drill.');
  process.exit(1);
}
process.exit(0);
