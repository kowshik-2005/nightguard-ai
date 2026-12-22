import { scan } from './scanner.js';
import { cloudReview, recordDecision, scannerCandidate } from './review.js';
import { requireSafe } from './workspace.js';

// Trusted operator entrypoint only. Neither operation accepts commands, URLs or credentials on argv.
try {
  const [action, missionId, taskId] = process.argv.slice(2);
  delete process.env.NIGHTGUARD_WORKER_KEY;
  if (action !== 'scan') delete process.env.NIGHTGUARD_SCAN_TOKEN;
  if (action === 'candidate') {
    process.stdout.write(scannerCandidate(missionId));
  } else if (action === 'scan') {
    const { NIGHTGUARD_PROJECT: project, NIGHTGUARD_REGION: region } = process.env;
    requireSafe(process.argv.length === 4 && project && (region === 'eu' || region === 'us' || region === 'au'));
    console.log(JSON.stringify(scan(missionId, { organization: 'kowshik-2005', project, region })));
  } else if (action === 'cloud') {
    const { SONAR_TOKEN, NIGHTGUARD_PROJECT, NIGHTGUARD_REGION } = process.env;
    requireSafe(SONAR_TOKEN && NIGHTGUARD_PROJECT && ['eu','us','au'].includes(NIGHTGUARD_REGION ?? ''));
    delete process.env.SONAR_TOKEN;
    console.log(JSON.stringify(await cloudReview(missionId, { organization: 'kowshik-2005', project: NIGHTGUARD_PROJECT,
      region: NIGHTGUARD_REGION as 'eu' | 'us' | 'au' }, taskId, SONAR_TOKEN)));
  } else {
    requireSafe(action === 'review' && process.env.NIGHTGUARD_REVIEW_PUBLIC_KEY);
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk;
      requireSafe(input.length <= 4096);
    }
    console.log(JSON.stringify(recordDecision(JSON.parse(input), process.env.NIGHTGUARD_REVIEW_PUBLIC_KEY)));
  }
} catch {
  console.error('Operator action blocked: verify configuration, mission, evidence and authorization.');
  process.exitCode = 1;
}
