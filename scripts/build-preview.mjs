import { cpSync, mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const root = process.cwd()
const stage = mkdtempSync(path.join(root, '.sites-preview-'))
const copy = name => cpSync(path.join(root, name), path.join(stage, name), { recursive: true })
const write = (name, content) => {
  const target = path.join(stage, name)
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, content)
}

try {
  for (const file of ['public', 'package.json', 'postcss.config.mjs', 'tsconfig.json', 'app/error.tsx',
    'app/globals.css', 'app/layout.tsx', 'app/not-found.tsx', 'lib/domain.ts', 'lib/demo.ts',
    'components/cart.tsx', 'components/icons.tsx', 'components/header.tsx',
    'components/menu.tsx', 'components/checkout.tsx']) copy(file)
  symlinkSync(path.join(root, 'node_modules'), path.join(stage, 'node_modules'))
  write('next.config.mjs', "export default { output: 'export', trailingSlash: true, experimental: { cpus: 2 } }")
  write('app/page.tsx', "import { Menu } from '@/components/menu'; import { demo } from '@/lib/demo'; export default function Page() { return <Menu catalog={demo}/> }")
  write('app/checkout/page.tsx', "import { Checkout } from '@/components/checkout'; import { demo } from '@/lib/demo'; export default function Page() { return <Checkout catalog={demo}/> }")
  write('app/admin/page.tsx', 'export default function Page() { return <div className="shell flow-page"><h1>Administración</h1><p className="banner">Vista de ejemplo · El panel se habilita con Supabase y la contraseña del despliegue.</p></div> }')
  execFileSync(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'build', '--webpack'], {
    cwd: stage, stdio: 'inherit',
  })
  cpSync(path.join(stage, 'out'), path.join(root, 'out'), { recursive: true })
} finally {
  rmSync(stage, { recursive: true, force: true })
}
