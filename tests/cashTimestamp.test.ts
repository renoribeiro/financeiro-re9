import { cashTimestamp } from '../utils/format'

let passed = 0
let failed = 0

function assert(name: string, condition: boolean) {
  if (condition) {
    passed++
  }
  else {
    failed++
    console.error(`  ✗ ${name}`)
  }
}

// O servidor grava o dia do caixa com `momento::date` em UTC. Qualquer que
// seja o fuso do navegador (−11 a +11), o dia em UTC precisa ser o escolhido.
for (const day of ['2026-12-22', '2026-12-31', '2027-01-01', '2028-02-29', '2026-03-01']) {
  const sent = cashTimestamp(day)

  assert(`${day}: dia em UTC é o mesmo dia escolhido (${sent})`, sent.slice(0, 10) === day)
}

assert('sem argumento usa o dia local de hoje', (() => {
  const d = new Date()
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

  return cashTimestamp().slice(0, 10) === local
})())

assert('aceita um valor com hora e usa só o dia', cashTimestamp('2026-12-22T23:59').slice(0, 10) === '2026-12-22')
assert('data inválida é recusada', (() => {
  try {
    cashTimestamp('22/12/2026')

    return false
  }
  catch {
    return true
  }
})())

console.log(`\nData da baixa (fuso ${Intl.DateTimeFormat().resolvedOptions().timeZone}): ${passed} passaram, ${failed} falharam.`)
if (failed > 0)
  process.exit(1)
