import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { Chess } from 'chess.js';

const FILES = 'abcdefgh';
const SHOTS = process.env.SHOT_DIR;

interface Puzzle {
  id: string;
  fen: string;
  moves: string[];
}

const course = JSON.parse(readFileSync('content/course.json', 'utf8'));
const slugs: string[] = course.sections.flatMap((s: { lessons: { slug: string }[] }) => s.lessons.map((l) => l.slug));
const puzzlesOf = (slug: string): Puzzle[] => JSON.parse(readFileSync(`public/data/tactics/${slug}.json`, 'utf8'));

const shot = async (page: Page, name: string, project: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${project}-${name}.png` });
};

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

const solverOf = (p: Puzzle) => (p.fen.split(' ')[1] === 'w' ? 'b' : 'w');

async function centre(board: Locator, square: string, solver: string) {
  await board.scrollIntoViewIfNeeded();
  const box = (await board.boundingBox())!;
  const f = FILES.indexOf(square[0]);
  const r = +square[1] - 1;
  const col = solver === 'w' ? f : 7 - f;
  const row = solver === 'w' ? 7 - r : r;
  return { x: box.x + ((col + 0.5) * box.width) / 8, y: box.y + ((row + 0.5) * box.height) / 8 };
}

async function tap(page: Page, board: Locator, square: string, solver: string) {
  const { x, y } = await centre(board, square, solver);
  const isPhone = (page.viewportSize()?.width ?? 1280) < 500;
  await (isPhone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
}

async function currentPuzzle(page: Page, slug: string): Promise<Puzzle> {
  const id = await page.locator('.puzzle').getAttribute('data-puzzle-id');
  return puzzlesOf(slug).find((p) => p.id === id)!;
}

/** Plays the solver's moves with real pointer input. */
async function solve(page: Page, root: Locator, puzzle: Puzzle) {
  const board = root.locator('.board');
  const solver = solverOf(puzzle);
  for (let i = 1; i < puzzle.moves.length; i += 2) {
    await expect(root.locator('.board--live')).toBeVisible();
    const uci = puzzle.moves[i];
    await tap(page, board, uci.slice(0, 2), solver);
    await tap(page, board, uci.slice(2, 4), solver);
    if (uci[4]) await root.locator('.board__promotion').first().click();
  }
}

function wrongMove(puzzle: Puzzle): { san: string } {
  const game = new Chess(puzzle.fen);
  const first = puzzle.moves[0];
  game.move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] });
  const right = puzzle.moves[1].slice(0, 4);
  const move = game.moves({ verbose: true }).find((m) => {
    if (m.lan.startsWith(right)) return false;
    const probe = new Chess(game.fen());
    probe.move(m.san);
    return !probe.isCheckmate();
  })!;
  return { san: move.san };
}

let consoleErrors: string[];

test.beforeEach(async ({ page }) => {
  consoleErrors = [];
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
});

test.afterEach(() => {
  expect(consoleErrors).toEqual([]);
});

test('front page and contents show the course', async ({ page }, info) => {
  await page.goto('./');
  await expect(page.locator('.masthead__title')).toHaveText('The Madras Mate');
  await expect(page.locator('.lead h1')).toHaveText('Back at the Board? Start Here.');
  await expect(page.locator('.facts')).toContainText(`${slugs.length} lessons`);
  await expect(page.locator('.facts')).toContainText('2,590 graded puzzles');
  await expect(page.locator('.desk-card')).toHaveCount(course.desks.length);
  await expect(page.locator('.welcome-back')).toHaveCount(0);
  await expect(page.locator('.nav')).not.toContainText('My Course');
  if (info.project.name === 'desktop') await expect(page.getByRole('link', { name: 'Start lesson one' })).toBeInViewport();
  const art = page.locator('.lead__art');
  await expect(art).toBeVisible();
  await expect.poll(() => art.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.body.style.backgroundImage)).toContain('paper-texture');
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('40px UnifrakturMaguntia'))).toBe(true);
  await page.waitForTimeout(400);
  await noSideScroll(page);
  await shot(page, 'front', info.project.name);

  await page.goto('./#/contents');
  await expect(page.locator('.toc')).toHaveCount(course.sections.length);
  await expect(page.getByText('Lucena and Philidor')).toBeVisible();
  await noSideScroll(page);
});

test('every lesson renders its diagrams and puzzles', async ({ page }, info) => {
  for (const slug of slugs) {
    await page.goto(`./#/lesson/${slug}`);
    await expect(page.locator('.article h1')).toBeVisible();
    await expect(page.locator('.inline-puzzle .puzzle').first()).toBeVisible();
    await expect(page.getByText('could not be loaded')).toHaveCount(0);
    await noSideScroll(page);
  }
  await page.goto('./#/lesson/forks');
  await page.waitForTimeout(1200);
  await shot(page, 'lesson', info.project.name);
});

test('a line can be stepped through and tested', async ({ page }) => {
  await page.goto('./#/lesson/jobava-setup');
  const walker = page.locator('.walker').first();
  await expect(walker.locator('.puzzle__status')).toHaveText('Starting position.');
  await walker.getByRole('button', { name: 'Next move' }).click();
  await expect(walker.locator('.puzzle__status')).toHaveText('1.d4');
  await walker.getByRole('button', { name: 'Last move' }).click();
  await expect(walker.locator('.walker__note')).toContainText('A rook won');

  await walker.getByRole('button', { name: 'Test yourself' }).click();
  await expect(walker).toHaveAttribute('data-side', 'w');
  const board = walker.locator('.board');
  for (const [from, to] of [['d2', 'd4'], ['b1', 'c3'], ['c1', 'f4'], ['c3', 'b5'], ['b5', 'c7'], ['c7', 'a8']]) {
    await expect(walker.locator('.board--live')).toBeVisible();
    await tap(page, board, from, 'w');
    await tap(page, board, to, 'w');
  }
  await expect(walker.locator('.puzzle__status')).toHaveText('You found 6 of 6 at the first attempt.');
});

test('guess-the-move scores one try per move and reveals the game move', async ({ page }) => {
  await page.goto('./#/lesson/traps');
  const walker = page.locator('.walker').first();
  await expect(walker.locator('.walker__move')).toHaveCount(0);
  await walker.getByRole('button', { name: 'Guess the moves' }).click();
  const board = walker.locator('.board');
  await expect(walker.locator('.board--live')).toBeVisible();
  // A legal but wrong first guess: ...a6 instead of ...Qe7.
  await tap(page, board, 'a7', 'b');
  await tap(page, board, 'a6', 'b');
  await expect(walker.locator('.puzzle__status')).toContainText('The game continued Qe7');
  for (const [from, to] of [['e7', 'b4'], ['b4', 'b2'], ['f8', 'b4'], ['b4', 'c3'], ['b2', 'c1']]) {
    await expect(walker.locator('.board--live')).toBeVisible({ timeout: 10_000 });
    await tap(page, board, from, 'b');
    await tap(page, board, to, 'b');
  }
  await expect(walker.locator('.puzzle__status')).toHaveText('You found 5 of 6 at the first attempt.');
});

test('a choice exercise explains each option', async ({ page }) => {
  await page.goto('./#/lesson/weak-squares');
  const choice = page.locator('.choice');
  await choice.getByRole('button', { name: 'Nf5' }).click();
  await expect(choice.locator('.puzzle__status')).toHaveText('Nf5 is not the best.');
  await expect(choice.locator('.choice__feedback')).toContainText('not an outpost');
  await choice.getByRole('button', { name: 'Nd5' }).click();
  await expect(choice.locator('.puzzle__status')).toHaveText('Nd5 is the move.');
});

test('a lesson without puzzles offers no puzzle link', async ({ page }) => {
  await page.goto('./#/lesson/making-a-plan');
  await expect(page.locator('.article h1')).toHaveText('Making a Plan');
  await expect(page.locator('#to-puzzles')).toHaveCount(0);
  await page.goto('./#/train/making-a-plan');
  await expect(page.locator('.section-title')).toHaveText('Page Not Found');
});

test('every section page lists its lessons', async ({ page }) => {
  const lessonsIn = (ids: string[]) =>
    course.sections
      .filter((s: { id: string }) => ids.includes(s.id))
      .reduce((n: number, s: { lessons: unknown[] }) => n + s.lessons.length, 0);
  for (const desk of course.desks) {
    await page.goto(`./#/section/${desk.id}`);
    await expect(page.locator('.lesson-row')).toHaveCount(lessonsIn(desk.sections));
    await noSideScroll(page);
  }
  await page.goto('./#/section/black-french');
  await expect(page.locator('.section-title')).toHaveText('Openings');
  await expect(page.locator('.rep tbody a').first()).toHaveText('Against ...e6');
  await noSideScroll(page);
});

test('the sample puzzle plays without starting the course', async ({ page }) => {
  await page.goto('./');
  const root = page.locator('[data-puzzle-id="nXyPN"]');
  await expect(root).toBeVisible();
  await expect(page.locator('#sample-after')).toBeHidden();
  await solve(page, root, puzzlesOf('forks').find((p) => p.id === 'nXyPN')!);
  await expect(root.locator('.puzzle__status')).toHaveText('Solved at the first attempt.');
  await expect(page.locator('#sample-after')).toBeVisible();
  await page.reload();
  await expect(page.locator('.welcome-back')).toHaveCount(0);
});

test('a lesson is read at its end, and returning readers can resume', async ({ page }, info) => {
  await page.goto('./#/lesson/forks');
  await expect(page.locator('.article h1')).toBeVisible();
  await page.waitForTimeout(300);
  await page.goto('./#/contents');
  await expect(page.locator('.section-title')).toHaveText('My Course');
  await expect(page.locator('.resume h2')).toHaveText('The Fork');
  await expect(page.locator('.dot--read')).toHaveCount(0);

  await page.goto('./#/lesson/forks');
  await page.locator('.article__end').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.goto('./#/contents');
  await expect(page.locator('.dot--read')).toHaveCount(1);
  await expect(page.locator('.resume h2')).toHaveText('How to Solve');
  await expect(page.locator('.desk-row').first()).toContainText('1 of 12 read');
  await noSideScroll(page);
  await shot(page, 'my-course', info.project.name);

  await page.getByRole('button', { name: 'With drills' }).click();
  await expect(page.locator('.toc li:visible', { hasText: 'The Fork' })).toHaveCount(0);
  await expect(page.locator('.toc li:visible').getByRole('link', { name: 'Against ...c5', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page.locator('.toc li:visible', { hasText: 'The Fork' })).toHaveCount(1);

  await page.goto('./');
  await expect(page.locator('.welcome-back')).toContainText('How to Solve');
  await expect(page.locator('.nav')).toContainText('My Course');
});

test('solving a puzzle updates the rating and survives a reload', async ({ page }, info) => {
  await page.goto('./#/train/forks');
  await expect(page.locator('.puzzle')).toBeVisible();
  const puzzle = await currentPuzzle(page, 'forks');
  await expect(page.locator('.board--live')).toBeVisible();
  await noSideScroll(page);
  if (info.project.name === 'desktop') await expect(page.locator('.puzzle__actions button').first()).toBeInViewport();
  await shot(page, 'trainer', info.project.name);
  await solve(page, page.locator('.puzzle'), puzzle);
  await expect(page.locator('.puzzle__status')).toHaveText('Solved at the first attempt.');
  await expect(page.locator('#rating')).not.toHaveText('1400');

  await page.reload();
  await page.goto('./#/progress');
  const row = page.locator('.box tbody tr', { hasText: 'The Fork' });
  await expect(row.locator('td').nth(0)).toHaveText('1');
  await expect(row.locator('td').nth(1)).toHaveText('1');
  await noSideScroll(page);
  await shot(page, 'box-score', info.project.name);
});

test('next puzzle serves a different position', async ({ page }) => {
  await page.goto('./#/train/pins');
  await expect(page.locator('.board--live')).toBeVisible();
  const first = await currentPuzzle(page, 'pins');
  await solve(page, page.locator('.puzzle'), first);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(page.locator('.board--live')).toBeVisible();
  expect((await currentPuzzle(page, 'pins')).id).not.toBe(first.id);
});

test('the status names the side to move and shows its cue', async ({ page }) => {
  await page.goto('./#/train/forks');
  await expect(page.locator('.board--live')).toBeVisible();
  const puzzle = await currentPuzzle(page, 'forks');
  const solver = solverOf(puzzle);
  await expect(page.locator('.puzzle__status')).toHaveText(`${solver === 'w' ? 'White' : 'Black'} to move.`);
  await expect(page.locator('.puzzle')).toHaveAttribute('data-side', solver);

  await page.goto('./#/lesson/forks');
  const inline = page.locator('[data-puzzle-id="fIbXc"]');
  await expect(inline.locator('.puzzle__status')).toHaveText('Black to move.');
  await expect(inline.locator('.puzzle__hint')).toContainText('White has just taken on g7');
  await expect(page.locator('.puzzle__hint', { hasText: 'Your move' })).toHaveCount(0);
});

test('articles are set in a single column', async ({ page }) => {
  await page.goto('./#/lesson/forks');
  const columns = await page.locator('.prose').first().evaluate((el) => getComputedStyle(el).columnCount);
  expect(columns).toBe('auto');
});

test('right-click draws arrows and circles', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'Right-click is desktop input.');
  await page.goto('./#/train/forks');
  await expect(page.locator('.board--live')).toBeVisible();
  const puzzle = await currentPuzzle(page, 'forks');
  const solver = solverOf(puzzle);
  const board = page.locator('.puzzle .board');
  const shapes = page.locator('.puzzle [data-shape]');
  const a = await centre(board, 'c3', solver);
  const b = await centre(board, 'e5', solver);

  const rightDrag = async () => {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(b.x, b.y, { steps: 4 });
    await page.mouse.up({ button: 'right' });
  };

  await rightDrag();
  await expect(page.locator('.puzzle [data-shape="c3e5"]')).toHaveAttribute('data-color', 'green');

  await page.keyboard.down('Shift');
  await rightDrag();
  await page.keyboard.up('Shift');
  await expect(page.locator('.puzzle [data-shape="c3e5"]')).toHaveAttribute('data-color', 'red');
  await expect(shapes).toHaveCount(1);

  await page.mouse.click(b.x, b.y, { button: 'right' });
  await expect(page.locator('.puzzle circle[data-shape="e5"]')).toBeVisible();
  await expect(shapes).toHaveCount(2);
  await page.mouse.click(b.x, b.y, { button: 'right' });
  await expect(shapes).toHaveCount(1);

  // Drawing is not a move: the puzzle is still waiting and nothing was recorded.
  await expect(page.locator('.board--live')).toBeVisible();
  await expect(page.locator('.puzzle__status')).toContainText('to move.');

  const emptyFor = puzzle.moves[1].slice(0, 2) === 'a1' ? 'h8' : 'a1';
  await tap(page, board, emptyFor, solver);
  await expect(shapes).toHaveCount(0);

  await page.goto('./#/lesson/forks');
  const diagram = page.locator('.diagram .board').first();
  const d1 = await centre(diagram, 'a1', 'w');
  const d2 = await centre(diagram, 'a4', 'w');
  await page.mouse.move(d1.x, d1.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(d2.x, d2.y, { steps: 3 });
  await page.mouse.up({ button: 'right' });
  await expect(page.locator('.diagram [data-shape="a1a4"]')).toHaveCount(1);
});

test('dragging a piece plays the move', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'Mouse drag is desktop input; tapping is covered above.');
  await page.goto('./#/train/skewers');
  await expect(page.locator('.board--live')).toBeVisible();
  const puzzle = await currentPuzzle(page, 'skewers');
  const board = page.locator('.puzzle .board');
  const solver = solverOf(puzzle);
  const uci = puzzle.moves[1];
  const from = await centre(board, uci.slice(0, 2), solver);
  const to = await centre(board, uci.slice(2, 4), solver);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.puzzle__status')).toHaveText(/Correct|Solved/);
});

test('a wrong move can be retried, and a missed puzzle reaches the review desk', async ({ page }) => {
  await page.goto('./#/train/attraction');
  await expect(page.locator('.board--live')).toBeVisible();
  const puzzle = await currentPuzzle(page, 'attraction');
  await page.locator('.puzzle__typed input').fill(wrongMove(puzzle).san);
  await page.locator('.puzzle__typed input').press('Enter');
  await expect(page.locator('.puzzle__status')).toHaveText('Not that move. Look again.');
  await expect(page.locator('.board--live')).toBeVisible();

  await page.getByRole('button', { name: 'Show the solution' }).click();
  await expect(page.locator('.puzzle__status')).toContainText('Filed for review', { timeout: 20_000 });

  await page.goto('./#/review');
  await expect(page.locator('.note')).toContainText('scheduled for later');

  // Move the due date into the past to stand in for the following day.
  await page.evaluate(() => {
    const key = 'wsc-progress-v1';
    const state = JSON.parse(localStorage.getItem(key)!);
    for (const entry of Object.values<{ due: number }>(state.reviews)) entry.due = 0;
    localStorage.setItem(key, JSON.stringify(state));
  });
  await page.reload();
  await expect(page.locator('.nav')).toContainText('Review (1)');
  await expect(page.locator(`[data-puzzle-id="${puzzle.id}"]`)).toBeVisible();
});

test('a promotion can be chosen on the board', async ({ page }) => {
  await page.goto('./#/lesson/defending');
  const root = page.locator('[data-puzzle-id="JdrK6"]');
  await expect(root).toBeVisible();
  await solve(page, root, puzzlesOf('defending').find((p) => p.id === 'JdrK6')!);
  await expect(root.locator('.puzzle__status')).toHaveText('Solved at the first attempt.');
});

test('progress exports and imports, and bad files are refused', async ({ page }) => {
  await page.goto('./#/train/forks');
  await expect(page.locator('.board--live')).toBeVisible();
  await solve(page, page.locator('.puzzle'), await currentPuzzle(page, 'forks'));
  await expect(page.locator('.puzzle__status')).toContainText('Solved');

  await page.goto('./#/progress');
  const download = page.waitForEvent('download');
  await page.locator('#export').click();
  const saved = readFileSync(await (await download).path(), 'utf8');

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const tried = page.locator('.box tbody tr', { hasText: 'The Fork' }).locator('td').nth(0);
  await expect(tried).toHaveText('0');

  const input = page.locator('#import');
  await input.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') });
  await expect(page.locator('#import-note')).toContainText('nothing was changed');
  await expect(tried).toHaveText('0');

  await input.setInputFiles({ name: 'good.json', mimeType: 'application/json', buffer: Buffer.from(saved) });
  await expect(tried).toHaveText('1');
});

/** The repertoire line on the board, read from the lesson source by its id. */
function drilledLine(id: string) {
  const [slug, ...rest] = id.split('/');
  const section = course.sections.find((s: { lessons: { slug: string }[] }) => s.lessons.some((l) => l.slug === slug));
  const source = readFileSync(`content/${section.id}/${slug}.md`, 'utf8');
  const body = source.split('```line').find((b) => b.includes(`caption: ${rest.join('/')}\n`))!;
  const sans = body.match(/^moves: (.*)$/m)![1].replace(/\d+\.+/g, ' ').trim().split(/\s+/);
  const game = new Chess();
  return { side: body.match(/^side: ([wb])$/m)![1], moves: sans.map((san) => game.move(san)) };
}

test('the rapid drill files a clean line, and a slip comes back tomorrow', async ({ page }) => {
  await page.goto('./#/section/openings');
  await expect(page.locator('.study-plan li')).toHaveCount(4);
  await page.locator('#part-white-jobava').getByRole('link', { name: 'Rapid: learn the lines' }).click();
  const drill = page.locator('.drill');
  const board = drill.locator('.board');
  for (const slip of [false, true]) {
    await expect(drill.locator('.board--live')).toBeVisible();
    const { side, moves } = drilledLine((await drill.getAttribute('data-line-id'))!);
    if (slip) {
      for (let i = 0; i < 2; i++) {
        await tap(page, board, 'a2', side);
        await tap(page, board, 'a3', side);
        await expect(drill.locator('.puzzle__status')).toContainText(i ? 'The move is 1.d4' : 'Not the repertoire move');
      }
    }
    for (const [ply, move] of moves.entries()) {
      if (move.color !== side || (slip && ply === 0)) continue;
      await expect(drill.locator('.board--live')).toBeVisible();
      await tap(page, board, move.from, side);
      await tap(page, board, move.to, side);
      await expect(drill.locator('.board--live')).toHaveCount(0);
    }
    await expect(drill.locator('.puzzle__status')).toContainText(slip ? 'To repeat tomorrow' : 'Clean:');
    await drill.getByRole('button', { name: 'Next line' }).click();
  }
  const lines = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('wsc-progress-v1')!).lines).length);
  expect(lines).toBe(2);
  await page.goto('./#/section/white-jobava');
  await expect(page.locator('#part-white-jobava .drill-links')).toContainText('2 of ');
});

test('the bullet drill waits for the start, then runs out the clock', async ({ page }, info) => {
  await page.goto('./#/drill/black-kid/bullet');
  await expect(page.locator('.drill')).toHaveCount(0);
  await page.getByRole('button', { name: 'Start the clock' }).click();
  const drill = page.locator('.drill');
  await expect(drill.locator('.board--live')).toBeVisible();
  await expect(drill.locator('.drill__clock span')).toBeVisible();
  await noSideScroll(page);
  await shot(page, 'bullet', info.project.name);
  await expect(drill.locator('.puzzle__status')).toContainText('Too slow: 1...Nf6', { timeout: 6000 });
  await expect(drill.locator('.board--live')).toBeVisible();
});

test('a review saved for a lesson that has left the course is ignored', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    const reviews = { XgXwr: { stage: 0, due: 0, slug: 'vienna-gambit' } };
    const state = { version: 1, ratings: {}, attempted: {}, counts: {}, reviews, read: { 'vienna-gambit': true }, bestExam: null, lastLesson: 'vienna-gambit' };
    localStorage.setItem('wsc-progress-v1', JSON.stringify(state));
  });
  await page.reload();
  await expect(page.locator('.welcome-back')).toContainText('How to Solve');
  await page.goto('./#/review');
  await expect(page.locator('.section-title')).toHaveText('The Review Desk');
  await page.goto('./#/section/openings');
  await expect(page.locator('.drill-links').first()).toContainText('0 of ');
});

test('unknown pages explain themselves', async ({ page }) => {
  await page.goto('./#/lesson/not-a-lesson');
  await expect(page.locator('.section-title')).toHaveText('Page Not Found');
});
