import { configure, transition, viewShift } from './shift.js';
import { runShift } from './night.js';
import { briefing, renderBrief } from './briefing.js';
import { requireSafe } from './workspace.js';

const [action, id, arg, version] = process.argv.slice(2);
const stop = new AbortController();
for (const signal of ['SIGTERM','SIGINT'] as const) process.on(signal, () => stop.abort());
try {
  if (action === 'configure') {
    let json = '';
    for await (const chunk of process.stdin) { json += chunk; requireSafe(json.length <= 4096); }
    console.log(JSON.stringify(configure(JSON.parse(json))));
  } else if (action === 'action') console.log(JSON.stringify(transition(id, arg, Number(version))));
  else if (action === 'status') console.log(JSON.stringify(viewShift(id).state));
  else if (action === 'report') console.log(arg === 'markdown' ? renderBrief(briefing(id)) : JSON.stringify(briefing(id)));
  else if (action === 'run') {
    requireSafe(arg === undefined || arg === 'once');
    const result = await runShift(id, stop.signal, arg === 'once');
    console.log(JSON.stringify(result));
    if (result.state === 'review_required') process.exitCode = 2;
  } else throw new Error();
} catch { console.error('Shift blocked: inspect policy, lease, version and checkpoints.'); process.exitCode = 1; }
