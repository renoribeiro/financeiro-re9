import assert from 'node:assert/strict'
import { pendingCommissionBalance } from '../utils/commissionMetrics'
import type { CommissionInstallment, Receivable } from '../types/finance'

const installments = [
  { id: 'partial', receivableId: 'partial', status: 'pending', amount: 100 },
  { id: 'cancelled', receivableId: 'cancelled', status: 'pending', amount: 19692 },
  { id: 'received', receivableId: 'received', status: 'pending', amount: 80 },
  { id: 'stale', receivableId: 'open', status: 'received', amount: 45 },
  { id: 'unlinked', status: 'overdue', amount: 10.15 },
  { id: 'missing', receivableId: 'missing', status: 'pending', amount: 20.25 },
  { id: 'historical', status: 'received', amount: 500 },
  { id: 'duplicate', receivableId: 'partial', status: 'pending', amount: 100 },
] as CommissionInstallment[]

const receivables = [
  { id: 'partial', status: 'partial', amount: 100, receivedAmount: 35 },
  { id: 'cancelled', status: 'cancelled', amount: 19692, receivedAmount: 0 },
  { id: 'received', status: 'received', amount: 80, receivedAmount: 80 },
  { id: 'open', status: 'open', amount: 45, receivedAmount: 0 },
] as Receivable[]

assert.equal(pendingCommissionBalance(installments, receivables), 140.4, 'baixas parciais, cancelamentos, status desatualizado e vínculos repetidos não inflam o saldo')
assert.equal(pendingCommissionBalance([], receivables), 0, 'comissões sem parcelas não geram recebimento presumido')
assert.equal(pendingCommissionBalance(installments.slice(1, 3), receivables), 0, 'contas canceladas e quitadas não são pendência')
assert.equal(pendingCommissionBalance([installments[0]], [{ ...receivables[0], receivedAmount: 120 }]), 0, 'saldo não pode ser negativo')
console.log('Commission metrics: 4 verificações passaram.')
