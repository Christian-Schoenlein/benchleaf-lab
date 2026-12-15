import { readFile } from 'node:fs/promises';
import { verify } from './audit.mjs';

if (process.argv.length !== 3) {
  console.error('Supply one exported audit JSON file.');
  process.exitCode = 1;
} else {
  try {
    const log = JSON.parse(await readFile(process.argv[2], 'utf8'));
    const result = await verify(log.decisions);
    if (result.head !== log.head || result.count !== log.count) throw new Error('Invalid header');
    console.log('Replayed', result.count, 'decisions. Final digest', result.head);
  } catch {
    console.error('The file could not be read or a decision failed verification.');
    process.exitCode = 1;
  }
}
