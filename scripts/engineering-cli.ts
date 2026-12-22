import { brief } from './engineering.js';
import { recall, remember } from './knowledge.js';
import { compareRepairs } from './repair-engine.js';
import { openStore } from './mission-store.js';
import { requireSafe } from './workspace.js';

const [action, ...args] = process.argv.slice(2);
const cancel = new AbortController();
process.once('SIGINT', () => cancel.abort());
try {
  requireSafe(args.length > 0);
  if (action === 'flight') {
    requireSafe(args.length <= 2 && (!args[1] || /^\d+$/.test(args[1])));
    const store = openStore(true);
    try {
      const flight = store.flight(store.load(args[0]).id, Number(args[1] ?? 0));
      for (const event of flight.events) console.log(JSON.stringify({ missionId: flight.missionId, ...event }));
      console.log(JSON.stringify({ integrity: flight.integrity, head: flight.head, next: flight.next }));
    } finally { store.close(); }
  } else if (action === 'brief') {
    const result = await brief(args[0], args.slice(1), cancel.signal);
    console.log(JSON.stringify(result));
    if (result.schedule.status !== 'completed') process.exitCode = 1;
  } else if (action === 'compare') console.log(JSON.stringify(compareRepairs(args)));
  else if (action === 'remember' && args.length === 1) console.log(JSON.stringify(remember(args[0])));
  else if (action === 'recall' && args.length === 1) console.log(JSON.stringify(await recall(args[0])));
  else throw new Error();
} catch {
  console.error('Engineering operation unavailable: check input, ledger integrity and access policy.');
  process.exitCode = 1;
}
