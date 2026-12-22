// ============================================================================
// Apoio aos campos de dinheiro (G-08, versão segura): os campos continuam os
// mesmos (type="number"), mas mostram o valor formatado para conferência e a
// roda do mouse deixa de alterar o número sem querer.
// ============================================================================

import { formatBRL } from './format'

/** Texto de conferência mostrado embaixo do campo: "= R$ 1.250.000,00". */
export function moneyHint(value: unknown): string {
  if (value === null || value === undefined || String(value).trim() === '')
    return ''
  const n = Number(value)
  if (!Number.isFinite(n))
    return ''

  return `= ${formatBRL(n)}`
}

/**
 * Use em `@wheel` de um campo numérico: tira o foco do campo antes de o
 * navegador aplicar a rolagem ao número. A página continua rolando normalmente.
 */
export function blurOnWheel(event: Event): void {
  const target = event.target as HTMLElement | null

  if (target && target === document.activeElement)
    target.blur()
}
