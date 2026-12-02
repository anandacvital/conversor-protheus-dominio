/**
 * REGISTRO DE NFs LIQUIDADAS POR DESCONTO (e estorno entre meses)
 * ------------------------------------------------------------------
 * Situação real: a mesma NF é quitada no Protheus por "desconto 100%" E
 * também paga/recebida pelo banco. Para não contar duas vezes:
 *   - desconto e pagamento no MESMO mês  → o desconto não é importado;
 *   - desconto num mês ANTERIOR (já importado) → gera o ESTORNO do desconto.
 *
 * Para saber o que aconteceu em meses anteriores, o sistema guarda no Drive
 * o registro `registro_nfs_liquidadas.json`:
 *   { cli: { "<nf>": { data, periodo } }, forn: { ... } }
 *
 * Idempotência (reprocessar o mesmo mês dá o mesmo resultado):
 *   ao processar o mês M, só contam como "já importados" os registros de
 *   meses ANTERIORES a M. Registros do próprio mês M são tratados como
 *   "mesmo mês", não importa quantas vezes o mês seja reprocessado.
 *   Gravar o mesmo desconto de novo não altera nada.
 *
 * Tudo aqui é genérico: as contas do estorno vêm da configuração da empresa.
 * ------------------------------------------------------------------
 */
import type { LinhaDominio } from '../csv/dominio'
import { periodoDe } from '../util'

export type LadoNf = 'cli' | 'forn'

export interface RegistroLiquidacao {
  /** Data do desconto ("aaaa-mm-dd"). */
  data: string
  /** Mês em que o desconto foi lançado ("aaaa-mm"). */
  periodo: string
}

export interface RegistroNfs {
  cli: Record<string, RegistroLiquidacao>
  forn: Record<string, RegistroLiquidacao>
}

export const registroVazio = (): RegistroNfs => ({ cli: {}, forn: {} })

/**
 * Registra um desconto. Devolve um NOVO registro (não altera o original).
 * Se a NF já estava registrada, mantém o registro mais antigo.
 */
export function registrarDesconto(reg: RegistroNfs, lado: LadoNf, nf: string, data: string): RegistroNfs {
  const atual = reg[lado][nf]
  if (atual && atual.data <= data) return reg
  return { ...reg, [lado]: { ...reg[lado], [nf]: { data, periodo: periodoDe(data) } } }
}

export type DecisaoPagamento =
  /** Nenhum desconto registrado para esta NF: segue normal. */
  | { acao: 'NORMAL' }
  /** Desconto no mesmo mês: o lançamento de desconto NÃO deve ser importado. */
  | { acao: 'NAO_IMPORTAR_DESCONTO'; desconto: RegistroLiquidacao }
  /** Desconto em mês anterior (já importado): gerar estorno. */
  | { acao: 'ESTORNAR_DESCONTO'; desconto: RegistroLiquidacao }

/**
 * Decide o que fazer quando a NF é paga ou recebida pelo banco.
 * @param periodoProcessado mês sendo convertido ("aaaa-mm").
 */
export function avaliarPagamento(reg: RegistroNfs, lado: LadoNf, nf: string, periodoProcessado: string): DecisaoPagamento {
  const desconto = reg[lado][nf]
  if (!desconto || desconto.periodo > periodoProcessado) return { acao: 'NORMAL' }
  if (desconto.periodo === periodoProcessado) return { acao: 'NAO_IMPORTAR_DESCONTO', desconto }
  return { acao: 'ESTORNAR_DESCONTO', desconto }
}

/** Contas (reduzidos) do lançamento ORIGINAL de desconto, para inverter no estorno. */
export interface ContasDesconto {
  /** Conta debitada no desconto original. */
  debitoOriginal: string
  /** Conta creditada no desconto original. */
  creditoOriginal: string
}

/** Estorno = lançamento original invertido, em partida dobrada. */
export function linhaEstorno(
  contas: ContasDesconto,
  nf: string,
  valorCentavos: number,
  data: string,
  desconto: RegistroLiquidacao,
): LinhaDominio {
  return {
    data,
    contaDebito: contas.creditoOriginal,
    contaCredito: contas.debitoOriginal,
    valorCentavos,
    complemento: `ESTORNO DESCONTO NF ${nf} LANCADO EM ${desconto.data.split('-').reverse().join('/')}`,
  }
}
