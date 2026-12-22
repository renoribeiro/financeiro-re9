import { isReceivablePending, receivableOutstanding } from './financeLedger'
import type { CommissionInstallment, Receivable } from '@/types/finance'

/** Contas vinculadas prevalecem sobre o status histórico da parcela. */
export function pendingCommissionBalance(
  installments: CommissionInstallment[],
  receivables: Receivable[],
): number {
  const byId = new Map(receivables.map(receivable => [receivable.id, receivable]))
  const counted = new Set<string>()

  const cents = installments.reduce((sum, installment) => {
    const receivable = installment.receivableId ? byId.get(installment.receivableId) : undefined
    if (receivable) {
      if (counted.has(receivable.id))
        return sum
      counted.add(receivable.id)

      return sum + (isReceivablePending(receivable) ? Math.round(receivableOutstanding(receivable) * 100) : 0)
    }

    return sum + (['pending', 'overdue'].includes(installment.status) ? Math.round(installment.amount * 100) : 0)
  }, 0)

  return cents / 100
}
