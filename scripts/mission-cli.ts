import { morning, markdown } from './morning.js';
import { mission } from './mission.js';
import { targets, type Target } from './roles.js';

const [action, value] = process.argv.slice(2);
try {
  if (action === 'morning') {
    const report = morning(value ?? new Date().toISOString().slice(0, 10));
    console.log(process.argv[4] === 'markdown' ? markdown(report) : JSON.stringify(report));
    process.exitCode = report.truncated ? 1 : 0;
  } else {
  if (action === 'start' ? !targets.includes(value as Target) : !['report', 'resume'].includes(action) || !/^[0-9a-f-]{36}$/.test(value)) {
    throw new Error('Invalid mission request');
  }
  const report = await mission(action === 'start' ? { start: value as Target } : action === 'resume' ? { resume: value } : { report: value },
    (point, id) => { if (point === 'ready') console.error(`Mission ${id}`); });
  console.log(JSON.stringify(report));
  if (['failed', 'review_required', 'rejected'].includes(report.state)) process.exitCode = 1;
  }
} catch {
  console.error('Mission blocked: check request, policy, worker lock and durable state.');
  process.exitCode = 1;
}
