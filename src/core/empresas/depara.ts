/**
 * OPERAÇÕES NO DE/PARA (puras: recebem a configuração e devolvem outra)
 * ------------------------------------------------------------------
 * Regras de governança:
 *  - aprovar (DIRETO/APROVADO) grava quem aprovou e quando;
 *  - voltar para A_CONFIRMAR/PENDENTE apaga a aprovação anterior;
 *  - copiar de outra empresa NUNCA aprova: tudo chega A_CONFIRMAR ou
 *    PENDENTE, porque o plano da outra empresa pode ser diferente.
 * Nunca presumimos uma conta: o que não casa fica PENDENTE.
 * ------------------------------------------------------------------
 */
import type { ConfigEmpresa, ContaDominio, RegraDePara, StatusDePara } from '../config/tipos'
import { normalizarTexto } from '../util'

export const STATUS_APROVADOS: StatusDePara[] = ['DIRETO', 'APROVADO']

export interface Autor {
  nome: string
  email: string
}

const hoje = () => new Date().toISOString().slice(0, 10)

/**
 * Altera uma linha do de/para. Se o status for de aprovação, carimba o
 * autor; senão, limpa o carimbo. Reduzido vazio força PENDENTE.
 */
export function editarRegra(
  regra: RegraDePara,
  mudanca: Partial<Pick<RegraDePara, 'reduzido' | 'status' | 'criterio' | 'descricao'>>,
  autor: Autor,
  data = hoje(),
): RegraDePara {
  const nova: RegraDePara = { ...regra, ...mudanca }
  if (!nova.reduzido) nova.status = 'PENDENTE'
  if (STATUS_APROVADOS.includes(nova.status)) {
    const mudouAlgo = nova.reduzido !== regra.reduzido || nova.status !== regra.status || !regra.aprovadoPor
    if (mudouAlgo) {
      nova.aprovadoPor = autor.email
      nova.aprovadoEm = data
    }
  } else {
    delete nova.aprovadoPor
    delete nova.aprovadoEm
  }
  return nova
}

/**
 * Inclui no de/para, como PENDENTE, as contas Protheus usadas no movimento
 * que ainda não têm linha. Devolve a configuração nova e quantas entraram.
 */
export function incluirContasPendentes(
  config: ConfigEmpresa,
  contas: { conta: string; descricao?: string }[],
): { config: ConfigEmpresa; incluidas: number } {
  const existentes = new Set(config.depara.map((r) => r.contaProtheus))
  const doMapa = new Set([...config.mapasItem, ...config.mapasDepreciacao].map((m) => m.contaProtheus))
  const novas: RegraDePara[] = []
  for (const { conta, descricao } of contas) {
    if (!conta || existentes.has(conta) || doMapa.has(conta)) continue
    existentes.add(conta)
    novas.push({ contaProtheus: conta, descricao, reduzido: '', status: 'PENDENTE' })
  }
  return { config: { ...config, depara: ordenar([...config.depara, ...novas]) }, incluidas: novas.length }
}

export const ordenar = (d: RegraDePara[]) => [...d].sort((a, b) => a.contaProtheus.localeCompare(b.contaProtheus))

export interface ResultadoCopia {
  depara: RegraDePara[]
  /** Copiadas com a mesma conta no plano destino (mesma classificação e nome). */
  aConfirmar: number
  /** Sem conta equivalente no plano destino: entram PENDENTE. */
  pendentes: number
  /** Já existiam no destino: mantidas como estavam. */
  mantidas: number
}

/**
 * Copia o de/para de outra empresa. Para cada conta Protheus:
 *  1. se o destino já tem a linha, mantém a do destino;
 *  2. procura no plano DESTINO a conta de mesma classificação da conta
 *     escolhida na origem; se o nome também bate, entra A_CONFIRMAR com o
 *     reduzido do destino (que pode ser outro número);
 *  3. senão, entra PENDENTE, com o critério explicando de onde veio.
 */
export function copiarDePara(
  origem: ConfigEmpresa,
  destino: ConfigEmpresa,
  nomeOrigem: string,
): ResultadoCopia {
  const planoOrigem = new Map(origem.plano.map((c) => [c.reduzido, c]))
  const porClassificacao = new Map(destino.plano.map((c) => [c.classificacao, c]))
  const jaExiste = new Set(destino.depara.map((r) => r.contaProtheus))
  let aConfirmar = 0
  let pendentes = 0
  let mantidas = 0
  const copiadas: RegraDePara[] = []

  for (const r of origem.depara) {
    if (jaExiste.has(r.contaProtheus)) {
      mantidas++
      continue
    }
    const contaOrigem = r.reduzido ? planoOrigem.get(r.reduzido) : undefined
    const equivalente = contaOrigem ? porClassificacao.get(contaOrigem.classificacao) : undefined
    const mesmoNome = equivalente && contaOrigem && normalizarTexto(equivalente.nome) === normalizarTexto(contaOrigem.nome)
    if (equivalente && mesmoNome && equivalente.analitica) {
      aConfirmar++
      copiadas.push({
        contaProtheus: r.contaProtheus,
        descricao: r.descricao,
        reduzido: equivalente.reduzido,
        status: 'A_CONFIRMAR',
        criterio: `Copiado de ${nomeOrigem} (${contaOrigem.classificacao} ${contaOrigem.nome})`,
      })
    } else {
      pendentes++
      copiadas.push({
        contaProtheus: r.contaProtheus,
        descricao: r.descricao,
        reduzido: '',
        status: 'PENDENTE',
        criterio: contaOrigem
          ? `Em ${nomeOrigem}: ${contaOrigem.classificacao} ${contaOrigem.nome}. Sem conta igual neste plano.`
          : `Em ${nomeOrigem} também estava sem conta.`,
      })
    }
  }
  return { depara: ordenar([...destino.depara, ...copiadas]), aConfirmar, pendentes, mantidas }
}

/** Contagem por status, para o painel. */
export function resumoDePara(depara: RegraDePara[]): Record<StatusDePara, number> {
  const r: Record<StatusDePara, number> = { DIRETO: 0, APROVADO: 0, A_CONFIRMAR: 0, PENDENTE: 0 }
  depara.forEach((d) => r[d.status]++)
  return r
}

/** Contas analíticas do plano, para a lista de escolha do reduzido. */
export const contasAnaliticas = (plano: ContaDominio[]) => plano.filter((c) => c.analitica)
