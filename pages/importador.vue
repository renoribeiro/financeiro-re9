<script setup lang="ts">
import { useFinanceStore } from '@/stores/finance'
import { useAppStore } from '@/stores/app'
import type { ImportNumberFormat } from '@/utils/importParsing'
import { IMPORT_DATE_HINT, IMPORT_NUMBER_FORMAT_OPTIONS, parseImportDate, parseImportNumber } from '@/utils/importParsing'

const finance = useFinanceStore()
const app = useAppStore()

useHead({ title: 'Importador inteligente' })

const step = ref(1)

// ---- Definição de campos por módulo ----------------------------------------
interface FieldDef { value: string; title: string; required?: boolean; type?: 'text' | 'number' | 'date' | 'document' | 'cpf' }

const moduleFields: Record<string, FieldDef[]> = {
  suppliers: [
    { value: 'legalName', title: 'Razão social / Nome', required: true },
    { value: 'tradeName', title: 'Nome fantasia' },
    { value: 'documentNumber', title: 'Documento (CPF/CNPJ)', required: true, type: 'document' },
    { value: 'email', title: 'E-mail' },
    { value: 'phone', title: 'Telefone' },
    { value: 'pix', title: 'Chave PIX' },
  ],
  employees: [
    { value: 'fullName', title: 'Nome completo', required: true },
    { value: 'cpf', title: 'CPF', required: true, type: 'cpf' },
    { value: 'email', title: 'E-mail' },
    { value: 'phone', title: 'Telefone' },
    { value: 'baseSalary', title: 'Salário base', type: 'number' },
  ],
  payables: [
    { value: 'description', title: 'Descrição', required: true },
    { value: 'amount', title: 'Valor', required: true, type: 'number' },
    { value: 'dueDate', title: 'Vencimento', required: true, type: 'date' },
    { value: 'supplierName', title: 'Fornecedor (nome)' },
  ],
  receivables: [
    { value: 'description', title: 'Descrição', required: true },
    { value: 'clientName', title: 'Cliente' },
    { value: 'amount', title: 'Valor', required: true, type: 'number' },
    { value: 'dueDate', title: 'Vencimento', required: true, type: 'date' },
  ],
  sales: [
    { value: 'developmentName', title: 'Empreendimento (nome)' },
    { value: 'buyerName', title: 'Comprador', required: true },
    { value: 'saleValue', title: 'Valor da venda', required: true, type: 'number' },
    { value: 'brokerName', title: 'Corretor (nome)' },
    { value: 'saleDate', title: 'Data da venda', required: true, type: 'date' },
  ],
}

const moduleOptions = [
  { title: 'Fornecedores', value: 'suppliers' },
  { title: 'Colaboradores', value: 'employees' },
  { title: 'Contas a pagar', value: 'payables' },
  { title: 'Contas a receber', value: 'receivables' },
  { title: 'Vendas', value: 'sales' },
]

const targetModule = ref('suppliers')

const fieldOptions = computed(() => [
  { title: '— Ignorar —', value: '' },
  ...moduleFields[targetModule.value].map(f => ({ title: f.required ? `${f.title} *` : f.title, value: f.value })),
])

const moduleLabel = computed(() => moduleOptions.find(m => m.value === targetModule.value)?.title ?? '')

// ---- Estado do arquivo / parsing -------------------------------------------
const file = ref<File | File[] | null>(null)
const headers = ref<string[]>([])

/** Registro do arquivo com o número da linha dele no arquivo (cabeçalho = linha 1). */
interface FileRow { line: number; cells: string[] }
const rows = ref<FileRow[]>([])
const parseError = ref<string | null>(null)

/** Parser CSV mínimo com suporte a aspas e detecção de delimitador (; ou ,). */
function parseCSV(text: string): { headers: string[]; rows: FileRow[] } {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const firstLine = clean.slice(0, !clean.includes('\n') ? clean.length : clean.indexOf('\n'))
  const delim = (firstLine.split(';').length > firstLine.split(',').length) ? ';' : ','
  const out: string[][] = []
  let field = ''
  let record: string[] = []
  let inQuotes = false

  const pushField = () => {
    record.push(field)
    field = ''
  }

  const pushRecord = () => {
    record.push(field)
    out.push(record)
    record = []
    field = ''
  }

  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]
    if (inQuotes) {
      if (c === '"' && clean[i + 1] === '"') {
        field += '"'
        i++
      }
      else if (c === '"') {
        inQuotes = false
      }
      else {
        field += c
      }
    }
    else if (c === '"') {
      inQuotes = true
    }
    else if (c === delim) {
      pushField()
    }
    else if (c === '\n') {
      pushRecord()
    }
    else {
      field += c
    }
  }
  if (field.length || record.length)
    pushRecord()

  // Número da linha = posição do registro no arquivo (contando linhas em branco),
  // igual ao número da linha que a planilha mostra.
  const nonEmpty: FileRow[] = out
    .map((cells, i) => ({ line: i + 1, cells }))
    .filter(r => r.cells.some(c => c.trim() !== ''))

  const hdr = (nonEmpty.shift()?.cells ?? []).map(h => h.trim())

  return { headers: hdr, rows: nonEmpty }
}

// mapeamento coluna(index) -> campo do sistema
const mapping = ref<{ column: string; index: number; field: string }[]>([])

/**
 * Auto-mapeia por similaridade do nome da coluna com os campos (o passo que
 *  a Claude API fará de forma inteligente quando conectada — ver docs).
 */
function autoMap() {
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036F]/g, '').replace(/[^a-z0-9]/g, '')
  const fields = moduleFields[targetModule.value]

  const synonyms: Record<string, string[]> = {
    legalName: ['razaosocial', 'nome', 'razao', 'fornecedor', 'name'],
    tradeName: ['nomefantasia', 'fantasia'],
    documentNumber: ['documento', 'cnpj', 'cpf', 'cpfcnpj', 'doc'],
    cpf: ['cpf', 'documento'],
    fullName: ['nome', 'nomecompleto', 'colaborador', 'name'],
    email: ['email', 'mail'],
    phone: ['telefone', 'fone', 'celular', 'whatsapp'],
    pix: ['pix', 'chavepix'],
    baseSalary: ['salario', 'salariobase', 'valor'],
    description: ['descricao', 'historico', 'descr'],
    amount: ['valor', 'total', 'montante'],
    saleValue: ['valor', 'vgv', 'valordavenda'],
    dueDate: ['vencimento', 'datavencimento', 'data'],
    saleDate: ['data', 'datavenda'],
    clientName: ['cliente', 'tomador'],
    supplierName: ['fornecedor'],
    developmentName: ['empreendimento', 'imovel'],
    brokerName: ['corretor'],
    buyerName: ['comprador', 'cliente'],
  }

  mapping.value = headers.value.map((h, index) => {
    const nh = norm(h)
    const match = fields.find(f => norm(f.title) === nh || (synonyms[f.value] ?? []).some(s => nh.includes(s)))

    return { column: h, index, field: match?.value ?? '' }
  })
}

/**
 * Cada arquivo lido ganha um número novo. O auto-mapeamento roda só uma vez
 * por arquivo + módulo, então voltar ao passo 2 não apaga o mapeamento manual.
 */
const fileToken = ref(0)
const autoMappedKey = ref('')

function ensureMapping() {
  const key = `${fileToken.value}|${targetModule.value}`
  if (autoMappedKey.value === key)
    return
  autoMap()
  autoMappedKey.value = key
}

function onFileChange() {
  parseError.value = null
  headers.value = []
  rows.value = []
  fileToken.value++

  const f = Array.isArray(file.value) ? file.value[0] : file.value
  if (!f)
    return
  const reader = new FileReader()

  reader.onload = () => {
    try {
      const parsed = parseCSV(String(reader.result ?? ''))
      if (!parsed.headers.length)
        throw new Error('Arquivo vazio ou sem cabeçalho.')
      headers.value = parsed.headers
      rows.value = parsed.rows
    }
    catch (e) {
      parseError.value = (e as Error).message
    }
  }
  reader.onerror = () => {
    parseError.value = 'Falha ao ler o arquivo.'
  }
  reader.readAsText(f, 'utf-8')
}

watch(step, () => {
  if (step.value === 2)
    ensureMapping()
})
watch(targetModule, () => {
  if (step.value === 2)
    ensureMapping()
})

/** Campos do sistema escolhidos para mais de uma coluna (bloqueia o avanço). */
const duplicateFields = computed(() => {
  const count = new Map<string, number>()

  mapping.value.forEach(m => {
    if (m.field)
      count.set(m.field, (count.get(m.field) ?? 0) + 1)
  })

  return moduleFields[targetModule.value]
    .filter(f => (count.get(f.value) ?? 0) > 1)
    .map(f => f.title)
})

// ---- Validação --------------------------------------------------------------
const numberFormat = ref<ImportNumberFormat>('auto')

/** Valor já convertido, exatamente como vai para a gravação. */
type ParsedValue = string | number

interface RowResult {

  /** Linha do registro no arquivo (cabeçalho = linha 1). */
  line: number
  data: Record<string, string>
  parsed: Record<string, ParsedValue>
  errors: string[]

  /** Campos com erro nesta linha (para destacar a célula na prévia). */
  badFields: string[]
}

const validated = computed<RowResult[]>(() => {
  const fields = moduleFields[targetModule.value]
  const active = mapping.value.filter(m => m.field)

  return rows.value.map(r => {
    const data: Record<string, string> = {}
    const parsed: Record<string, ParsedValue> = {}

    active.forEach(mp => {
      data[mp.field] = (r.cells[mp.index] ?? '').trim()
    })

    const errors: string[] = []
    const badFields: string[] = []

    const reject = (f: FieldDef, message: string) => {
      errors.push(message)
      badFields.push(f.value)
    }

    fields.forEach(f => {
      const v = data[f.value] ?? ''
      if (f.required && !v) {
        reject(f, `${f.title} obrigatório`)

        return
      }
      if (!v)
        return
      if (f.type === 'number') {
        const n = parseImportNumber(v, numberFormat.value)
        if (n.ok)
          parsed[f.value] = n.value
        else
          reject(f, `${f.title}: ${n.error}`)

        return
      }
      if (f.type === 'date') {
        const d = parseImportDate(v)
        if (d.ok)
          parsed[f.value] = d.value
        else
          reject(f, `${f.title}: ${d.error}`)

        return
      }
      parsed[f.value] = f.type === 'document' || f.type === 'cpf' ? v.replace(/\D/g, '') : v
      if (f.type === 'document' && documentRule(v) !== true)
        reject(f, `${f.title} inválido`)
      if (f.type === 'cpf' && !isValidCPF(v))
        reject(f, `${f.title} inválido`)
    })

    return { line: r.line, data, parsed, errors, badFields }
  })
})

const validRows = computed(() => validated.value.filter(r => !r.errors.length))
const errorRows = computed(() => validated.value.filter(r => r.errors.length))

/*
 * Conversão usada na gravação: as mesmas funções puras da validação/prévia.
 * Linhas com valor inválido nunca chegam aqui (são barradas na validação);
 * se chegassem, a gravação da linha falha em vez de gravar 0 ou a data de hoje.
 */
const parseNumber = (v: string) => {
  const n = parseImportNumber(v, numberFormat.value)
  if (!n.ok)
    throw new Error(n.error)

  return n.value
}

const parseDateISO = (v: string) => {
  const d = parseImportDate(v)
  if (!d.ok)
    throw new Error(d.error)

  return d.value
}

// ---- Prévia (primeiros 50 registros já convertidos) -------------------------
const PREVIEW_LIMIT = 50
const onlyErrors = ref(false)

const previewFields = computed(() => {
  const mapped = new Set(mapping.value.map(m => m.field).filter(Boolean))

  return moduleFields[targetModule.value].filter(f => mapped.has(f.value))
})

const previewSource = computed(() => (onlyErrors.value ? errorRows.value : validated.value))
const previewRows = computed(() => previewSource.value.slice(0, PREVIEW_LIMIT))

const numberDisplay = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 10 })

function previewValue(r: RowResult, f: FieldDef): string {
  const v = r.parsed[f.value]
  if (v === undefined || v === '')
    return r.data[f.value] || '—'
  if (f.type === 'number' && typeof v === 'number')
    return numberDisplay.format(v)
  if (f.type === 'date' && typeof v === 'string')
    return formatDate(v)

  return String(v)
}

/** Mostra o texto original quando a conversão mudou o valor. */
function previewOriginal(r: RowResult, f: FieldDef): string {
  if (f.type !== 'number' && f.type !== 'date')
    return ''
  const raw = r.data[f.value] ?? ''

  return raw && r.parsed[f.value] !== undefined ? `no arquivo: ${raw}` : ''
}

// ---- Importação -------------------------------------------------------------
const imported = ref(0)
const importFailures = ref<string[]>([])
const importing = ref(false)

function resolveByName(list: { id: string; name?: string; fullName?: string; legalName?: string; tradeName?: string }[], name?: string) {
  if (!name)
    return undefined
  const n = name.toLowerCase()

  return list.find(x => [x.name, x.fullName, x.legalName, x.tradeName].some(v => v?.toLowerCase() === n))?.id
}

type RowData = Record<string, string>

const importers: Record<string, (d: RowData) => Promise<unknown>> = {
  suppliers: d => finance.saveSupplier({ legalName: d.legalName, tradeName: d.tradeName, documentNumber: (d.documentNumber ?? '').replace(/\D/g, ''), documentType: (d.documentNumber ?? '').replace(/\D/g, '').length === 11 ? 'cpf' : 'cnpj', email: d.email, phone: d.phone, bankInfo: d.pix ? { pix: d.pix } : {} }),
  employees: d => finance.saveEmployee({ fullName: d.fullName, cpf: (d.cpf ?? '').replace(/\D/g, ''), email: d.email, phone: d.phone, baseSalary: d.baseSalary ? parseNumber(d.baseSalary) : undefined, employmentType: 'clt' }),
  payables: d => finance.savePayable({ description: d.description, amount: parseNumber(d.amount), dueDate: parseDateISO(d.dueDate), supplierId: resolveByName(finance.companySuppliers, d.supplierName), recurrence: 'once' }),
  receivables: d => finance.saveReceivable({ description: d.description, clientName: d.clientName, amount: parseNumber(d.amount), dueDate: parseDateISO(d.dueDate), invoiceRule: 'on_receive', recurrence: 'once' }),
  sales: d => finance.saveSale({ buyerName: d.buyerName, saleValue: parseNumber(d.saleValue), saleDate: parseDateISO(d.saleDate), developmentId: resolveByName(finance.companyDevelopments, d.developmentName) ?? '', brokerId: resolveByName(finance.companyEmployees, d.brokerName) ?? '' }),
}

async function doImport() {
  const run = importers[targetModule.value]
  let count = 0
  importFailures.value = []
  if (run) {
    for (const { line, data } of validRows.value) {
      try {
        const result = await run(data)
        if (!result)
          throw new Error('A operação não retornou o registro persistido.')
        count++
      }
      catch (error) {
        importFailures.value.push(`Linha ${line}: ${error instanceof Error ? error.message : 'falha ao persistir'}`)
      }
    }
  }
  imported.value = count
}

const items = [
  { title: 'Upload', value: 1 },
  { title: 'Mapeamento', value: 2 },
  { title: 'Validação', value: 3 },
  { title: 'Resultado', value: 4 },
]

async function next() {
  if (step.value === 3) {
    importing.value = true
    try {
      await doImport()
    }
    finally {
      importing.value = false
    }
  }
  if (step.value < 4)
    step.value++
}
function prev() {
  if (step.value > 1)
    step.value--
}

const canAdvance = computed(() => {
  if (!app.canManageFinance)
    return false
  if (step.value === 1)
    return headers.value.length > 0
  if (step.value === 2)
    return duplicateFields.value.length === 0
  if (step.value === 3)
    return validRows.value.length > 0

  return true
})
</script>

<template>
  <div>
    <AppPageHeader
      title="Importador inteligente"
      subtitle="Migração assistida de dados de outros sistemas (CSV)"
      icon="ri-magic-line"
    />

    <VAlert
      type="info"
      variant="tonal"
      class="mb-6"
      icon="ri-robot-2-line"
    >
      Parsing, validação e importação persistidos no Supabase. Revise o mapeamento heurístico antes de confirmar.
    </VAlert>

    <VCard>
      <VStepper
        v-model="step"
        :items="items"
        class="smart-import-stepper"
        flat
      >
        <!-- Passo 1 -->
        <template #item.1>
          <VCardText>
            <h6 class="text-h6 mb-4">
              1. Selecione o arquivo CSV e o módulo de destino
            </h6>
            <VRow>
              <VCol
                cols="12"
                md="7"
              >
                <VFileInput
                  v-model="file"
                  label="Arquivo .csv *"
                  accept=".csv,text/csv"
                  prepend-icon="ri-file-excel-2-line"
                  show-size
                  clearable
                  @update:model-value="onFileChange"
                />
              </VCol>
              <VCol
                cols="12"
                md="5"
              >
                <VSelect
                  v-model="targetModule"
                  label="Módulo de destino *"
                  :items="moduleOptions"
                />
              </VCol>
            </VRow>
            <VAlert
              v-if="parseError"
              type="error"
              variant="tonal"
              density="compact"
              :text="parseError"
            />
            <VAlert
              v-else-if="headers.length"
              type="success"
              variant="tonal"
              density="compact"
              :text="`${headers.length} coluna(s) e ${rows.length} registro(s) detectado(s).`"
            />
          </VCardText>
        </template>

        <!-- Passo 2 -->
        <template #item.2>
          <VCardText>
            <h6 class="text-h6 mb-4">
              2. Mapeamento de colunas — {{ moduleLabel }}
            </h6>
            <VRow class="mb-2">
              <VCol
                cols="12"
                md="5"
              >
                <VSelect
                  v-model="numberFormat"
                  label="Formato dos números"
                  :items="IMPORT_NUMBER_FORMAT_OPTIONS"
                  hint="No automático, valores como 1.234 ou 1,234 são recusados por serem ambíguos."
                  persistent-hint
                />
              </VCol>
              <VCol
                cols="12"
                md="7"
              >
                <VAlert
                  type="info"
                  variant="tonal"
                  density="compact"
                  :text="IMPORT_DATE_HINT"
                />
              </VCol>
            </VRow>
            <VAlert
              v-if="duplicateFields.length"
              type="error"
              variant="tonal"
              density="compact"
              class="mb-4"
              :text="`Cada campo do sistema só pode receber uma coluna. Repetido: ${duplicateFields.join(', ')}. Ajuste para avançar.`"
            />
            <VTable density="comfortable">
              <thead>
                <tr>
                  <th>Coluna do arquivo</th>
                  <th style="inline-size: 48px;" />
                  <th>Campo do sistema</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(row, i) in mapping"
                  :key="i"
                >
                  <td class="font-weight-medium">
                    {{ row.column }}
                  </td>
                  <td class="text-center text-disabled">
                    <VIcon icon="ri-arrow-right-line" />
                  </td>
                  <td>
                    <VSelect
                      v-model="row.field"
                      :items="fieldOptions"
                      density="compact"
                      hide-details
                    />
                  </td>
                </tr>
              </tbody>
            </VTable>
          </VCardText>
        </template>

        <!-- Passo 3 -->
        <template #item.3>
          <VCardText>
            <h6 class="text-h6 mb-4">
              3. Validação dos registros
            </h6>
            <VRow class="mb-2">
              <VCol
                cols="12"
                md="6"
              >
                <VAlert
                  type="success"
                  variant="tonal"
                  :text="`${validRows.length} registro(s) válido(s) prontos para importar.`"
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <VAlert
                  :type="errorRows.length ? 'error' : 'info'"
                  variant="tonal"
                  :text="`${errorRows.length} registro(s) com erro serão ignorados.`"
                />
              </VCol>
            </VRow>
            <div class="d-flex flex-wrap align-center justify-space-between gap-2 mb-2">
              <span class="text-body-2 text-medium-emphasis">
                Prévia dos valores exatamente como serão gravados — mostrando {{ previewRows.length }} de {{ previewSource.length }} registro(s){{ previewSource.length > PREVIEW_LIMIT ? ` (os ${PREVIEW_LIMIT} primeiros)` : '' }}.
              </span>
              <VSwitch
                v-model="onlyErrors"
                label="Mostrar só linhas com erro"
                color="error"
                density="compact"
                hide-details
                :disabled="!errorRows.length && !onlyErrors"
              />
            </div>
            <VTable
              density="compact"
              class="import-preview"
            >
              <thead>
                <tr>
                  <th>Linha</th>
                  <th
                    v-for="f in previewFields"
                    :key="f.value"
                  >
                    {{ f.title }}
                  </th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="r in previewRows"
                  :key="r.line"
                  :class="{ 'import-preview__error': r.errors.length }"
                >
                  <td>{{ r.line }}</td>
                  <td
                    v-for="f in previewFields"
                    :key="f.value"
                    :class="{ 'text-error font-weight-medium': r.badFields.includes(f.value) }"
                  >
                    <div>{{ previewValue(r, f) }}</div>
                    <div
                      v-if="previewOriginal(r, f)"
                      class="text-caption text-disabled"
                    >
                      {{ previewOriginal(r, f) }}
                    </div>
                  </td>
                  <td
                    v-if="r.errors.length"
                    class="text-error"
                  >
                    {{ r.errors.join(' · ') }}
                  </td>
                  <td
                    v-else
                    class="text-success"
                  >
                    OK
                  </td>
                </tr>
                <tr v-if="!previewRows.length">
                  <td
                    :colspan="previewFields.length + 2"
                    class="text-center text-medium-emphasis"
                  >
                    Nenhum registro para mostrar.
                  </td>
                </tr>
              </tbody>
            </VTable>
          </VCardText>
        </template>

        <template #actions />

        <!-- Passo 4 -->
        <template #item.4>
          <VCardText>
            <h6 class="text-h6 mb-4">
              4. Importação concluída
            </h6>
            <VAlert
              :type="importFailures.length ? 'warning' : 'success'"
              variant="tonal"
              icon="ri-checkbox-circle-line"
              :text="`${imported} registro(s) importado(s) para ${moduleLabel}. ${errorRows.length} ignorado(s) na validação e ${importFailures.length} falharam ao persistir.`"
            />
            <VAlert
              v-if="importFailures.length"
              type="error"
              variant="tonal"
              class="mt-4"
            >
              <div
                v-for="failure in importFailures.slice(0, 20)"
                :key="failure"
              >
                {{ failure }}
              </div>
            </VAlert>
          </VCardText>
        </template>
      </VStepper>

      <VDivider />

      <VCardText class="import-actions d-flex justify-space-between gap-2">
        <VBtn
          variant="tonal"
          color="secondary"
          :disabled="step === 1"
          prepend-icon="ri-arrow-left-line"
          @click="prev"
        >
          Voltar
        </VBtn>
        <VBtn
          v-if="step < 4"
          append-icon="ri-arrow-right-line"
          :loading="importing"
          :disabled="!canAdvance || importing"
          @click="next"
        >
          {{ step === 3 ? 'Importar' : 'Avançar' }}
        </VBtn>
        <VBtn
          v-else
          color="success"
          prepend-icon="ri-restart-line"
          @click="step = 1"
        >
          Nova importação
        </VBtn>
      </VCardText>
    </VCard>
  </div>
</template>

<style lang="scss" scoped>
.import-preview__error {
  background: rgba(var(--v-theme-error), 0.08);
}

@media (max-width: 599.98px) {
  .smart-import-stepper :deep(.v-stepper-header) {
    justify-content: flex-start;
    max-inline-size: 100%;
    overflow-x: auto;
    overscroll-behavior-inline: contain;
    scrollbar-width: thin;
  }

  .smart-import-stepper :deep(.v-stepper-item) {
    flex: 0 0 6rem;
    padding: 0.75rem 0.5rem;
  }

  .smart-import-stepper :deep(.v-stepper-item__title) {
    font-size: 0.75rem;
    line-height: 1rem;
    white-space: normal;
  }

  .smart-import-stepper :deep(.v-stepper-window) {
    margin: 0;
  }

  .smart-import-stepper :deep(.v-card-text) {
    padding-inline: 0.75rem;
  }

  .import-actions {
    flex-direction: column-reverse;
  }

  .import-actions :deep(.v-btn) {
    inline-size: 100%;
  }
}

@media (max-width: 399.98px) {
  .smart-import-stepper :deep(.v-stepper-header) {
    justify-content: space-evenly;
    overflow-x: hidden;
  }

  .smart-import-stepper :deep(.v-stepper-item) {
    flex: 0 0 3rem;
    min-inline-size: 3rem;
  }

  .smart-import-stepper :deep(.v-stepper-item__title),
  .smart-import-stepper :deep(.v-stepper-header .v-divider) {
    display: none;
  }
}
</style>
