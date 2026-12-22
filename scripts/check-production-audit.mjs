import { spawnSync } from 'node:child_process'

const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
const audit = spawnSync(command, ['audit', '--prod', '--json'], {
  encoding: 'utf8',
  shell: process.platform === 'win32',
})

let report
try {
  const jsonStart = audit.stdout.indexOf('{')
  if (jsonStart < 0)
    throw new Error('Relatório JSON ausente')

  report = JSON.parse(audit.stdout.slice(jsonStart))
}
catch {
  console.error('Não foi possível interpretar o relatório de auditoria de dependências.')
  process.exit(1)
}

const acceptedExceptions = new Map([
  [
    'GHSA-vfj7-8cjw-p6xm',
    'braces é usado apenas por ferramentas de build; a imagem final contém somente .output.',
  ],
  ...[
    'GHSA-25mm-r35j-6hgm', 'GHSA-mhqm-9wj8-w7r4', 'GHSA-jmj2-9c5q-vw73', 'GHSA-hqgx-p3r3-2cfg',
    'GHSA-gvrf-jx37-rjv5', 'GHSA-6wwr-g865-f46r', 'GHSA-4pf9-5fpx-xmr6', 'GHSA-3wwj-8j6r-q339',
    'GHSA-98v3-7xjr-fg83', 'GHSA-wpwg-r92p-fjjh', 'GHSA-rgjp-p5j7-w36x', 'GHSA-qv2w-fc3h-pm27',
    'GHSA-p96f-8xj2-g85p', 'GHSA-mpg7-vg3p-wc3m', 'GHSA-ffhw-4r4q-5cwv', 'GHSA-7c32-79xj-j3jp',
    'GHSA-72fp-85cc-g945', 'GHSA-ph3c-p786-j4rp', 'GHSA-xm6h-2993-3ch9', 'GHSA-9hmx-4f52-v64x',
    'GHSA-5qxq-cgm8-6j7r', 'GHSA-343g-5v7x-x325', 'GHSA-9239-v992-p74f',
  ].map(id => [
    id,
    'tar é usado apenas no build (nitropack > @vercel/nft > @mapbox/node-pre-gyp, rastreio de arquivos); a imagem final contém somente .output, sem tar. A correção exige tar 8 (versão maior), revisada em 2026-12-22.',
  ]),
  [
    'GHSA-86w9-cpqp-85rv',
    'node-forge é usado para ler o A1 e assinar XML, não para verificar assinaturas PKCS#1 v1.5 não confiáveis.',
  ],
])

const findings = Object.values(report.advisories ?? {})
const unexpected = findings.filter(item => !acceptedExceptions.has(item.github_advisory_id))

if (unexpected.length) {
  console.error('Foram encontradas vulnerabilidades sem exceção aprovada:')
  for (const finding of unexpected)
    console.error(`- ${finding.github_advisory_id ?? finding.id}: ${finding.module_name} (${finding.severity})`)

  process.exit(1)
}

for (const finding of findings)
  console.warn(`Exceção revisada: ${finding.github_advisory_id} — ${acceptedExceptions.get(finding.github_advisory_id)}`)

console.log('Auditoria de dependências aprovada: nenhuma vulnerabilidade não revisada foi encontrada.')
