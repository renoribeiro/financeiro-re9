<script setup lang="ts">
import { useFinanceStore } from '@/stores/finance'
import { useAppStore } from '@/stores/app'
import { currentMonthKey, inMonth } from '@/utils/dateFilter'
import type { ExternalInvoiceInput, ReceiptInput, ReceiptMethod, Receivable, Settlement } from '@/types/finance'

const finance = useFinanceStore()
const app = useAppStore()

useHead({ title: 'Contas a Receber' })

const search = ref('')
const statusFilter = ref('all')
const ruleFilter = ref<string | null>(null)
const monthFilter = ref(currentMonthKey())

const dueDates = computed(() => finance.companyReceivables.map(r => r.dueDate))

const filtered = computed(() => finance.companyReceivables.filter(r => {
  const text = `${r.description} ${r.clientName ?? ''}`.toLowerCase()
  const okSearch = !search.value || text.includes(search.value.toLowerCase())

  const okStatus = statusFilter.value === 'all'
    || r.status === statusFilter.value
    || (statusFilter.value === 'overdue' && isReceivablePending(r) && daysUntil(r.dueDate) < 0)

  const okRule = !ruleFilter.value || r.invoiceRule === ruleFilter.value
  const okMonth = inMonth(r.dueDate, monthFilter.value)

  return okSearch && okStatus && okRule && okMonth
}).sort((a, b) => a.dueDate.localeCompare(b.dueDate)))

const open = computed(() => finance.companyReceivables.filter(r => isReceivablePending(r)))
const overdue = computed(() => finance.companyReceivables.filter(r => isReceivablePending(r) && daysUntil(r.dueDate) < 0))

// "Total cadastrado" desconsidera cancelados
const registered = computed(() => finance.companyReceivables.filter(r => r.status !== 'cancelled'))
const sumNominal = (arr: Receivable[]) => arr.reduce((s, r) => s + r.amount, 0)
const sumOutstanding = (arr: Receivable[]) => arr.reduce((s, r) => s + receivableOutstanding(r), 0)

const receivedThisMonth = computed(() => {
  const ms = new Date()

  ms.setDate(1)
  ms.setHours(0, 0, 0, 0)

  return finance.companyTransactions
    .filter(t => t.receivableId && t.type === 'income' && new Date(`${t.date}T00:00:00`) >= ms)
    .reduce((total, transaction) => total + transactionIncome(transaction), 0)
})

const headers = [
  { title: 'Descrição', key: 'description' },
  { title: 'Cliente', key: 'clientName' },
  { title: 'Vencimento', key: 'dueDate' },
  { title: 'Valor', key: 'amount', align: 'end' as const },
  { title: 'NFS-e', key: 'invoiceRule' },
  { title: 'Status', key: 'status' },
  { title: '', key: 'actions', sortable: false, align: 'end' as const },
]

const statusItems = [
  { title: 'Todos', value: 'all' },
  { title: 'Em aberto', value: 'open' },
  { title: 'Parcial', value: 'partial' },
  { title: 'Vencido', value: 'overdue' },
  { title: 'Recebido', value: 'received' },
  { title: 'Cancelado', value: 'cancelled' },
]

const ruleItems = Object.entries(invoiceRuleLabels).map(([value, title]) => ({ title, value }))
const categoryOptions = computed(() => finance.companyChartAccounts.filter(a => a.type === 'revenue' && a.parentId).map(a => ({ title: `${a.code} · ${a.name}`, value: a.id })))
const costCenterOptions = computed(() => finance.companyCostCenters.map(c => ({ title: c.name, value: c.id })))

const dialog = ref(false)
const formRef = ref()
const editing = ref<Partial<Receivable>>({})
const originalAmount = ref(0)
const adjustmentReason = ref('')
const originalReceivedAmount = ref(0)
const receiptSituation = ref<'received' | 'unreceived'>('unreceived')
const reopenReason = ref('')
const initialSituation = ref<'pending' | 'received'>('pending')
const initialReceipt = ref<ReceiptInput>(newReceipt())
const externalInvoice = ref<ExternalInvoiceInput>(newExternalInvoice())
const saving = ref(false)
const actionLoading = ref(false)
const snackbar = ref(false)
const snackbarText = ref('')
const snackbarColor = ref<'success' | 'error'>('success')

const receiptMethodItems = Object.entries(receiptMethodLabels).map(([value, title]) => ({ title, value }))

const isLinkedCommission = computed(() => Boolean(
  editing.value.id && (editing.value.commissionInstallmentId || editing.value.saleId),
))

const amountWasAdjusted = computed(() => isLinkedCommission.value
  && Number(editing.value.amount ?? 0) !== originalAmount.value)

function newReceipt(amount = 0): ReceiptInput {
  return {
    amount,
    receivedAt: todayISO(),
    method: 'pix',
    account: '',
    proofUrl: '',
    notes: '',
    requestId: crypto.randomUUID(),
  }
}

function newExternalInvoice(): ExternalInvoiceInput {
  return {
    number: '',
    issuedAt: todayISO(),
    documentUrl: '',
    environment: 'producao',
  }
}

// Erros mostrados dentro dos diálogos abertos (além do aviso na tela)
const formError = ref('')
const recvError = ref('')
const reverseError = ref('')

function showMessage(text: string, color: 'success' | 'error' = 'success') {
  snackbarText.value = text
  snackbarColor.value = color
  snackbar.value = true
}

function showFormError(text: string) {
  formError.value = text
  showMessage(text, 'error')
}

// Pergunta "Descartar alterações?" ao fechar o formulário com algo digitado
const guard = useDiscardGuard(() => ({
  editing: editing.value,
  adjustmentReason: adjustmentReason.value,
  receiptSituation: receiptSituation.value,
  reopenReason: reopenReason.value,
  initialSituation: initialSituation.value,
  initialReceipt: initialReceipt.value,
  externalInvoice: externalInvoice.value,
}))

function closeForm() {
  if (saving.value)
    return
  guard.requestClose(() => {
    dialog.value = false
  })
}

function openNew() {
  editing.value = { invoiceRule: 'on_receive', recurrence: 'once', dueDate: todayISO(), status: 'open' }
  originalReceivedAmount.value = 0
  originalAmount.value = 0
  adjustmentReason.value = ''
  receiptSituation.value = 'unreceived'
  reopenReason.value = ''
  initialSituation.value = 'pending'
  initialReceipt.value = newReceipt()
  externalInvoice.value = newExternalInvoice()
  formError.value = ''
  guard.arm()
  dialog.value = true
}
function openEdit(r: Receivable) {
  editing.value = structuredClone(toRaw(r))
  originalAmount.value = Number(r.amount)
  adjustmentReason.value = ''
  originalReceivedAmount.value = r.receivedAmount ?? 0
  receiptSituation.value = originalReceivedAmount.value > 0 ? 'received' : 'unreceived'
  reopenReason.value = ''

  // "overdue" é status DERIVADO — não gravar de volta ao editar
  if (editing.value.status === 'overdue')
    editing.value.status = 'open'
  initialSituation.value = 'pending'
  initialReceipt.value = newReceipt(receivableOutstanding(r))

  const invoice = invoiceOf(r.id)

  externalInvoice.value = {
    number: invoice?.invoiceNumber ?? '',
    issuedAt: invoice?.issuedAt?.slice(0, 10) ?? todayISO(),
    documentUrl: invoice?.pdfUrl,
    environment: invoice?.environment ?? 'producao',
  }
  formError.value = ''
  guard.arm()
  dialog.value = true
}
async function save() {
  // Bloqueia o duplo clique (inclusive durante a validação do formulário)
  if (saving.value)
    return

  const wasEditing = Boolean(editing.value.id)

  const shouldReopen = wasEditing
    && originalReceivedAmount.value > 0
    && receiptSituation.value === 'unreceived'

  formError.value = ''
  if (shouldReopen && !reopenReason.value.trim()) {
    showFormError('Informe o motivo para marcar a conta como não recebida.')

    return
  }
  saving.value = true

  const { valid } = await formRef.value.validate()
  if (!valid) {
    saving.value = false

    return
  }
  if (editing.value.invoiceRule === 'manual' && !externalInvoice.value.number.trim()) {
    saving.value = false
    showFormError('Informe o número da NFS-e já emitida.')

    return
  }
  if (amountWasAdjusted.value && !adjustmentReason.value.trim()) {
    saving.value = false
    showFormError('Informe o motivo do ajuste manual da comissão.')

    return
  }
  let accountWasSaved = false
  try {
    if (initialSituation.value === 'received') {
      initialReceipt.value.amount = Number(editing.value.amount ?? 0)
      initialReceipt.value.receivedAt = cashTimestamp(initialReceipt.value.receivedAt)
    }

    const saved = await finance.saveReceivable(editing.value, {
      initialReceipt: !editing.value.id && initialSituation.value === 'received' ? initialReceipt.value : undefined,
      externalInvoice: editing.value.invoiceRule === 'manual' ? externalInvoice.value : undefined,
      adjustmentReason: amountWasAdjusted.value ? adjustmentReason.value.trim() : undefined,
    })

    if (!saved)
      throw new Error('Não foi possível salvar a conta.')
    accountWasSaved = true
    editing.value = structuredClone(toRaw(saved))
    originalAmount.value = Number(saved.amount)
    if (shouldReopen) {
      const reopened = await finance.reopenReceivable(saved.id, reopenReason.value.trim())
      if (!reopened)
        throw new Error('Não foi possível reabrir o recebimento.')
      editing.value = structuredClone(toRaw(reopened))
      originalReceivedAmount.value = 0
    }
    dialog.value = false
    showMessage(shouldReopen
      ? 'Conta atualizada, recebimento estornado e saldo do caixa recalculado.'
      : wasEditing ? 'Conta atualizada com sucesso.' : 'Conta cadastrada com sucesso.')
  }
  catch (error) {
    const detail = error instanceof Error ? error.message : 'Não foi possível salvar a conta.'

    const message = accountWasSaved && shouldReopen
      ? `Os dados da conta foram salvos, mas não foi possível estornar o recebimento: ${detail}`
      : detail

    showFormError(message)
  }
  finally {
    saving.value = false
  }
}

const recvDialog = ref(false)
const recvTarget = ref<Receivable | null>(null)
const recvAmount = ref(0)
const recvProof = ref('')
const recvDate = ref('')
const recvMethod = ref<ReceiptMethod>('pix')
const recvAccount = ref('')
const recvNotes = ref('')
const recvRequestId = ref('')

function openReceive(r: Receivable) {
  recvTarget.value = r
  recvAmount.value = receivableOutstanding(r)
  recvDate.value = todayISO()
  recvMethod.value = 'pix'
  recvAccount.value = ''
  recvNotes.value = ''
  recvRequestId.value = crypto.randomUUID()
  recvProof.value = ''
  recvError.value = ''
  recvDialog.value = true
}
const recvRemaining = computed(() => recvTarget.value ? receivableOutstanding(recvTarget.value) : 0)
async function doReceive() {
  if (!recvTarget.value || actionLoading.value)
    return
  actionLoading.value = true
  recvError.value = ''
  try {
    await finance.receiveReceivable(recvTarget.value.id, {
      amount: recvAmount.value,
      receivedAt: cashTimestamp(recvDate.value),
      method: recvMethod.value,
      account: recvAccount.value || undefined,
      proofUrl: recvProof.value || undefined,
      notes: recvNotes.value || undefined,
      requestId: recvRequestId.value,
    })
    recvDialog.value = false
    showMessage('Recebimento registrado. O saldo realizado foi atualizado.')
  }
  catch (error) {
    recvError.value = error instanceof Error ? error.message : 'Não foi possível registrar o recebimento.'
    showMessage(recvError.value, 'error')
  }
  finally {
    actionLoading.value = false
  }
}

// As ações de cancelar/excluir são executadas pelo ConfirmDialog (:action): em
// caso de falha elas lançam o erro, que aparece dentro do diálogo; ele só fecha
// no sucesso.
const cancelDialog = ref(false)
const cancelTarget = ref<Receivable | null>(null)
function askCancel(r: Receivable) {
  cancelTarget.value = r
  cancelDialog.value = true
}
async function doCancel() {
  if (!cancelTarget.value)
    throw new Error('Nenhuma conta selecionada para cancelar.')
  await finance.cancelReceivable(cancelTarget.value.id)
  showMessage('Conta cancelada com sucesso.')
}

// Espelha a trava do servidor (trigger private.guard_financial_account_delete,
// versão mais recente em supabase/migrations/20260809204545_commercial_crud_and_point_in_time_history.sql).
// Só bloqueia quando a tela tem certeza de que o servidor recusaria; o que a
// tela não enxerga continua barrado pelo servidor, com o erro dentro do diálogo.
const receivableIdsWithHistory = computed(() => new Set([
  ...finance.settlements.map(s => s.receivableId),
  ...finance.transactions.map(t => t.receivableId),
].filter(Boolean)))

const receivableIdsWithInvoice = computed(() => new Set(finance.invoices.map(i => i.receivableId).filter(Boolean)))
const receivableIdsWithCommission = computed(() => new Set(finance.commissionInstallments.map(ci => ci.receivableId).filter(Boolean)))

function deleteBlockReason(r: Receivable): string {
  if ((r.receivedAmount ?? 0) > 0 || r.status === 'partial' || r.status === 'received')
    return 'Conta com recebimento registrado não pode ser excluída. Para desfazer o recebimento, use “Estornar”.'
  if (receivableIdsWithHistory.value.has(r.id))
    return 'Conta com histórico de recebimento (mesmo estornado) não pode ser excluída. Use “Cancelar conta”.'
  if (receivableIdsWithInvoice.value.has(r.id))
    return 'Conta com NFS-e vinculada não pode ser excluída.'
  if (r.saleId || r.commissionInstallmentId || receivableIdsWithCommission.value.has(r.id))
    return 'Conta vinculada a venda ou comissão não pode ser excluída.'

  return ''
}

const deleteDialog = ref(false)
const deleteTarget = ref<Receivable | null>(null)
function askDelete(r: Receivable) {
  if (deleteBlockReason(r))
    return
  deleteTarget.value = r
  deleteDialog.value = true
}
async function doDelete() {
  if (!deleteTarget.value)
    throw new Error('Nenhuma conta selecionada para excluir.')
  await finance.deleteReceivable(deleteTarget.value.id)
  showMessage('Conta excluída permanentemente.')
}

function invoiceOf(receivableId: string) {
  return finance.companyInvoices.find(i => i.receivableId === receivableId)
}

const activeReceipts = (receivableId: string) => {
  const rows = finance.receiptsOf(receivableId)
  const reversed = new Set(rows.filter(s => s.type === 'reversal' && s.reversalOf).map(s => s.reversalOf))

  return rows.filter(s => s.type === 'receipt' && !reversed.has(s.id))
}

const reverseDialog = ref(false)
const reverseTarget = ref<Settlement | null>(null)
const reverseReason = ref('')
function openReverse(r: Receivable) {
  reverseTarget.value = activeReceipts(r.id)[0] ?? null
  reverseReason.value = ''
  reverseError.value = ''
  if (!reverseTarget.value) {
    showMessage('Nenhum recebimento ativo foi encontrado para estorno.', 'error')

    return
  }
  reverseDialog.value = true
}
async function doReverse() {
  if (!reverseTarget.value || !reverseReason.value.trim() || actionLoading.value)
    return
  actionLoading.value = true
  reverseError.value = ''
  try {
    await finance.reverseReceivableSettlement(reverseTarget.value.id, reverseReason.value.trim())
    reverseDialog.value = false
    showMessage('Recebimento estornado e saldo recalculado.')
  }
  catch (error) {
    reverseError.value = error instanceof Error ? error.message : 'Não foi possível estornar o recebimento.'
    showMessage(reverseError.value, 'error')
  }
  finally {
    actionLoading.value = false
  }
}
</script>

<template>
  <div>
    <AppPageHeader
      title="Contas a Receber"
      subtitle="Recebíveis, regras de NFS-e e baixas"
      icon="ri-arrow-down-circle-line"
    >
      <template #actions>
        <VBtn
          v-if="app.canManageFinance"
          prepend-icon="ri-add-line"
          @click="openNew"
        >
          Nova conta
        </VBtn>
      </template>
    </AppPageHeader>

    <VRow class="match-height mb-1">
      <VCol
        cols="12"
        sm="6"
        lg="3"
      >
        <KpiCard
          title="A receber (aberto)"
          :value="formatBRL(sumOutstanding(open))"
          icon="ri-time-line"
          color="info"
          :subtitle="`${open.length} título(s)`"
        />
      </VCol>
      <VCol
        cols="12"
        sm="6"
        lg="3"
      >
        <KpiCard
          title="Inadimplência"
          :value="formatBRL(sumOutstanding(overdue))"
          icon="ri-error-warning-line"
          color="error"
          :subtitle="`${overdue.length} vencido(s)`"
        />
      </VCol>
      <VCol
        cols="12"
        sm="6"
        lg="3"
      >
        <KpiCard
          title="Recebido no mês"
          :value="formatBRL(receivedThisMonth)"
          icon="ri-checkbox-circle-line"
          color="success"
          subtitle="Regime de caixa realizado"
        />
      </VCol>
      <VCol
        cols="12"
        sm="6"
        lg="3"
      >
        <KpiCard
          title="Valor nominal cadastrado"
          :value="formatBRL(sumNominal(registered))"
          icon="ri-stack-line"
          color="primary"
          :subtitle="`${registered.length} lançamento(s)`"
        />
      </VCol>
    </VRow>

    <VCard>
      <VCardText class="d-flex flex-wrap gap-4 align-center">
        <VTextField
          v-model="search"
          aria-label="Buscar descrição ou cliente"
          placeholder="Buscar descrição/cliente"
          prepend-inner-icon="ri-search-line"
          density="compact"
          style="max-inline-size: 280px;"
          clearable
        />
        <VSelect
          v-model="statusFilter"
          :items="statusItems"
          density="compact"
          label="Status"
          style="max-inline-size: 180px;"
        />
        <VSelect
          v-model="ruleFilter"
          :items="ruleItems"
          density="compact"
          label="Regra NFS-e"
          style="max-inline-size: 200px;"
          clearable
        />
        <MonthFilter
          v-model="monthFilter"
          :dates="dueDates"
        />
      </VCardText>
      <VDivider />

      <VDataTable
        :headers="headers"
        :items="filtered"
        :items-per-page="10"
        item-value="id"
        class="text-no-wrap"
      >
        <template #item.description="{ item }">
          <div class="py-2">
            <div class="font-weight-medium">
              {{ item.description }}
            </div>
            <div class="text-caption text-disabled">
              {{ finance.costCenterName(item.costCenterId) }}
              <template v-if="item.recurrence === 'monthly'">
                · recorrente
              </template>
            </div>
          </div>
        </template>
        <template #item.clientName="{ item }">
          <div>
            {{ item.clientName || '—' }}
            <div
              v-if="item.clientDocument"
              class="text-caption text-disabled"
            >
              {{ formatDocument(item.clientDocument) }}
            </div>
          </div>
        </template>
        <template #item.dueDate="{ item }">
          <div>
            {{ formatDate(item.dueDate) }}
            <div
              v-if="isReceivablePending(item) && daysUntil(item.dueDate) < 0"
              class="text-caption text-error"
            >
              {{ Math.abs(daysUntil(item.dueDate)) }} dia(s) em atraso
            </div>
          </div>
        </template>
        <template #item.amount="{ item }">
          <div class="text-end">
            <span class="font-weight-medium">{{ formatBRL(item.amount) }}</span>
            <div
              v-if="item.receivedAmount"
              class="text-caption text-disabled"
            >
              Restante {{ formatBRL(receivableOutstanding(item)) }}
            </div>
          </div>
        </template>
        <template #item.invoiceRule="{ item }">
          <VChip
            size="small"
            label
            color="secondary"
          >
            {{ invoiceRuleLabels[item.invoiceRule] }}
          </VChip>
          <VIcon
            v-if="invoiceOf(item.id)"
            icon="ri-file-text-line"
            size="18"
            class="ms-1"
            color="success"
          >
            <VTooltip activator="parent">
              NFS-e vinculada
            </VTooltip>
          </VIcon>
        </template>
        <template #item.status="{ item }">
          <StatusChip
            :value="item.status"
            :map="receivableStatusMeta"
          />
        </template>
        <template #item.actions="{ item }">
          <div class="d-flex justify-end">
            <VBtn
              v-if="app.canManageFinance && isReceivablePending(item)"
              color="success"
              variant="tonal"
              size="small"
              class="me-1"
              @click="openReceive(item)"
            >
              <VIcon
                start
                icon="ri-check-double-line"
              />
              Receber
            </VBtn>
            <IconBtn
              v-if="app.canManageFinance && activeReceipts(item.id).length"
              color="warning"
              aria-label="Estornar recebimento"
              @click="openReverse(item)"
            >
              <VIcon icon="ri-arrow-go-back-line" />
              <VTooltip activator="parent">
                Estornar último recebimento
              </VTooltip>
            </IconBtn>
            <IconBtn
              v-if="app.canManageFinance"
              color="primary"
              aria-label="Editar conta"
              @click="openEdit(item)"
            >
              <VIcon icon="ri-pencil-line" />
              <VTooltip activator="parent">
                Editar conta
              </VTooltip>
            </IconBtn>
            <IconBtn
              v-if="app.canManageFinance && isReceivablePending(item)"
              color="warning"
              aria-label="Cancelar conta"
              @click="askCancel(item)"
            >
              <VIcon icon="ri-close-circle-line" />
              <VTooltip activator="parent">
                Cancelar conta
              </VTooltip>
            </IconBtn>
            <!-- O tooltip fica no <span> porque botão desabilitado não recebe o mouse -->
            <span
              v-if="app.canManageFinance"
              class="d-inline-flex"
            >
              <IconBtn
                color="error"
                :disabled="Boolean(deleteBlockReason(item))"
                :aria-label="deleteBlockReason(item) || 'Excluir conta permanentemente'"
                @click="askDelete(item)"
              >
                <VIcon icon="ri-delete-bin-line" />
              </IconBtn>
              <VTooltip
                activator="parent"
                max-width="300"
              >
                {{ deleteBlockReason(item) || 'Excluir permanentemente' }}
              </VTooltip>
            </span>
          </div>
        </template>
        <template #no-data>
          <div class="text-center py-8 text-disabled">
            Nenhuma conta encontrada
          </div>
        </template>
      </VDataTable>
    </VCard>

    <!-- Dialog cadastro -->
    <VDialog
      v-model="dialog"
      max-width="680"
      persistent
    >
      <VCard>
        <VCardItem class="account-dialog__header">
          <VCardTitle>{{ editing.id ? 'Editar conta a receber' : 'Nova conta a receber' }}</VCardTitle>
        </VCardItem>
        <VCardText class="account-dialog__body">
          <DialogCompanyContext class="mb-4" />
          <VAlert
            v-if="formError"
            type="error"
            variant="tonal"
            density="compact"
            role="alert"
            class="mb-4"
          >
            {{ formError }}
          </VAlert>
          <VForm
            ref="formRef"
            @submit.prevent="save"
          >
            <VRow>
              <VCol
                v-if="isLinkedCommission"
                cols="12"
              >
                <VAlert
                  type="info"
                  variant="tonal"
                  density="compact"
                >
                  Esta conta pertence a uma comissão. Alterar o valor atualizará também a parcela,
                  o total da comissão e a condição registrada na venda, sem criar novos lançamentos.
                </VAlert>
              </VCol>
              <VCol
                v-if="editing.id && originalReceivedAmount > 0"
                cols="12"
                class="account-dialog__choice"
              >
                <VLabel>Situação do recebimento</VLabel>
                <VBtnToggle
                  v-model="receiptSituation"
                  class="account-dialog__choice-toggle"
                  color="primary"
                  mandatory
                  variant="outlined"
                >
                  <VBtn value="received">
                    {{ editing.status === 'partial' ? 'Recebido parcialmente' : 'Recebido' }}
                  </VBtn>
                  <VBtn value="unreceived">
                    Não recebido
                  </VBtn>
                </VBtnToggle>
                <VAlert
                  v-if="receiptSituation === 'unreceived'"
                  type="warning"
                  variant="tonal"
                  density="compact"
                >
                  O recebimento de {{ formatBRL(originalReceivedAmount) }} será estornado e voltará ao saldo a receber.
                  A NFS-e e o histórico contábil serão preservados.
                </VAlert>
                <VTextarea
                  v-if="receiptSituation === 'unreceived'"
                  v-model="reopenReason"
                  label="Motivo da reabertura *"
                  placeholder="Ex.: recebimento marcado por engano"
                  rows="2"
                  :rules="[requiredRule]"
                  validate-on="eager"
                />
              </VCol>
              <VCol
                v-if="!editing.id"
                cols="12"
                class="account-dialog__choice"
              >
                <VLabel>
                  Situação inicial
                </VLabel>
                <VBtnToggle
                  v-model="initialSituation"
                  class="account-dialog__choice-toggle"
                  mandatory
                  color="primary"
                  variant="outlined"
                >
                  <VBtn value="pending">
                    A receber
                  </VBtn>
                  <VBtn value="received">
                    Já recebido
                  </VBtn>
                </VBtnToggle>
                <div class="text-caption text-disabled">
                  Contas “A receber” entram apenas na projeção. O caixa só muda quando um recebimento é confirmado.
                </div>
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <VTextField
                  v-model="editing.clientName"
                  label="Cliente *"
                  :rules="[requiredRule]"
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <VTextField
                  v-model="editing.clientDocument"
                  label="CPF/CNPJ do cliente"
                />
              </VCol>
              <VCol cols="12">
                <VTextField
                  v-model="editing.description"
                  label="Descrição *"
                  :rules="[requiredRule]"
                />
              </VCol>
              <VCol
                cols="12"
                md="4"
              >
                <VTextField
                  v-model.number="editing.amount"
                  label="Valor (R$) *"
                  type="number"
                  prefix="R$"
                  :rules="[requiredRule, positiveRule]"
                  :hint="moneyHint(editing.amount)"
                  persistent-hint
                  @wheel="blurOnWheel"
                />
              </VCol>
              <VCol
                v-if="amountWasAdjusted"
                cols="12"
              >
                <VTextarea
                  v-model="adjustmentReason"
                  label="Motivo do ajuste manual *"
                  placeholder="Ex.: alíquota negociada foi alterada"
                  rows="2"
                  :rules="[requiredRule]"
                  hint="O motivo ficará registrado na auditoria junto aos valores anterior e novo."
                  persistent-hint
                />
              </VCol>
              <VCol
                cols="12"
                md="4"
              >
                <VTextField
                  v-model="editing.dueDate"
                  label="Data prevista de recebimento *"
                  type="date"
                  :rules="[requiredRule]"
                />
              </VCol>
              <VCol
                cols="12"
                md="4"
              >
                <VTextField
                  v-model="editing.competenceDate"
                  label="Competência"
                  type="date"
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <VSelect
                  v-model="editing.categoryId"
                  label="Categoria"
                  :items="categoryOptions"
                  clearable
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <VSelect
                  v-model="editing.costCenterId"
                  label="Centro de custo"
                  :items="costCenterOptions"
                  clearable
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <VSelect
                  v-model="editing.invoiceRule"
                  label="Regra de emissão NFS-e *"
                  :items="ruleItems"
                  :rules="[requiredRule]"
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <VSelect
                  v-model="editing.recurrence"
                  label="Recorrência *"
                  :items="[{ title: 'Única', value: 'once' }, { title: 'Mensal', value: 'monthly' }]"
                  :rules="[requiredRule]"
                />
              </VCol>
              <VCol
                v-if="editing.invoiceRule === 'scheduled'"
                cols="12"
                md="6"
              >
                <VTextField
                  v-model="editing.invoiceScheduledDate"
                  label="Data de emissão agendada *"
                  type="date"
                  :rules="[requiredRule]"
                />
              </VCol>
              <VCol
                v-if="editing.invoiceRule === 'recurring'"
                cols="12"
                md="6"
              >
                <VTextField
                  v-model.number="editing.invoiceRecurrenceDay"
                  label="Dia do mês p/ emitir (1-28) *"
                  type="number"
                  min="1"
                  max="28"
                  :rules="[requiredRule]"
                  @wheel="blurOnWheel"
                />
              </VCol>
              <template v-if="editing.invoiceRule === 'manual'">
                <VCol
                  cols="12"
                  md="6"
                >
                  <VTextField
                    v-model="externalInvoice.number"
                    label="Número da NFS-e já emitida *"
                    :rules="[requiredRule]"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <VTextField
                    v-model="externalInvoice.issuedAt"
                    label="Data de emissão *"
                    type="date"
                    :rules="[requiredRule]"
                  />
                </VCol>
                <VCol cols="12">
                  <VTextField
                    v-model="externalInvoice.documentUrl"
                    label="URL do documento fiscal (opcional)"
                  />
                </VCol>
              </template>
              <template v-if="!editing.id && initialSituation === 'received'">
                <VCol
                  cols="12"
                  md="6"
                >
                  <VTextField
                    v-model="initialReceipt.receivedAt"
                    label="Data do recebimento *"
                    type="date"
                    :rules="[requiredRule]"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <VSelect
                    v-model="initialReceipt.method"
                    label="Forma de recebimento *"
                    :items="receiptMethodItems"
                    :rules="[requiredRule]"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <VTextField
                    v-model="initialReceipt.account"
                    label="Conta ou caixa de destino"
                    placeholder="Ex.: Caixa, Banco Inter"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <VTextField
                    v-model="initialReceipt.proofUrl"
                    label="URL do comprovante (opcional)"
                  />
                </VCol>
              </template>
              <VCol cols="12">
                <VAlert
                  v-if="editing.invoiceRule === 'immediate'"
                  type="info"
                  variant="tonal"
                  density="compact"
                >
                  A NFS-e será criada no ato do cadastro e ficará pronta para emissão.
                </VAlert>
                <VAlert
                  v-else-if="editing.invoiceRule === 'on_receive'"
                  type="info"
                  variant="tonal"
                  density="compact"
                >
                  A NFS-e será criada quando a baixa for registrada e ficará pronta para emissão.
                </VAlert>
                <VAlert
                  v-else-if="editing.invoiceRule === 'manual'"
                  type="success"
                  variant="tonal"
                  density="compact"
                >
                  A nota será registrada como já emitida fora do sistema e não será emitida novamente.
                </VAlert>
                <VAlert
                  v-else-if="editing.invoiceRule === 'none'"
                  type="warning"
                  variant="tonal"
                  density="compact"
                >
                  O recebimento será contabilizado normalmente, mas nenhuma NFS-e será criada.
                </VAlert>
              </VCol>
            </VRow>
          </VForm>
        </VCardText>
        <VCardText class="d-flex justify-end gap-3 pt-0">
          <VBtn
            variant="tonal"
            color="secondary"
            :disabled="saving"
            @click="closeForm"
          >
            Cancelar
          </VBtn>
          <VBtn
            :loading="saving"
            :disabled="saving"
            @click="save"
          >
            Salvar
          </VBtn>
        </VCardText>
      </VCard>
    </VDialog>

    <!-- Dialog recebimento -->
    <VDialog
      v-model="recvDialog"
      max-width="460"
    >
      <VCard>
        <VCardItem>
          <VCardTitle>Registrar recebimento</VCardTitle>
        </VCardItem>
        <VCardText>
          <DialogCompanyContext class="mb-4" />
          <VAlert
            v-if="recvError"
            type="error"
            variant="tonal"
            density="compact"
            role="alert"
            class="mb-4"
          >
            {{ recvError }}
          </VAlert>
          <p class="mb-4">
            {{ recvTarget?.description }}
          </p>
          <VTextField
            v-model.number="recvAmount"
            label="Valor recebido *"
            type="number"
            prefix="R$"
            class="mb-3"
            :rules="[requiredRule, positiveRule]"
            :hint="moneyHint(recvAmount)"
            persistent-hint
            @wheel="blurOnWheel"
          />
          <VTextField
            v-model="recvDate"
            label="Data do recebimento *"
            type="date"
            class="mb-3"
            :rules="[requiredRule]"
          />
          <VSelect
            v-model="recvMethod"
            label="Forma de recebimento *"
            :items="receiptMethodItems"
            class="mb-3"
            :rules="[requiredRule]"
          />
          <VTextField
            v-model="recvAccount"
            label="Conta ou caixa de destino"
            placeholder="Ex.: Caixa, Banco Inter"
            class="mb-3"
          />
          <VTextarea
            v-model="recvNotes"
            label="Observação"
            rows="2"
            class="mb-3"
          />
          <FileUpload
            v-model="recvProof"
            entity-type="receivable"
            :entity-id="recvTarget?.id ?? ''"
            label="Comprovante do recebimento"
          />
          <VAlert
            v-if="recvTarget?.invoiceRule === 'on_receive'"
            type="info"
            variant="tonal"
            density="compact"
            class="mt-3"
          >
            Uma NFS-e será criada para emissão.
          </VAlert>
        </VCardText>
        <VCardText class="d-flex justify-end gap-3 pt-0">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="recvDialog = false"
          >
            Cancelar
          </VBtn>
          <VBtn
            color="success"
            :loading="actionLoading"
            :disabled="actionLoading || recvAmount <= 0 || recvAmount > recvRemaining || !recvDate"
            @click="doReceive"
          >
            Confirmar
          </VBtn>
        </VCardText>
      </VCard>
    </VDialog>

    <VDialog
      v-model="reverseDialog"
      max-width="480"
    >
      <VCard>
        <VCardItem>
          <VCardTitle>Estornar recebimento</VCardTitle>
        </VCardItem>
        <VCardText>
          <DialogCompanyContext class="mb-4" />
          <VAlert
            v-if="reverseError"
            type="error"
            variant="tonal"
            density="compact"
            role="alert"
            class="mb-4"
          >
            {{ reverseError }}
          </VAlert>
          <VAlert
            type="warning"
            variant="tonal"
            class="mb-4"
          >
            O lançamento original será preservado e uma contrapartida será criada no caixa.
          </VAlert>
          <p class="mb-4">
            Valor: <strong>{{ formatBRL(reverseTarget?.amount) }}</strong>
          </p>
          <VTextarea
            v-model="reverseReason"
            label="Motivo do estorno"
            :rules="[requiredRule]"
            rows="3"
          />
        </VCardText>
        <VCardText class="d-flex justify-end gap-3 pt-0">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="reverseDialog = false"
          >
            Voltar
          </VBtn>
          <VBtn
            color="warning"
            :loading="actionLoading"
            :disabled="actionLoading || !reverseReason.trim()"
            @click="doReverse"
          >
            Confirmar estorno
          </VBtn>
        </VCardText>
      </VCard>
    </VDialog>

    <ConfirmDialog
      v-model="cancelDialog"
      title="Cancelar conta"
      confirm-text="Cancelar conta"
      confirm-color="error"
      cancel-text="Manter conta"
      :action="doCancel"
    >
      <DialogCompanyContext class="mb-4" />
      <div>Deseja cancelar '{{ cancelTarget?.description }}'?</div>
    </ConfirmDialog>

    <ConfirmDialog
      v-model="deleteDialog"
      title="Excluir conta permanentemente"
      confirm-text="Excluir permanentemente"
      confirm-color="error"
      :action="doDelete"
    >
      <DialogCompanyContext class="mb-4" />
      <div>
        A conta '{{ deleteTarget?.description }}' será removida definitivamente. Esta ação só é permitida quando não há recebimento, transação, NFS-e, venda, comissão ou outro vínculo — inclusive recebimentos já estornados. Se houver, o sistema recusa a exclusão e mostra o motivo aqui. Deseja continuar?
      </div>
    </ConfirmDialog>

    <ConfirmDialog
      v-model="guard.prompt.value"
      v-bind="guard.dialogProps"
      :action="guard.discard"
    />

    <VSnackbar
      v-model="snackbar"
      :color="snackbarColor"
      timeout="5000"
    >
      {{ snackbarText }}
    </VSnackbar>
  </div>
</template>
