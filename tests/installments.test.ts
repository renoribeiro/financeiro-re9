import { addMonthsClamped, buildInstallmentPlan, installmentCountError } from '../utils/installments'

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

function throws(fn: () => unknown) {
  try {
    fn()

    return false
  }
  catch {
    return true
  }
}

const sumCents = (lines: { amount: number }[]) => lines.reduce((acc, l) => acc + Math.round(l.amount * 100), 0)

// Vencimentos
assert('31/01 + 1 mês = 28/02 (ano comum)', addMonthsClamped('2027-01-31', 1) === '2027-02-28')
assert('31/01 + 1 mês = 29/02 (bissexto)', addMonthsClamped('2028-01-31', 1) === '2028-02-29')
assert('31/01 + 2 meses = 31/03', addMonthsClamped('2027-01-31', 2) === '2027-03-31')
assert('30/11 + 3 meses atravessa o ano', addMonthsClamped('2026-11-30', 3) === '2027-02-28')
assert('15/12 + 1 mês = 15/01', addMonthsClamped('2026-12-15', 1) === '2027-01-15')
assert('0 meses mantém a data', addMonthsClamped('2026-12-22', 0) === '2026-12-22')
assert('data inválida é recusada', throws(() => addMonthsClamped('22/12/2026', 1)))

// Quantidade
assert('2 parcelas é válido', installmentCountError(2) === '')
assert('120 parcelas é válido', installmentCountError(120) === '')
assert('1 parcela é recusado', installmentCountError(1) !== '')
assert('0 parcelas é recusado', installmentCountError(0) !== '')
assert('121 parcelas é recusado', installmentCountError(121) !== '')
assert('1,5 parcela é recusado', installmentCountError(1.5) !== '')
assert('vazio é recusado', installmentCountError('') !== '')

// Valor total dividido
for (const count of [2, 3, 7, 12]) {
  const plan = buildInstallmentPlan(3000, 'total', count, '2027-01-31')

  assert(`total R$ 3.000 em ${count}x soma exatamente R$ 3.000`, sumCents(plan) === 300000)
  assert(`total em ${count}x gera ${count} parcelas`, plan.length === count)
}
const hundred = buildInstallmentPlan(100, 'total', 3, '2027-01-10')

assert('R$ 100 em 3x: 33,33 + 33,33 + 33,34', hundred.map(l => l.amount).join('|') === '33.33|33.33|33.34')
assert('R$ 100 em 3x soma R$ 100,00', sumCents(hundred) === 10000)

const seven = buildInstallmentPlan(1000, 'total', 7, '2027-01-10')

assert('R$ 1.000 em 7x soma R$ 1.000,00', sumCents(seven) === 100000)
assert('R$ 1.000 em 7x: resto na última', seven[6].amount === 142.9 && seven[0].amount === 142.85)
assert('centavos quebrados: R$ 0,10 em 3x soma R$ 0,10', sumCents(buildInstallmentPlan(0.1, 'total', 3, '2027-01-10')) === 10)
assert('total menor que 1 centavo por parcela é recusado', throws(() => buildInstallmentPlan(0.01, 'total', 2, '2027-01-10')))

// Valor de cada parcela
const each = buildInstallmentPlan(1000, 'each', 3, '2027-01-31')

assert('R$ 1.000 cada em 3x soma R$ 3.000', sumCents(each) === 300000)
assert('cada parcela tem o valor digitado', each.every(l => l.amount === 1000))
assert('vencimentos: 31/01, 28/02, 31/03', each.map(l => l.dueDate).join('|') === '2027-01-31|2027-02-28|2027-03-31')
assert('numeração 1..3', each.map(l => l.number).join('|') === '1|2|3')

// Entradas inválidas
assert('modo não escolhido é recusado', throws(() => buildInstallmentPlan(100, '' as never, 3, '2027-01-10')))
assert('valor zero é recusado', throws(() => buildInstallmentPlan(0, 'total', 3, '2027-01-10')))
assert('valor negativo é recusado', throws(() => buildInstallmentPlan(-5, 'each', 3, '2027-01-10')))
assert('quantidade inválida é recusada', throws(() => buildInstallmentPlan(100, 'total', 1, '2027-01-10')))

console.log(`\nParcelamento: ${passed} passaram, ${failed} falharam.`)
if (failed > 0)
  process.exit(1)
