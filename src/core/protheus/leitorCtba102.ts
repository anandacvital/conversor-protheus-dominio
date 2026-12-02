/**
 * LEITOR DO CTBA102 ("Listagem do Browse" exportada em xlsx)
 * ------------------------------------------------------------------
 * Recebe a planilha já aberta como uma tabela (lista de linhas, cada linha
 * uma lista de células) — quem abre o xlsx é a tela. Assim este leitor é
 * testável sem arquivo real.
 *
 * Regras:
 *  - linhas 1 e 2 são cabeçalho; os dados começam na linha 3;
 *  - "Cont.Hist" NÃO vira lançamento: o texto é juntado ao histórico da
 *    linha anterior;
 *  - linhas totalmente vazias são ignoradas;
 *  - qualquer linha que não dê para entender vira ERRO (nunca é descartada
 *    em silêncio) — a conferência "nenhuma linha perdida" depende disso.
 * ------------------------------------------------------------------
 */
import { normalizarTexto, paraCentavos, paraDataIso, somenteDigitos } from '../util'
import { chaveDocumento, type DocumentoProtheus, type LinhaProtheus, type TipoLancamento } from './modelo'

/** Posição (base 0) de cada coluna. Padrão = leiaute descrito na especificação. */
export interface ColunasCtba102 {
  filial: number
  data: number
  lote: number
  sublote: number
  doc: number
  linha: number
  moeda: number
  tipo: number
  contaDebito: number
  contaCredito: number
  valor: number
  historico: number
  itemDebito: number
  itemCredito: number
}

export const COLUNAS_PADRAO: ColunasCtba102 = {
  filial: 0, data: 1, lote: 2, sublote: 3, doc: 4, linha: 5, moeda: 6, tipo: 7,
  contaDebito: 8, contaCredito: 9, valor: 10, historico: 11, itemDebito: 14, itemCredito: 15,
}

/** Tamanho do histórico no Protheus: o texto vem quebrado em pedaços deste tamanho. */
export const TAMANHO_HISTORICO_PROTHEUS = 40

export interface ErroLeitura {
  linhaPlanilha: number
  mensagem: string
}

export interface ResultadoLeitura {
  /** Linhas de lançamento (sem as Cont.Hist, que foram juntadas). */
  linhas: LinhaProtheus[]
  documentos: DocumentoProtheus[]
  /** Quantidade de linhas Cont.Hist juntadas a outras. */
  totalContHist: number
  /** Total de linhas com conteúdo lidas da planilha. */
  totalLidas: number
  erros: ErroLeitura[]
}

/** "Partida Dobrada" → DOBRADA etc. Devolve null se não reconhecer. */
export function lerTipo(valor: unknown): TipoLancamento | null {
  const t = normalizarTexto(valor).replace(/[^A-Z]/g, '')
  if (t.startsWith('DEBITO')) return 'DEBITO'
  if (t.startsWith('CREDITO')) return 'CREDITO'
  if (t.includes('DOBRADA')) return 'DOBRADA'
  if (t.startsWith('CONTHIST') || t.includes('CONTINUACAO')) return 'CONT_HIST'
  return null
}

const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v))

/**
 * Lote, SubLote, Doc e Linha são códigos com zeros à esquerda ("008850").
 * Se a planilha os trouxer como número (8850), os zeros são recolocados.
 */
const codigo = (v: unknown, tamanho: number) => {
  const t = texto(v).trim()
  return /^\d+$/.test(t) ? t.padStart(tamanho, '0') : t
}

/**
 * Junta a continuação ao histórico. Se o pedaço anterior tem exatamente 40
 * caracteres, o Protheus cortou no meio do texto: junta direto. Senão, o
 * espaço final foi perdido na exportação: junta com espaço.
 * (Ponto a confirmar com arquivo real na Etapa 1.)
 */
export function juntarHistorico(anterior: string, ultimoPedaco: string, continuacao: string): string {
  const cont = continuacao.replace(/\s+$/, '')
  if (!cont.trim()) return anterior
  return ultimoPedaco.length >= TAMANHO_HISTORICO_PROTHEUS
    ? anterior + cont
    : anterior.replace(/\s+$/, '') + ' ' + cont.replace(/^\s+/, '')
}

export function lerCtba102(tabela: unknown[][], colunas: ColunasCtba102 = COLUNAS_PADRAO): ResultadoLeitura {
  const linhas: LinhaProtheus[] = []
  const erros: ErroLeitura[] = []
  let totalContHist = 0
  let totalLidas = 0
  let ultimoPedaco = ''

  for (let i = 2; i < tabela.length; i++) {
    const r = tabela[i] ?? []
    const linhaPlanilha = i + 1
    if (r.every((c) => texto(c).trim() === '')) continue
    totalLidas++

    const tipo = lerTipo(r[colunas.tipo])
    const histBruto = texto(r[colunas.historico])

    if (tipo === 'CONT_HIST') {
      const anterior = linhas[linhas.length - 1]
      if (!anterior) {
        erros.push({ linhaPlanilha, mensagem: 'Cont.Hist sem lançamento anterior' })
        continue
      }
      anterior.historico = juntarHistorico(anterior.historico, ultimoPedaco, histBruto)
      anterior.continuacoes.push(linhaPlanilha)
      ultimoPedaco = histBruto
      totalContHist++
      continue
    }

    const data = paraDataIso(r[colunas.data])
    const valor = paraCentavos(r[colunas.valor])
    const contaDebito = somenteDigitos(r[colunas.contaDebito])
    const contaCredito = somenteDigitos(r[colunas.contaCredito])

    const problemas: string[] = []
    if (!tipo) problemas.push(`Tipo Lcto não reconhecido: "${texto(r[colunas.tipo])}"`)
    if (!data) problemas.push(`data inválida: "${texto(r[colunas.data])}"`)
    if (valor === null) problemas.push(`valor inválido: "${texto(r[colunas.valor])}"`)
    if (tipo === 'DEBITO' && !contaDebito) problemas.push('lançamento a débito sem conta débito')
    if (tipo === 'CREDITO' && !contaCredito) problemas.push('lançamento a crédito sem conta crédito')
    if (tipo === 'DOBRADA' && (!contaDebito || !contaCredito)) problemas.push('partida dobrada sem as duas contas')
    if (problemas.length) {
      erros.push({ linhaPlanilha, mensagem: problemas.join('; ') })
      continue
    }

    linhas.push({
      linhaPlanilha,
      filial: texto(r[colunas.filial]).trim(),
      data: data!,
      lote: codigo(r[colunas.lote], 6),
      sublote: codigo(r[colunas.sublote], 3),
      doc: codigo(r[colunas.doc], 6),
      linha: codigo(r[colunas.linha], 3),
      moeda: texto(r[colunas.moeda]).trim(),
      tipo: tipo!,
      // Partida simples: só uma conta vale, mesmo que a outra venha preenchida.
      contaDebito: tipo === 'CREDITO' ? '' : contaDebito,
      contaCredito: tipo === 'DEBITO' ? '' : contaCredito,
      valorCentavos: valor!,
      historico: histBruto.replace(/\s+$/, ''),
      itemDebito: texto(r[colunas.itemDebito]).trim(),
      itemCredito: texto(r[colunas.itemCredito]).trim(),
      continuacoes: [],
    })
    ultimoPedaco = histBruto
  }

  return { linhas, documentos: agruparDocumentos(linhas), totalContHist, totalLidas, erros }
}

/** Agrupa as linhas por Data + Lote + SubLote + Doc, mantendo a ordem do arquivo. */
export function agruparDocumentos(linhas: LinhaProtheus[]): DocumentoProtheus[] {
  const mapa = new Map<string, DocumentoProtheus>()
  for (const l of linhas) {
    const chave = chaveDocumento(l)
    let d = mapa.get(chave)
    if (!d) {
      d = { chave, data: l.data, lote: l.lote, sublote: l.sublote, doc: l.doc, linhas: [] }
      mapa.set(chave, d)
    }
    d.linhas.push(l)
  }
  return [...mapa.values()]
}
