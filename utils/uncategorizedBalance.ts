export function uncategorizedBalance<T>(
  transactions: T[],
  knownIds: Set<string>,
  categoryOf: (transaction: T) => string | null | undefined,
  incomeOf: (transaction: T) => number,
  expenseOf: (transaction: T) => number,
) {
  return transactions.reduce((totals, transaction) => {
    const category = categoryOf(transaction)
    if (!category || !knownIds.has(category)) {
      totals.income += incomeOf(transaction)
      totals.expense += expenseOf(transaction)
    }

    return totals
  }, { income: 0, expense: 0 })
}
