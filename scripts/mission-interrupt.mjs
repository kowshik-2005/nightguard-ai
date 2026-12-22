// Test child: exit abruptly without closing the SQLite connections or unwinding finally.
import { writeSync } from 'node:fs';
import { mission } from './mission.ts';
await mission({ start: process.argv[3] ?? 'fixture' }, (point, id) => {
  if (point === process.argv[2]) {
    writeSync(1, id);
    process.exit(73);
  }
});
throw new Error('Interruption boundary not reached');
