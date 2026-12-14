export interface FinanceTransaction {
  amount: number
  type: string
  status?: string | null
}

export function calculateFinanceSummary(
  transactions: FinanceTransaction[]
) {
  const transacoesValidas = transactions.filter(
    (transaction) => transaction.status !== 'cancelled'
  )

  const receitasPagas = transacoesValidas.filter(
    (transaction) =>
      transaction.type === 'income' &&
      transaction.status === 'paid'
  )

  const despesasPagas = transacoesValidas.filter(
    (transaction) =>
      transaction.type === 'expense' &&
      transaction.status === 'paid'
  )

  const receitasPendentes = transacoesValidas.filter(
    (transaction) =>
      transaction.type === 'income' &&
      transaction.status !== 'paid'
  )

  const despesasPendentes = transacoesValidas.filter(
    (transaction) =>
      transaction.type === 'expense' &&
      transaction.status !== 'paid'
  )

  const totalReceitas = receitasPagas.reduce(
    (total, item) => total + Number(item.amount),
    0
  )

  const totalDespesas = despesasPagas.reduce(
    (total, item) => total + Number(item.amount),
    0
  )

  const saldo = totalReceitas - totalDespesas

  const contasReceber = receitasPendentes.reduce(
    (total, item) => total + Number(item.amount),
    0
  )

  const contasPagar = despesasPendentes.reduce(
    (total, item) => total + Number(item.amount),
    0
  )

  return {
    receitas: totalReceitas,
    despesas: totalDespesas,
    saldo,
    contasReceber,
    contasPagar,
  }
}