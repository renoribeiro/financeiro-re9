/**
 * Cálculo das parcelas de uma conta parcelada (F-01).
 *
 * Funções puras, sem efeitos: a tela usa para a prévia e a gravação usa
 * exatamente o mesmo resultado, então o que se vê é o que se grava.
 */

export type InstallmentValueMode = 'total' | 'each'

export interface InstallmentLine {
  number: number
  dueDate: string
  amount: number
}

export const INSTALLMENT_MIN = 2
export const INSTALLMENT_MAX = 120

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * Soma meses a uma data aaaa-mm-dd sem pular de mês: um vencimento no dia 31
 * cai no último dia dos meses mais curtos (31/01 → 28 ou 29/02 → 31/03).
 */
export function addMonthsClamped(isoDate: string, months: number): string {
  const match = ISO_DATE.exec(isoDate)
  if (!match)
    throw new Error('Data de vencimento inválida.')
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const totalMonths = year * 12 + month + months
  const targetYear = Math.floor(totalMonths / 12)
  const targetMonth = totalMonths - targetYear * 12
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate()
  const targetDay = Math.min(day, lastDay)

  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`
}

/** Mensagem de erro para a quantidade de parcelas, ou '' se for válida. */
export function installmentCountError(count: unknown): string {
  const n = Number(count)
  if (!Number.isInteger(n) || n < INSTALLMENT_MIN || n > INSTALLMENT_MAX)
    return `Informe um número inteiro de ${INSTALLMENT_MIN} a ${INSTALLMENT_MAX} parcelas.`

  return ''
}

/**
 * Monta as parcelas.
 * - mode 'total': o valor digitado é o TOTAL; divide em centavos e o resto
 *   (centavos que sobram) vai para a última parcela.
 * - mode 'each': o valor digitado é o de CADA parcela.
 */
export function buildInstallmentPlan(
  value: number,
  mode: InstallmentValueMode,
  count: number,
  firstDueDate: string,
): InstallmentLine[] {
  const countError = installmentCountError(count)
  if (countError)
    throw new Error(countError)
  const cents = Math.round(Number(value) * 100)
  if (!Number.isFinite(cents) || cents <= 0)
    throw new Error('Informe um valor maior que zero.')
  if (mode !== 'total' && mode !== 'each')
    throw new Error('Escolha se o valor é o total ou o de cada parcela.')
  if (mode === 'total' && cents < count)
    throw new Error('O total é pequeno demais para dividir nesse número de parcelas.')

  const base = mode === 'total' ? Math.floor(cents / count) : cents
  const lastExtra = mode === 'total' ? cents - base * count : 0

  return Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    dueDate: addMonthsClamped(firstDueDate, index),
    amount: (base + (index === count - 1 ? lastExtra : 0)) / 100,
  }))
}
