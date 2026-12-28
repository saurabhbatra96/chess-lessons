// Builds public/data/<section>/*.json from the Lichess puzzle database (CC0).
// Columns: PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate
// A lesson whose file already exists keeps its puzzles. Set REBUILD=slug,slug to choose afresh.
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { createZstdDecompress } from 'node:zlib';
import { Chess } from 'chess.js';

const SOURCE = '.cache/lichess_db_puzzle.csv.zst';
const OUT = 'public/data';
const PER_BAND = 14;
const USUAL_BANDS = ['warmup', 'club', 'solid', 'strong', 'stretch'];

// Loose limits admit candidates; strict ones rank first, so relaxed puzzles only fill gaps.
const LOOSE = { popularity: 75, plays: 150, deviation: 100 };
const STRICT = { popularity: 88, plays: 500, deviation: 80 };

if (!existsSync(SOURCE)) {
  console.error(`Missing ${SOURCE}. Download https://database.lichess.org/lichess_db_puzzle.csv.zst there first.`);
  process.exit(1);
}

const course = JSON.parse(readFileSync('content/course.json', 'utf8'));
const { bands } = course;
const lessons = course.sections.flatMap((s) =>
  s.lessons.filter((l) => l.themes || l.openings).map((l) => ({ ...l, section: s.id, bands: s.bands ?? USUAL_BANDS })),
);

const rebuild = new Set((process.env.REBUILD ?? '').split(','));
const fileOf = (l) => `${OUT}/${l.section}/${l.slug}.json`;
const kept = new Map(
  lessons.filter((l) => existsSync(fileOf(l)) && !rebuild.has(l.slug)).map((l) => [l.slug, JSON.parse(readFileSync(fileOf(l), 'utf8'))]),
);
const building = lessons.filter((l) => !kept.has(l.slug));
const usedPuzzles = new Set([...kept.values()].flat().map((p) => p.id));
const usedGames = new Set();

const wanted = (lesson) => lesson.themes ?? lesson.openings;
const labels = (p, lesson) => (lesson.themes ? p.themes : p.openings);

const bandFor = (rating) => bands.find((b) => rating >= b.min && rating < b.max);

/** Tests a puzzle position against a lesson's "pg6 !pc7" conditions. */
function holds(fen, conditions) {
  const rows = fen.split(' ')[0].split('/').map((row) => row.replace(/\d/g, (n) => '.'.repeat(+n)));
  return conditions.split(' ').every((condition) => {
    const [piece, file, rank] = condition.replace('!', '');
    return (rows[8 - rank]['abcdefgh'.indexOf(file)] === piece) !== condition.startsWith('!');
  });
}
const buckets = new Map();
const key = (lesson, band) => `${lesson}:${band}`;
const CAP = 400;

// Game URLs look like https://lichess.org/game/<gameId>/black#45; the /game segment is optional.
const GAME_URL = /lichess\.org\/(?:game\/)?([A-Za-z0-9]{8})/;

const isStrict = (p) =>
  p.popularity >= STRICT.popularity && p.plays >= STRICT.plays && p.deviation <= STRICT.deviation;
const rank = (a, b) =>
  Number(isStrict(b)) - Number(isStrict(a)) || b.popularity - a.popularity || b.plays - a.plays;

// The file is pzstd output: each zstd frame follows a 12-byte skippable frame holding
// that frame's compressed size. Node's decoder rejects those, so yield only the zstd data.
async function* zstdFrames(path) {
  const handle = await open(path);
  const { size } = await handle.stat();
  try {
    let offset = 0;
    const header = Buffer.alloc(12);
    while (offset < size) {
      await handle.read(header, 0, 12, offset);
      const isSkippable = (header.readUInt32LE(0) & 0xfffffff0) === 0x184d2a50;
      if (!isSkippable || header.readUInt32LE(4) !== 4) {
        throw new Error(`Expected a pzstd size header at byte ${offset}`);
      }
      const frameSize = header.readUInt32LE(8);
      offset += 12;
      for await (const chunk of createReadStream(path, { start: offset, end: offset + frameSize - 1 })) {
        yield chunk;
      }
      offset += frameSize;
    }
  } finally {
    await handle.close();
  }
}

const fail = (err) => {
  console.error(`Could not read ${SOURCE}: ${err.message}`);
  process.exit(1);
};
const decompressed = Readable.from(zstdFrames(SOURCE)).on('error', fail).pipe(createZstdDecompress()).on('error', fail);
const lines = createInterface({ input: decompressed });
let total = 0;
let header = true;
for await (const line of lines) {
  if (header) {
    header = false;
    continue;
  }
  total++;
  const keptGame = usedPuzzles.has(line.slice(0, line.indexOf(','))) && line.match(GAME_URL);
  if (keptGame) usedGames.add(keptGame[1]);
  const [id, fen, moves, ratingS, deviationS, popularityS, playsS, themesS, gameUrl, openingTags] = line.split(',');
  const rating = +ratingS;
  const band = bandFor(rating);
  if (!band) continue;
  const deviation = +deviationS;
  const popularity = +popularityS;
  const plays = +playsS;
  if (popularity < LOOSE.popularity || plays < LOOSE.plays || deviation > LOOSE.deviation) continue;
  const themes = themesS.split(' ');
  const openings = (openingTags ?? '').split(' ').filter(Boolean);
  // The first listed move is the opponent's, so the solver is the side not to move in the FEN.
  const solver = fen.split(' ')[1] === 'w' ? 'b' : 'w';
  for (const lesson of building) {
    if (!lesson.bands.includes(band.id)) continue;
    if (lesson.solver && lesson.solver !== solver) continue;
    const has = lesson.themes ? themes : openings;
    if (!wanted(lesson).some((t) => has.includes(t))) continue;
    if (lesson.position && !holds(fen, lesson.position)) continue;
    const k = key(lesson.slug, band.id);
    const bucket = buckets.get(k) ?? [];
    bucket.push({ id, fen, moves, rating, deviation, popularity, plays, themes, openings, gameUrl, band: band.id });
    if (bucket.length > CAP * 4) {
      bucket.sort(rank);
      bucket.length = CAP;
    }
    buckets.set(k, bucket);
  }
}

// Guards against a truncated read writing a thin or empty puzzle set.
const MIN_ROWS = 4_000_000;
if (total < MIN_ROWS) fail(new Error(`only ${total} rows read, expected at least ${MIN_ROWS}`));

const gameOf = (p) => {
  const match = p.gameUrl.match(GAME_URL);
  if (!match) throw new Error(`Unrecognised game URL for puzzle ${p.id}: ${p.gameUrl}`);
  return match[1];
};

// Replays the puzzle: the first listed move is the opponent's, then the solver's line follows.
function isLegalLine(p) {
  try {
    const game = new Chess(p.fen);
    for (const uci of p.moves.split(' ')) {
      game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    }
    return true;
  } catch {
    return false;
  }
}

// Tactics chooses first so its published puzzle ids never change. Within each group
// the narrowest lessons pick first, so rare motifs are not consumed by broad ones.
const scarcity = (lesson) =>
  bands.reduce((sum, b) => sum + (buckets.get(key(lesson.slug, b.id))?.length ?? 0), 0);
const bySparsest = (group) => [...group].sort((a, b) => scarcity(a) - scarcity(b));
const order = [
  ...bySparsest(building.filter((l) => l.section === 'tactics')),
  ...bySparsest(building.filter((l) => l.section !== 'tactics')),
];

const report = [...kept].map(([slug, set]) => {
  const { section, bands: ids } = lessons.find((l) => l.slug === slug);
  const inBand = (id) => set.filter((p) => p.band === id).length;
  return { section, lesson: slug, total: set.length, kept: true, ...Object.fromEntries(ids.map((id) => [id, inBand(id)])) };
});

for (const lesson of order) {
  const chosen = [];
  let relaxed = 0;
  const counts = {};
  const tags = wanted(lesson);
  for (const band of bands.filter((b) => lesson.bands.includes(b.id))) {
    const pool = (buckets.get(key(lesson.slug, band.id)) ?? []).sort(rank);
    let picked = 0;
    // Spread multi-theme lessons evenly so one motif cannot fill the whole band.
    const perTheme = tags.length > 1 ? Math.ceil(PER_BAND / Math.min(tags.length, 3)) : PER_BAND;
    const themeCounts = {};
    for (const pass of [true, false]) {
      for (const p of pool) {
        if (picked >= PER_BAND) break;
        if (usedPuzzles.has(p.id) || usedGames.has(gameOf(p))) continue;
        const theme = tags.find((t) => labels(p, lesson).includes(t));
        if (pass && (themeCounts[theme] ?? 0) >= perTheme) continue;
        if (!isLegalLine(p)) continue;
        usedPuzzles.add(p.id);
        usedGames.add(gameOf(p));
        themeCounts[theme] = (themeCounts[theme] ?? 0) + 1;
        if (!isStrict(p)) relaxed++;
        chosen.push(p);
        picked++;
      }
    }
    counts[band.id] = picked;
  }
  chosen.sort((a, b) => a.rating - b.rating);
  const out = chosen.map((p) => ({
    id: p.id,
    fen: p.fen,
    moves: p.moves.split(' '),
    rating: p.rating,
    band: p.band,
    themes: labels(p, lesson).filter((t) => tags.includes(t)),
  }));
  mkdirSync(`${OUT}/${lesson.section}`, { recursive: true });
  writeFileSync(fileOf(lesson), JSON.stringify(out));
  report.push({ section: lesson.section, lesson: lesson.slug, total: out.length, relaxed, ...counts });
}

const position = (r) => lessons.findIndex((l) => l.slug === r.lesson);
report.sort((a, b) => position(a) - position(b));
for (const section of new Set(report.map((r) => r.section))) {
  const rows = report.filter((r) => r.section === section);
  writeFileSync(`${OUT}/${section}/index.json`, JSON.stringify(Object.fromEntries(rows.map((r) => [r.lesson, r.total]))));
}
console.log(`Scanned ${total} puzzles.`);
console.table(report);
console.log('Total selected:', report.reduce((n, r) => n + r.total, 0));

const MIN_PER_LESSON = 40;
const thin = report.filter((r) => r.total < MIN_PER_LESSON);
if (thin.length) {
  console.error(`Too few puzzles (under ${MIN_PER_LESSON}): ${thin.map((r) => r.lesson).join(', ')}`);
  process.exit(1);
}
