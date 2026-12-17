import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const args = process.argv.slice(2)
  .filter(argument => argument !== '--strictPort')
  .map(argument => argument === '--host' ? '--hostname' : argument)
const child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'dev', ...args], { stdio: 'inherit' })
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => child.kill(signal))
child.on('exit', code => { process.exitCode = code ?? 0 })
