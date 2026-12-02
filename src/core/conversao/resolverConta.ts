/**
 * RESOLUÇÃO DE CONTA: conta Protheus → reduzido Domínio
 * ------------------------------------------------------------------
 * Regra de ouro: NUNCA presumir. Se não há de/para aprovado, a conta fica
 * em vermelho e bloqueia o arquivo final.
 *
 * Ordem de decisão:
 *  1. Mapa por Item Contábil (ex.: fornecedores);
 *  2. De/para comum (com status);
 *  3. Em todos os casos, o reduzido precisa existir no plano da Domínio e
 *     ser ANALÍTICO.
 * A despesa de depreciação (mapa por contrapartida) é tratada em
 * depreciacao.ts, porque depende das outras linhas do documento.
 * ------------------------------------------------------------------
 */
import type { ConfigEmpresa, ContaDominio, RegraDePara } from '../config/tipos'

export type Nivel = 'VERDE' | 'AMARELO' | 'VERMELHO'

export interface Resolucao {
  reduzido?: string
  nivel: Nivel
  mensagens: string[]
}

/** Índices montados uma vez por conversão, para busca rápida. */
export interface Indices {
  plano: Map<string, ContaDominio>
  depara: Map<string, RegraDePara>
  config: ConfigEmpresa
}

export function montarIndices(config: ConfigEmpresa): Indices {
  return {
    plano: new Map(config.plano.map((c) => [c.reduzido, c])),
    depara: new Map(config.depara.map((r) => [r.contaProtheus, r])),
    config,
  }
}

const PESO: Record<Nivel, number> = { VERDE: 0, AMARELO: 1, VERMELHO: 2 }
export const piorNivel = (...n: Nivel[]): Nivel => n.reduce((a, b) => (PESO[b] > PESO[a] ? b : a), 'VERDE')

/** Confere se o reduzido existe e é analítico. */
export function validarReduzido(ix: Indices, reduzido: string, origem: string): Resolucao {
  const conta = ix.plano.get(reduzido)
  if (!conta) return { nivel: 'VERMELHO', mensagens: [`${origem}: reduzido ${reduzido} não existe no plano da Domínio`] }
  if (!conta.analitica) {
    return { nivel: 'VERMELHO', mensagens: [`${origem}: reduzido ${reduzido} (${conta.nome}) é conta sintética`] }
  }
  return { reduzido, nivel: 'VERDE', mensagens: [] }
}

/**
 * Resolve uma conta Protheus.
 * @param item Item Contábil do lado correspondente (débito ou crédito).
 * @param ano  Ano do lançamento (para o mapa por item).
 */
export function resolverConta(ix: Indices, contaProtheus: string, item: string, ano: number): Resolucao {
  // 1. Mapa por Item Contábil
  const mapa = ix.config.mapasItem.find((m) => m.contaProtheus === contaProtheus)
  if (mapa) {
    if (ano < mapa.anoIndividualizacao) {
      if (!mapa.contaGenerica) {
        return {
          nivel: 'VERMELHO',
          mensagens: [`Conta ${contaProtheus}: ano ${ano} é anterior à individualização e não há conta genérica no MapaItem`],
        }
      }
      return validarReduzido(ix, mapa.contaGenerica, `Conta ${contaProtheus} (ano ${ano}, conta genérica)`)
    }
    const individual = item ? mapa.itens[item] : undefined
    if (individual) return validarReduzido(ix, individual, `Conta ${contaProtheus}, item ${item}`)
    if (!mapa.contaGenerica) {
      return {
        nivel: 'VERMELHO',
        mensagens: [
          item
            ? `Conta ${contaProtheus}: item ${item} sem conta individual e sem conta genérica cadastrada no MapaItem`
            : `Conta ${contaProtheus} sem Item Contábil e sem conta genérica cadastrada no MapaItem`,
        ],
      }
    }
    const r = validarReduzido(ix, mapa.contaGenerica, `Conta ${contaProtheus}`)
    return {
      ...r,
      nivel: piorNivel(r.nivel, 'AMARELO'),
      mensagens: [
        ...r.mensagens,
        item
          ? `Item ${item} sem conta individual na Domínio: lançado na conta genérica ${mapa.contaGenerica}`
          : `Conta ${contaProtheus} sem Item Contábil: lançado na conta genérica ${mapa.contaGenerica}`,
      ],
    }
  }

  // 2. De/para comum
  const regra = ix.depara.get(contaProtheus)
  if (!regra || regra.status === 'PENDENTE' || !regra.reduzido) {
    return { nivel: 'VERMELHO', mensagens: [`Conta ${contaProtheus} sem de/para aprovado`] }
  }
  const r = validarReduzido(ix, regra.reduzido, `Conta ${contaProtheus}`)
  if (regra.status === 'A_CONFIRMAR') {
    return {
      ...r,
      nivel: piorNivel(r.nivel, 'AMARELO'),
      mensagens: [...r.mensagens, `De/para da conta ${contaProtheus} → ${regra.reduzido} está A CONFIRMAR`],
    }
  }
  return r
}
