/**
 * APLICAR A REVISÃO SOBRE A CONVERSÃO
 * ------------------------------------------------------------------
 * Junta três coisas: a conversão automática (motor), as decisões do
 * rascunho e os lançamentos avulsos. Devolve, para cada documento, a sua
 * SITUAÇÃO na revisão e diz se o arquivo final pode ser gerado.
 *
 *   OK         verde: convertido por regra aprovada, não precisa de ação;
 *   APROVADO   era amarelo e uma pessoa aprovou;
 *   A_DECIDIR  amarelo ainda sem decisão;
 *   BLOQUEADO  vermelho: só sai trocando a conta ou excluindo;
 *   EXCLUIDO   cinza: excluído por regra ou por decisão, sempre com motivo.
 *
 * O arquivo final exige: nenhuma conferência falhando, nenhum BLOQUEADO e
 * nenhum A_DECIDIR. Vermelho NUNCA pode ser aprovado.
 * ------------------------------------------------------------------
 */
import type { ConfigEmpresa } from '../config/tipos'
import { conferir, type Conferencias } from '../conversao/conferencias'
import { converterDocumentos, type DocumentoConvertido, type OpcoesConversao } from '../conversao/converter'
import { montarIndices, validarReduzido } from '../conversao/resolverConta'
import { montarComplemento } from '../csv/historico'
import type { LoteDominio } from '../csv/dominio'
import type { ResultadoLeitura } from '../protheus/leitorCtba102'
import type { Rascunho } from './modelo'

export type Situacao = 'OK' | 'APROVADO' | 'A_DECIDIR' | 'BLOQUEADO' | 'EXCLUIDO'

export const ROTULO_SITUACAO: Record<Situacao, string> = {
  OK: 'OK',
  APROVADO: 'Aprovado',
  A_DECIDIR: 'A decidir',
  BLOQUEADO: 'Bloqueado',
  EXCLUIDO: 'Excluído',
}

export interface DocumentoRevisado {
  dc: DocumentoConvertido
  situacao: Situacao
  /** Aprovação registrada que deixou de valer porque o documento mudou. */
  aprovacaoVencida?: boolean
}

export interface AvulsoConvertido {
  id: string
  lote: LoteDominio
  /** Problemas de conta (reduzido inexistente ou sintético). */
  erros: string[]
}

export interface ResultadoRevisao {
  documentos: DocumentoRevisado[]
  avulsos: AvulsoConvertido[]
  conf: Conferencias
  contagem: Record<Situacao, number>
  /** Motivos que impedem o arquivo final (conferências + decisões faltando). */
  bloqueios: string[]
  podeGerarFinal: boolean
  /** Lotes na ordem do arquivo: documentos convertidos e depois os avulsos. */
  lotes: LoteDominio[]
}

/** Contas e valores do documento convertido: muda se a conversão mudar. */
export function assinaturaDocumento(dc: DocumentoConvertido): string {
  return JSON.stringify(dc.lotes.map((l) => l.linhas.map((x) => [x.contaDebito ?? '', x.contaCredito ?? '', x.valorCentavos])))
}

/** Opções do motor que vêm do rascunho (trocas de conta e exclusões). */
export function opcoesDoRascunho(r: Rascunho): Pick<OpcoesConversao, 'trocas' | 'exclusoes'> {
  return {
    trocas: Object.fromEntries(Object.entries(r.trocas).map(([k, t]) => [k, { reduzido: t.reduzido, por: t.por }])),
    exclusoes: Object.fromEntries(Object.entries(r.exclusoes).map(([k, e]) => [k, { motivo: e.motivo, por: e.por }])),
  }
}

export function situacaoDe(dc: DocumentoConvertido, r: Rascunho): DocumentoRevisado {
  if (dc.status === 'CINZA') return { dc, situacao: 'EXCLUIDO' }
  if (dc.status === 'VERMELHO') return { dc, situacao: 'BLOQUEADO' }
  if (dc.status === 'VERDE') return { dc, situacao: 'OK' }
  const ap = r.aprovacoes[dc.documento.chave]
  if (!ap) return { dc, situacao: 'A_DECIDIR' }
  if (ap.assinatura !== assinaturaDocumento(dc)) return { dc, situacao: 'A_DECIDIR', aprovacaoVencida: true }
  return { dc, situacao: 'APROVADO' }
}

/** Lançamento avulso → lote da Domínio (dobrada em lote próprio). */
export function converterAvulsos(config: ConfigEmpresa, r: Rascunho): AvulsoConvertido[] {
  const ix = montarIndices(config)
  return r.avulsos.map((a) => {
    const erros: string[] = []
    for (const [red, lado] of [[a.contaDebito, 'débito'], [a.contaCredito, 'crédito']] as const) {
      const v = validarReduzido(ix, red, `Avulso, conta ${lado}`)
      erros.push(...v.mensagens)
    }
    if (a.valorCentavos <= 0) erros.push('Avulso com valor zero ou negativo')
    const complemento = montarComplemento(a.historico, ' - AVULSO REVISAO', config.regras.limiteComplemento).texto
    return {
      id: a.id,
      erros,
      lote: { linhas: [{ data: a.data, contaDebito: a.contaDebito, contaCredito: a.contaCredito, valorCentavos: a.valorCentavos, complemento }] },
    }
  })
}

export function processarRevisao(
  config: ConfigEmpresa,
  leitura: ResultadoLeitura,
  rascunho: Rascunho,
  opcoes: Omit<OpcoesConversao, 'trocas' | 'exclusoes'> = {},
): ResultadoRevisao {
  const docs = converterDocumentos(config, leitura.documentos, { ...opcoes, ...opcoesDoRascunho(rascunho) })
  const documentos = docs.map((dc) => situacaoDe(dc, rascunho))
  const avulsos = converterAvulsos(config, rascunho)

  // Os avulsos entram nas conferências de lote e de conta Domínio como
  // documentos sem linhas do Protheus (não mexem na contagem de linhas).
  const docsAvulsos: DocumentoConvertido[] = avulsos.map((a) => ({
    documento: { chave: `AVULSO|${a.id}`, data: a.lote.linhas[0].data, lote: 'AVULSO', sublote: '', doc: a.id, linhas: [] },
    status: a.erros.length ? 'VERMELHO' : 'VERDE',
    linhasExcluidas: [],
    mensagens: a.erros.map((texto) => ({ nivel: 'VERMELHO' as const, texto })),
    partidas: [],
    lotes: a.erros.length ? [] : [a.lote],
    ehApuracao: false,
  }))
  const conf = conferir(leitura, [...docs, ...docsAvulsos])

  const contagem: Record<Situacao, number> = { OK: 0, APROVADO: 0, A_DECIDIR: 0, BLOQUEADO: 0, EXCLUIDO: 0 }
  documentos.forEach((d) => contagem[d.situacao]++)

  const bloqueios = [...conf.bloqueios]
  if (contagem.A_DECIDIR) bloqueios.push(`${contagem.A_DECIDIR} documento(s) em amarelo aguardando decisão (aprovar ou excluir)`)
  avulsos.filter((a) => a.erros.length).forEach((a) => bloqueios.push(`Avulso ${a.id}: ${a.erros.join('; ')}`))

  return {
    documentos,
    avulsos,
    conf,
    contagem,
    bloqueios,
    podeGerarFinal: bloqueios.length === 0,
    lotes: [...docs.flatMap((d) => d.lotes), ...docsAvulsos.flatMap((d) => d.lotes)],
  }
}

/** Nível de cor para a planilha e a tela. */
export const corDaSituacao = (s: Situacao): 'VERDE' | 'AMARELO' | 'VERMELHO' | 'CINZA' =>
  s === 'OK' || s === 'APROVADO' ? 'VERDE' : s === 'A_DECIDIR' ? 'AMARELO' : s === 'BLOQUEADO' ? 'VERMELHO' : 'CINZA'

