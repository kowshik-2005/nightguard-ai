import { control } from './control.js';

const token = process.env.NIGHTGUARD_CONTROL_TOKEN;
const admin = process.env.NIGHTGUARD_ADMIN_TOKEN;
for (const key of ['NIGHTGUARD_CONTROL_TOKEN','NIGHTGUARD_ADMIN_TOKEN','NIGHTGUARD_WORKER_KEY','SONAR_TOKEN','NIGHTGUARD_SCAN_TOKEN']) delete process.env[key];
try {
  const server = control(token ?? '', admin);
  server.once('listening', () => {
    const address = server.address();
    if (address && typeof address !== 'string') console.log(JSON.stringify({ host: address.address, port: address.port, readOnly: !admin }));
  });
  server.on('error', () => { console.error('Mission Control unavailable'); process.exitCode = 1; });
} catch {
  console.error('Mission Control requires a dedicated 256-bit read token');
  process.exitCode = 1;
}
