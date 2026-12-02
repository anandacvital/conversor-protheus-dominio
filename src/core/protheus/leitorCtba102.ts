/**
 * LEITOR DO CTBA102 ("Listagem do Browse" exportada em xlsx)
 * ------------------------------------------------------------------
 * Recebe a planilha já aberta como uma tabela (lista de linhas, cada linha
 * uma lista de células) — quem abre o xlsx é a tela. Assim este leitor é
 * testável sem arquivo real.
 *
 * Regras:
 *  - o cabeçalho é LOCALIZADO pelos nomes (Filial, Data, Tipo Lcto) nas
 *    primeiras linhas: há exportações com a linha de título ("Listagem do
 *    Browse") e outras sem ela. As colunas são mapeadas pelo nome; se uma
 *    coluna obrigatória não for encontrada, nada é lido e o erro aparece;
 *  - os dados começam na linha seguinte ao cabeçalho;
 *  - "Cont.Hist" NÃO vira lançamento: o texto é juntado ao histórico da
 *    linha anterior;
 *  - linhas totalmente vazias são ignoradas;
 *  - qualquer linha que não dê para entender vira ERRO (nunca é descartada
 *    em silêncio) — a conferência "nenhuma linha perdida" depende disso.
 * ------------------------------------------------------------------
 */
import { normalizarTexto, paraCentavos, paraDataIso, somenteDigitos } from '../util'
import { chaveDocumento, type DocumentoProtheus, type LinhaProtheus, type TipoLancamento } from './modelo'

/** Posição (base 0) de cada coluna (-1 = coluna opcional ausente). */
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

/**
 * Nome exato de cada coluna no CTBA102 ("Listagem do Browse"), já sem
 * acento e em maiúsculas. Conferido em exportações reais: mesmas 26 colunas,
 * mesma ordem; só muda a linha do cabeçalho (1 ou 2).
 */
const NOME_EXATO: Record<keyof ColunasCtba102, string> = {
  filial: 'FILIAL', data: 'DATA LCTO', lote: 'NUMERO LOTE', sublote: 'SUB LOTE', doc: 'NUMERO DOC',
  linha: 'NUMERO LINHA', moeda: 'MOEDA LANCTO', tipo: 'TIPO LCTO', contaDebito: 'CTA DEBITO',
  contaCredito: 'CTA CREDITO', valor: 'VALOR', historico: 'HIST LANC', itemDebito: 'ITEM CONTA D',
  itemCredito: 'ITEM CONTA C',
}

/**
 * Alternativa, se o nome exato não existir (outra versão do Protheus):
 * reconhecimento por palavras. Vale a PRIMEIRA coluna que satisfizer a regra.
 */
const RECONHECER: Record<keyof ColunasCtba102, (n: string) => boolean> = {
  filial: (n) => n === 'FILIAL',
  data: (n) => n.startsWith('DATA') || n.startsWith('DT '),
  sublote: (n) => /SUB\s*-?\s*LOTE/.test(n),
  lote: (n) => /\bLOTE\b/.test(n) && !/SUB/.test(n),
  doc: (n) => /\bDOC/.test(n),
  linha: (n) => /\bLINHA\b/.test(n),
  moeda: (n) => /\bMOEDA/.test(n),
  tipo: (n) => /\bTIPO\b/.test(n),
  contaDebito: (n) => /^(CTA|CONTA)\b/.test(n) && /\bDEB/.test(n),
  contaCredito: (n) => /^(CTA|CONTA)\b/.test(n) && /\bCRED/.test(n),
  valor: (n) => n.startsWith('VALOR') || n.startsWith('VLR'),
  historico: (n) => /^HIST/.test(n),
  itemDebito: (n) => /^ITEM\b/.test(n) && /\b(D|DEB\w*)$/.test(n),
  itemCredito: (n) => /^ITEM\b/.test(n) && /\b(C|CRE?D\w*)$/.test(n),
}

/** Sem estas colunas não dá para converter: a leitura para com erro. */
const OBRIGATORIAS: (keyof ColunasCtba102)[] = [
  'data', 'lote', 'doc', 'tipo', 'contaDebito', 'contaCredito', 'valor', 'historico',
]

/** Nomes das colunas obrigatórias, para a mensagem de erro. */
const NOME_COLUNA: Record<keyof ColunasCtba102, string> = {
  filial: 'Filial', data: 'Data Lcto', lote: 'Lote', sublote: 'Sub Lote', doc: 'Documento', linha: 'Linha',
  moeda: 'Moeda', tipo: 'Tipo Lcto', contaDebito: 'Conta Débito', contaCredito: 'Conta Crédito',
  valor: 'Valor', historico: 'Histórico', itemDebito: 'Item Débito', itemCredito: 'Item Crédito',
}

/** Em quantas linhas do topo procurar o cabeçalho. */
const LINHAS_BUSCA_CABECALHO = 10

export interface Cabecalho {
  /** Índice (base 0) da linha do cabeçalho na planilha. */
  indice: number
  colunas: ColunasCtba102
}

/**
 * Procura o cabeçalho nas primeiras linhas: a primeira linha que tenha
 * Filial, uma coluna de Data e Tipo Lcto. Devolve null se não achar.
 */
export function localizarCabecalho(tabela: unknown[][]): Cabecalho | { erro: string } {
  for (let i = 0; i < Math.min(LINHAS_BUSCA_CABECALHO, tabela.length); i++) {
    const nomes = (tabela[i] ?? []).map((c) => normalizarTexto(c))
    const achou = (k: keyof ColunasCtba102) => {
      const exato = nomes.indexOf(NOME_EXATO[k])
      return exato >= 0 ? exato : nomes.findIndex((n) => n !== '' && RECONHECER[k](n))
    }
    if (achou('filial') < 0 || achou('data') < 0 || achou('tipo') < 0) continue
    const colunas = Object.fromEntries(
      (Object.keys(RECONHECER) as (keyof ColunasCtba102)[]).map((k) => [k, achou(k)]),
    ) as unknown as ColunasCtba102
    const faltam = OBRIGATORIAS.filter((k) => colunas[k] < 0)
    if (faltam.length) {
      return { erro: `Cabeçalho na linha ${i + 1}, mas faltam as colunas: ${faltam.map((k) => NOME_COLUNA[k]).join(', ')}` }
    }
    return { indice: i, colunas }
  }
  return {
    erro: `Cabeçalho do CTBA102 não encontrado nas ${LINHAS_BUSCA_CABECALHO} primeiras linhas (procurei Filial, Data e Tipo Lcto).`,
  }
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
  /** Linha (base 1) onde o cabeçalho foi encontrado; 0 se não encontrado. */
  linhaCabecalho: number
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
/** Célula de uma coluna opcional: vazia se a coluna não existe. */
const cel = (r: unknown[], i: number) => (i < 0 ? '' : r[i])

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

/**
 * @param colunas Só para testes ou leiautes especiais: força as posições.
 *                O cabeçalho continua sendo localizado pelos nomes.
 */
export function lerCtba102(tabela: unknown[][], colunasForcadas?: ColunasCtba102): ResultadoLeitura {
  const linhas: LinhaProtheus[] = []
  const erros: ErroLeitura[] = []
  let totalContHist = 0
  let totalLidas = 0
  let ultimoPedaco = ''

  const cab = localizarCabecalho(tabela)
  if ('erro' in cab) {
    // Nada é lido: todas as linhas com conteúdo contam como não lidas.
    const comConteudo = tabela.filter((r) => (r ?? []).some((c) => texto(c).trim() !== '')).length
    erros.push({ linhaPlanilha: 0, mensagem: cab.erro })
    return { linhas, documentos: [], totalContHist, totalLidas: comConteudo, linhaCabecalho: 0, erros }
  }
  const colunas = colunasForcadas ?? cab.colunas

  for (let i = cab.indice + 1; i < tabela.length; i++) {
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
      filial: texto(cel(r, colunas.filial)).trim(),
      data: data!,
      lote: codigo(r[colunas.lote], 6),
      sublote: codigo(cel(r, colunas.sublote), 3),
      doc: codigo(r[colunas.doc], 6),
      linha: codigo(cel(r, colunas.linha), 3),
      moeda: texto(cel(r, colunas.moeda)).trim(),
      tipo: tipo!,
      // Partida simples: só uma conta vale, mesmo que a outra venha preenchida.
      contaDebito: tipo === 'CREDITO' ? '' : contaDebito,
      contaCredito: tipo === 'DEBITO' ? '' : contaCredito,
      valorCentavos: valor!,
      historico: histBruto.replace(/\s+$/, ''),
      itemDebito: texto(cel(r, colunas.itemDebito)).trim(),
      itemCredito: texto(cel(r, colunas.itemCredito)).trim(),
      continuacoes: [],
    })
    ultimoPedaco = histBruto
  }

  return { linhas, documentos: agruparDocumentos(linhas), totalContHist, totalLidas, linhaCabecalho: cab.indice + 1, erros }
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
