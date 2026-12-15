import { readFile } from 'node:fs/promises'
import { checkLog } from './audit.js'

try {
  const log = JSON.parse(await readFile(process.argv[2],'utf8'))
  if(!await checkLog(log)) throw new Error('Unverified')
  console.log('The SHA-256 chain is intact. Simulated usage matches the event log.')
  console.log(log.head)
} catch {
  console.error('Cannot verify this export. Supply an intact hashed JSON log.')
  process.exitCode = 1
}
