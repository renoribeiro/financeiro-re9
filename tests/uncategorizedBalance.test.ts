import { strict as assert } from 'node:assert'
import { uncategorizedBalance } from '../utils/uncategorizedBalance'
import { transactionEffect, transactionExpense, transactionIncome } from '../utils/financeLedger'

const transactions = [
  { category: 'known', income: 100, expense: 0 },
  { category: null, income: 0, expense: 750 },
  { category: 'missing', income: 25, expense: 0 },
]

assert.deepEqual(uncategorizedBalance(transactions, new Set(['known']), t => t.category, t => t.income, t => t.expense), { income: 25, expense: 750 })

const ledger = [
  { category: null, type: 'expense' as const, amount: 750, isReversal: false },
  { category: null, type: 'expense' as const, amount: 150, isReversal: true },
  { category: 'deleted', type: 'income' as const, amount: 90, isReversal: false },
  { category: 'deleted', type: 'income' as const, amount: 30, isReversal: true },
  { category: 'known', type: 'income' as const, amount: 1000, isReversal: false },
]

const totals = uncategorizedBalance(ledger, new Set(['known']), t => t.category, transactionIncome, transactionExpense)

assert.deepEqual(totals, { income: 60, expense: 600 })
assert.equal(1000 + totals.income - totals.expense, ledger.reduce((sum, t) => sum + transactionEffect(t), 0), 'balancete e caixa fecham mesmo com estornos e categorias ausentes')
assert.deepEqual(uncategorizedBalance<string>([], new Set(), t => t, () => 0, () => 0), { income: 0, expense: 0 })
console.log('Uncategorized balance: passou.')
