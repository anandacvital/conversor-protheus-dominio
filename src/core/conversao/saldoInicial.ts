/**
 * SALDO INICIAL DO ANO
 * ------------------------------------------------------------------
 * Um lote único em 31/12 do ano anterior, com o código de histórico 74,
 * uma linha simples por conta: saldo devedor a débito, credor a crédito.
 * Conferir depois com o balancete do Protheus ou com a ECD (I155 inicial).
 * ------------------------------------------------------------------
 */
import type { ConfigEmpresa } from '../config/tipos'
import type { LoteDominio } from '../csv/dominio'
import { formatarMoeda } from '../util'
import { montarIndices, resolverConta } from './resolverConta'

export const CODIGO_HISTORICO_SALDO_INICIAL = 74

export interface SaldoConta {
  /** Reduzido da Domínio. */
  reduzido: string
  /** Positivo = devedor; negativo = credor. Em centavos. */
  saldoCentavos: number
}

export interface SaldoProtheus {
  contaProtheus: string
  /** Positivo = devedor; negativo = credor. Em centavos. */
  saldoCentavos: number
  /** Item Contábil, quando o saldo for aberto por item. */
  item?: string
}

/**
 * Converte saldos de contas Protheus em saldos por reduzido Domínio,
 * somando contas que caem no mesmo reduzido. Contas sem de/para vão para
 * `pendencias` (e bloqueiam o lote).
 */
export function saldosParaDominio(config: ConfigEmpresa, saldos: SaldoProtheus[], ano: number) {
  const ix = montarIndices(config)
  const porReduzido = new Map<string, number>()
  const pendencias: string[] = []
  for (const s of saldos) {
    const r = resolverConta(ix, s.contaProtheus, s.item ?? '', ano)
    if (r.nivel === 'VERMELHO' || !r.reduzido) {
      pendencias.push(...r.mensagens)
      continue
    }
    porReduzido.set(r.reduzido, (porReduzido.get(r.reduzido) ?? 0) + s.saldoCentavos)
  }
  return {
    saldos: [...porReduzido.entries()].map(([reduzido, saldoCentavos]) => ({ reduzido, saldoCentavos })),
    pendencias,
  }
}

/**
 * Monta o lote de saldo inicial do `ano` (data 31/12 do ano anterior).
 * Lança erro se os saldos não fecharem (devedores ≠ credores).
 */
export function loteSaldoInicial(saldos: SaldoConta[], ano: number): LoteDominio {
  const data = `${ano - 1}-12-31`
  const linhas = saldos
    .filter((s) => s.saldoCentavos !== 0)
    .map((s) => ({
      data,
      contaDebito: s.saldoCentavos > 0 ? s.reduzido : undefined,
      contaCredito: s.saldoCentavos < 0 ? s.reduzido : undefined,
      valorCentavos: Math.abs(s.saldoCentavos),
      codigoHistorico: CODIGO_HISTORICO_SALDO_INICIAL,
      complemento: `SALDO INICIAL ${ano}`,
    }))
  const devedor = linhas.filter((l) => l.contaDebito).reduce((s, l) => s + l.valorCentavos, 0)
  const credor = linhas.filter((l) => l.contaCredito).reduce((s, l) => s + l.valorCentavos, 0)
  if (devedor !== credor) {
    throw new Error(`Saldo inicial não fecha: devedores ${formatarMoeda(devedor)} × credores ${formatarMoeda(credor)}`)
  }
  return { linhas }
}
