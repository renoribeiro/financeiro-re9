import type { ImportNumberFormat } from '../utils/importParsing'
import { parseImportDate, parseImportNumber } from '../utils/importParsing'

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

const num = (raw: string, format: ImportNumberFormat = 'auto') => {
  const r = parseImportNumber(raw, format)

  return r.ok ? r.value : null
}

const numError = (raw: string, format: ImportNumberFormat = 'auto') => {
  const r = parseImportNumber(raw, format)

  return r.ok ? '' : r.error
}

const date = (raw: string) => {
  const r = parseImportDate(raw)

  return r.ok ? r.value : null
}

// Números — automático
assert('1234.56 = 1234,56', num('1234.56') === 1234.56)
assert('1.234,56 = 1234,56', num('1.234,56') === 1234.56)
assert('1,234.56 = 1234,56', num('1,234.56') === 1234.56)
assert('1234 = 1234', num('1234') === 1234)
assert('R$ 1.234,56 = 1234,56', num('R$ 1.234,56') === 1234.56)
assert('-1.234,56 = -1234,56', num('-1.234,56') === -1234.56)
assert('(1.234,56) = -1234,56', num('(1.234,56)') === -1234.56)
assert('R$ -1.234,56 = -1234,56', num('R$ -1.234,56') === -1234.56)
assert('-R$ 1.234,56 = -1234,56', num('-R$ 1.234,56') === -1234.56)
assert('1234,5 = 1234,5', num('1234,5') === 1234.5)
assert('0,99 = 0,99', num('0,99') === 0.99)
assert('1.234.567,89 = 1234567,89', num('1.234.567,89') === 1234567.89)
assert('1,234,567.89 = 1234567,89', num('1,234,567.89') === 1234567.89)
assert('1.234.567 = 1234567 (vários pontos só podem ser milhar)', num('1.234.567') === 1234567)
assert('espaço como no Excel: "1 234,56" é aceito', num('1 234,56') === 1234.56)

// Ambíguos e inválidos no automático
assert('1.234 ambíguo é recusado no automático', num('1.234') === null)
assert('1,234 ambíguo é recusado no automático', num('1,234') === null)
assert('mensagem do ambíguo pede para escolher o formato', numError('1.234').includes('Formato dos números'))
assert('1234.5678 é recusado no automático', num('1234.5678') === null)
assert('1.23.4 é recusado', num('1.23.4') === null)
assert('12,34.5 (agrupamento errado) é recusado', num('12,34.5') === null)
assert('abc é recusado', num('abc') === null)
assert('vazio é recusado', num('') === null)
assert('1e5 é recusado', num('1e5') === null)
assert('"1." é recusado', num('1.') === null)
assert('--5 é recusado', num('--5') === null)

// Formato explícito
assert('1.234 brasileiro = 1234', num('1.234', 'br') === 1234)
assert('1.234 americano = 1,234', num('1.234', 'us') === 1.234)
assert('1,234 brasileiro = 1,234', num('1,234', 'br') === 1.234)
assert('1,234 americano = 1234', num('1,234', 'us') === 1234)
assert('1.234,56 brasileiro = 1234,56', num('1.234,56', 'br') === 1234.56)
assert('1,234.56 americano = 1234,56', num('1,234.56', 'us') === 1234.56)
assert('1234.56 no brasileiro é recusado (nunca vira 123456)', num('1234.56', 'br') === null)
assert('1.234,56 no americano é recusado', num('1.234,56', 'us') === null)
assert('1234 brasileiro = 1234', num('1234', 'br') === 1234)
assert('R$ 1.234,56 brasileiro', num('R$ 1.234,56', 'br') === 1234.56)

// Datas
assert('aaaa-mm-dd', date('2026-10-05') === '2026-10-05')
assert('dd/mm/aaaa', date('05/10/2026') === '2026-10-05')
assert('dd-mm-aaaa', date('05-10-2026') === '2026-10-05')
assert('dd/mm/aa (26 → 2026)', date('05/10/26') === '2026-10-05')
assert('dd/mm/aa (69 → 2069)', date('01/01/69') === '2069-01-01')
assert('dd/mm/aa (70 → 1970)', date('01/01/70') === '1970-01-01')
assert('dd/mm/aa (00 → 2000)', date('29/02/00') === '2000-02-29')
assert('d/m/aaaa com 1 dígito', date('5/1/2027') === '2027-01-05')
assert('29/02/2028 (bissexto) é válido', date('29/02/2028') === '2028-02-29')
assert('29/02/2027 é recusado', date('29/02/2027') === null)
assert('29/02/2100 (não bissexto) é recusado', date('29/02/2100') === null)
assert('31/12/2026 é válido', date('31/12/2026') === '2026-12-31')
assert('31/04/2026 é recusado', date('31/04/2026') === null)
assert('2026-02-30 é recusado', date('2026-02-30') === null)
assert('mês 13 é recusado', date('01/13/2026') === null)
assert('dia 0 é recusado', date('00/10/2026') === null)
assert('com hora é recusado', date('10/5/26 14:00') === null)
assert('aaaa/mm/dd é recusado', date('2026/10/05') === null)
assert('"Oct 5" é recusado', date('Oct 5') === null)
assert('vazio é recusado', date('') === null)
assert('espaços nas pontas são ignorados', date(' 05/10/2026 ') === '2026-10-05')

console.log(`\nImportador (números e datas): ${passed} passaram, ${failed} falharam.`)
if (failed > 0)
  process.exit(1)
