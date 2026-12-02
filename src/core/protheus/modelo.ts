/**
 * MODELO DE DADOS DO PROTHEUS (CTBA102)
 * ------------------------------------------------------------------
 * Cada linha da planilha vira uma LinhaProtheus. As linhas de um mesmo
 * documento (Data + Lote + SubLote + Doc) formam um lançamento.
 * ------------------------------------------------------------------
 */

/** Tipo Lcto do Protheus. */
export type TipoLancamento = 'DEBITO' | 'CREDITO' | 'DOBRADA' | 'CONT_HIST'

export interface LinhaProtheus {
  /** Número da linha na planilha original (rastreabilidade). */
  linhaPlanilha: number
  filial: string
  /** "aaaa-mm-dd" */
  data: string
  lote: string
  sublote: string
  doc: string
  /** Coluna "Linha" do Protheus (sequência dentro do documento). */
  linha: string
  moeda: string
  tipo: TipoLancamento
  contaDebito: string
  contaCredito: string
  /** Valor em centavos. */
  valorCentavos: number
  /** Histórico já com as continuações (Cont.Hist) concatenadas. */
  historico: string
  itemDebito: string
  itemCredito: string
  /** Linhas Cont.Hist que foram juntadas a esta (números da planilha). */
  continuacoes: number[]
}

export interface DocumentoProtheus {
  /** Chave única: data|lote|sublote|doc */
  chave: string
  data: string
  lote: string
  sublote: string
  doc: string
  linhas: LinhaProtheus[]
}

export const chaveDocumento = (l: Pick<LinhaProtheus, 'data' | 'lote' | 'sublote' | 'doc'>) =>
  `${l.data}|${l.lote}|${l.sublote}|${l.doc}`
