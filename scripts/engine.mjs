// Stockfish, loaded once and shared by the checking and build scripts.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

export const MATE = 30000;

// This single-threaded build ignores stdin commands when run as a script, so load it as a module.
const ENGINE_DIR = resolve('node_modules/stockfish/src');
const loadEngine = createRequire(import.meta.url)(`${ENGINE_DIR}/stockfish-nnue-16-single.js`);
const engine = await loadEngine()({
  locateFile: (file) => `${ENGINE_DIR}/${file.endsWith('.wasm') ? 'stockfish-nnue-16-single.wasm' : file}`,
});

let waiter = null;
engine.addMessageListener((line) => waiter?.(line.trim()));

const send = (cmd) => engine.onCustomMessage(cmd);
const until = (done, onLine = () => {}) =>
  new Promise((resolve) => {
    waiter = (line) => {
      onLine(line);
      if (done(line)) {
        waiter = null;
        resolve();
      }
    };
  });

send('uci');
await until((line) => line === 'uciok');
send('isready');
await until((line) => line === 'readyok');

/** Searches `fen`, optionally restricted to one root move. Scores are for the side to move. */
export async function search(fen, move, depth) {
  let score = null;
  let best = null;
  send(`position fen ${fen}`);
  send(`go depth ${depth}${move ? ` searchmoves ${move}` : ''}`);
  await until(
    (line) => {
      if (!line.startsWith('bestmove')) return false;
      best = line.split(' ')[1];
      return true;
    },
    (line) => {
      const match = line.match(/ score (cp|mate) (-?\d+)/);
      if (match && !line.includes('bound')) {
        const n = +match[2];
        score = match[1] === 'cp' ? n : Math.sign(n || -1) * (MATE - Math.abs(n));
      }
    },
  );
  return { score, best };
}

/** Evaluates `fen` for the side to move, optionally restricted to one root move. */
export const evaluate = async (fen, move, depth) => (await search(fen, move, depth)).score;
