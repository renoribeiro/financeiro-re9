/**
 * Leitura de números e datas vindos de arquivos CSV (importador).
 *
 * Funções puras, sem efeitos: a prévia e a gravação usam exatamente o mesmo
 * resultado, então o que se vê na prévia é o que se grava. Nada aqui usa
 * `new Date(texto)`, que interpreta aaaa-mm-dd em UTC e desloca o dia.
 */

export type ImportNumberFormat = 'auto' | 'br' | 'us'

export type ImportParseResult<T> = { ok: true; value: T } | { ok: false; error: string }

export const IMPORT_NUMBER_FORMAT_OPTIONS: { title: string; value: ImportNumberFormat }[] = [
  { title: 'Automático', value: 'auto' },
  { title: '1.234,56 (brasileiro)', value: 'br' },
  { title: '1,234.56 (americano)', value: 'us' },
]

export const IMPORT_DATE_HINT = 'Datas aceitas: dd/mm/aaaa, dd-mm-aaaa, aaaa-mm-dd e dd/mm/aa. '
  + 'Ano com 2 dígitos: 00 a 69 vira 2000 a 2069; 70 a 99 vira 1970 a 1999.'

const fail = <T>(error: string): ImportParseResult<T> => ({ ok: false, error })

/** Parte inteira com separador de milhar: 1 a 3 dígitos e grupos de exatamente 3. */
function groupedInteger(intPart: string, thousands: '.' | ','): boolean {
  if (!intPart.includes(thousands))
    return /^\d+$/.test(intPart)
  const groups = intPart.split(thousands)

  return /^\d{1,3}$/.test(groups[0]) && groups.slice(1).every(g => /^\d{3}$/.test(g))
}

/** Converte "parte inteira + separadores" para número, com o separador decimal informado. */
function withSeparators(body: string, decimal: '.' | ','): number | null {
  const thousands = decimal === ',' ? '.' : ','
  const parts = body.split(decimal)
  if (parts.length > 2)
    return null
  const [intPart, decPart] = parts
  if (!intPart || !groupedInteger(intPart, thousands))
    return null
  if (decPart !== undefined && !/^\d+$/.test(decPart))
    return null
  const plain = intPart.split(thousands).join('') + (decPart !== undefined ? `.${decPart}` : '')

  return Number(plain)
}

/**
 * Lê um valor numérico do arquivo.
 *
 * Aceita "R$", espaços, sinal "-" no início e parênteses como negativo.
 * - `br`: ponto é milhar, vírgula é decimal (1.234,56).
 * - `us`: vírgula é milhar, ponto é decimal (1,234.56).
 * - `auto`: com ponto e vírgula juntos, o último é o decimal; com um só
 *   separador seguido de 1 ou 2 dígitos, é decimal; seguido de exatamente
 *   3 dígitos (1.234 / 1,234) é ambíguo e a linha é recusada.
 */
export function parseImportNumber(raw: string, format: ImportNumberFormat): ImportParseResult<number> {
  let text = String(raw ?? '').replace(/\s/g, '')
  if (!text)
    return fail('valor vazio')
  const original = String(raw).trim()
  let negative = false
  if (/^\(.*\)$/.test(text)) {
    negative = true
    text = text.slice(1, -1)
  }
  if (text.startsWith('-')) {
    if (negative)
      return fail(`"${original}" não é um número válido`)
    negative = true
    text = text.slice(1)
  }
  text = text.replace(/^R\$/i, '')
  if (text.startsWith('-') && !negative) {
    negative = true
    text = text.slice(1)
  }
  if (!/^\d[\d.,]*$/.test(text) || /[.,]$/.test(text))
    return fail(`"${original}" não é um número válido`)

  let value: number | null = null
  if (format === 'br') {
    value = withSeparators(text, ',')
    if (value === null)
      return fail(`"${original}" não está no formato brasileiro (1.234,56)`)
  }
  else if (format === 'us') {
    value = withSeparators(text, '.')
    if (value === null)
      return fail(`"${original}" não está no formato americano (1,234.56)`)
  }
  else {
    const lastDot = text.lastIndexOf('.')
    const lastComma = text.lastIndexOf(',')
    if (lastDot === -1 && lastComma === -1) {
      value = Number(text)
    }
    else if (lastDot !== -1 && lastComma !== -1) {
      value = withSeparators(text, lastDot > lastComma ? '.' : ',')
    }
    else {
      const sep = lastDot !== -1 ? '.' : ','
      const count = text.split(sep).length - 1
      if (count > 1) {
        // Vários do mesmo tipo (1.234.567): só podem ser separadores de milhar.
        value = groupedInteger(text, sep) ? Number(text.split(sep).join('')) : null
      }
      else {
        const decimals = text.length - text.indexOf(sep) - 1
        if (decimals === 3) {
          return fail(`"${original}" é ambíguo (pode ser milhar ou casas decimais). `
            + 'Escolha o "Formato dos números" no passo de mapeamento.')
        }
        if (decimals === 1 || decimals === 2)
          value = Number(text.replace(sep, '.'))
      }
    }
    if (value === null)
      return fail(`"${original}" não é um número válido. Escolha o "Formato dos números" no passo de mapeamento.`)
  }

  if (!Number.isFinite(value))
    return fail(`"${original}" não é um número válido`)

  return { ok: true, value: negative && value !== 0 ? -value : value }
}

const isLeapYear = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0

export function daysInMonth(year: number, month: number): number {
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const BR_SLASH_4 = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/
const BR_SLASH_2 = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/
const BR_DASH_4 = /^(\d{1,2})-(\d{1,2})-(\d{4})$/

/**
 * Lê uma data do arquivo e devolve aaaa-mm-dd, montada só com texto.
 * Formatos: aaaa-mm-dd, dd/mm/aaaa, dd/mm/aa, dd-mm-aaaa. Ano com 2 dígitos:
 * 00–69 → 2000–2069, 70–99 → 1970–1999. Datas inexistentes são recusadas.
 */
export function parseImportDate(raw: string): ImportParseResult<string> {
  const text = String(raw ?? '').trim()
  if (!text)
    return fail('data vazia')

  let year: number
  let month: number
  let day: number
  const iso = ISO_DATE.exec(text)
  const br4 = BR_SLASH_4.exec(text) ?? BR_DASH_4.exec(text)
  const br2 = BR_SLASH_2.exec(text)
  if (iso) {
    year = Number(iso[1])
    month = Number(iso[2])
    day = Number(iso[3])
  }
  else if (br4) {
    day = Number(br4[1])
    month = Number(br4[2])
    year = Number(br4[3])
  }
  else if (br2) {
    day = Number(br2[1])
    month = Number(br2[2])

    const yy = Number(br2[3])

    year = yy <= 69 ? 2000 + yy : 1900 + yy
  }
  else {
    return fail(`"${text}" não é uma data reconhecida (use dd/mm/aaaa, dd-mm-aaaa, aaaa-mm-dd ou dd/mm/aa)`)
  }

  if (year < 1900 || year > 2199)
    return fail(`"${text}": ano ${year} fora do intervalo aceito`)
  if (month < 1 || month > 12)
    return fail(`"${text}": mês ${month} não existe`)
  if (day < 1 || day > daysInMonth(year, month))
    return fail(`"${text}": o dia ${day} não existe em ${String(month).padStart(2, '0')}/${year}`)

  return { ok: true, value: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` }
}
