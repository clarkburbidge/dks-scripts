// Turn a saved session into the value for a cloud secret environment variable.
//   node export-auth.mjs <profile>   -> copies base64 of .auth/<profile>.json to the clipboard
// Paste it into the cloud environment's settings as DKS_AUTH_<PROFILE> (e.g. DKS_AUTH_PATRON).
// The value is a live sign-in: don't paste it anywhere else.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const profile = process.argv[2];
if (!profile || !/^[a-z0-9-]+$/.test(profile)) {
  console.error('Usage: node export-auth.mjs <profile>   (e.g. patron, free)');
  process.exit(1);
}
const file = path.join(here, '.auth', profile + '.json');
if (!fs.existsSync(file)) {
  console.error(`No saved session for ${profile}. Run: node login.mjs ${profile}`);
  process.exit(1);
}
const value = fs.readFileSync(file).toString('base64');
const name = 'DKS_AUTH_' + profile.toUpperCase().replace(/-/g, '_');
const clip = process.platform === 'win32' ? 'clip' : process.platform === 'darwin' ? 'pbcopy' : 'xclip -selection clipboard';
try {
  execSync(clip, { input: value });
  console.log(`Copied. In the cloud environment settings, add variable ${name} and paste the value.`);
} catch {
  console.error('Could not reach the clipboard; nothing was printed so the session is not exposed.');
  process.exit(1);
}
