/**
 * ABRIR E GERAR PLANILHAS NO NAVEGADOR (ExcelJS)
 * ------------------------------------------------------------------
 * Tudo acontece na memória da aba: o arquivo escolhido não é enviado a
 * nenhum servidor. Só aceita .xlsx (o formato de exportação do Protheus);
 * um .xls antigo precisa ser salvo como .xlsx no Excel antes.
 * A biblioteca de planilhas é grande: só é baixada quando for usada.
 * ------------------------------------------------------------------
 */
import type ExcelJS from 'exceljs'
import { MODELO_CONFIG, PARAMETROS } from '../core/config/planilhaConfig'
import type { ConfigEmpresa } from '../core/config/tipos'
import type { Aba, Cor } from '../core/revisao/planilha'
import { decodificarWindows1252 } from '../core/csv/windows1252'

const carregarExcelJS = async () => (await import('exceljs')).default

/** Converte o conteúdo de uma célula do ExcelJS em valor simples. */
function valorSimples(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return v
  if (typeof v === 'object') {
    if ('result' in v) return valorSimples(v.result as ExcelJS.CellValue) // fórmula
    if ('richText' in v) return v.richText.map((t) => t.text).join('')
    if ('text' in v) return v.text // hiperlink
    if ('error' in v) return ''
  }
  return v
}

/** Abre um .xlsx e devolve todas as abas como tabelas (linhas × colunas, base 0). */
export async function lerXlsx(arquivo: File): Promise<Record<string, unknown[][]>> {
  if (!/\.xlsx$/i.test(arquivo.name)) {
    throw new Error(`"${arquivo.name}" não é .xlsx. Abra no Excel e salve como "Pasta de Trabalho do Excel (.xlsx)".`)
  }
  const ExcelJS = await carregarExcelJS()
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await arquivo.arrayBuffer())
  const abas: Record<string, unknown[][]> = {}
  wb.eachSheet((ws) => {
    const linhas: unknown[][] = []
    for (let r = 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r)
      const cel: unknown[] = []
      for (let c = 1; c <= Math.max(row.cellCount, ws.columnCount); c++) cel.push(valorSimples(row.getCell(c).value))
      linhas.push(cel)
    }
    abas[ws.name] = linhas
  })
  return abas
}

/** Primeira aba de um .xlsx (o CTBA102 tem uma aba só). */
export async function lerPrimeiraAba(arquivo: File): Promise<unknown[][]> {
  const abas = await lerXlsx(arquivo)
  const primeira = Object.values(abas)[0]
  if (!primeira) throw new Error('Planilha vazia')
  return primeira
}

/** Lê um CSV da Domínio (Windows-1252). */
export async function lerCsv(arquivo: File): Promise<string> {
  return decodificarWindows1252(new Uint8Array(await arquivo.arrayBuffer()))
}

/** Gera a planilha-modelo de configuração, em branco (sem nenhum dado). */
export async function gerarModeloConfig(): Promise<Blob> {
  const ExcelJS = await carregarExcelJS()
  const wb = new ExcelJS.Workbook()
  for (const [aba, cabecalho] of Object.entries(MODELO_CONFIG)) {
    const ws = wb.addWorksheet(aba)
    ws.addRow(cabecalho)
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF083A73' } }
    ws.columns.forEach((c) => (c.width = 28))
    if (aba === 'Parametros') {
      ws.getColumn(3).width = 80
      ws.getCell('C1').value = 'Explicação'
      Object.entries(PARAMETROS).forEach(([p, explicacao]) => ws.addRow([p, '', explicacao]))
    }
    if (aba === 'DePara') {
      // Lista suspensa de status nas primeiras 3.000 linhas.
      for (let r = 2; r <= 3000; r++) {
        ws.getCell(`D${r}`).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: ['"DIRETO,APROVADO,A CONFIRMAR,PENDENTE"'],
        }
      }
    }
  }
  const buffer = await wb.xlsx.writeBuffer()
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

const STATUS_PLANILHA = { DIRETO: 'DIRETO', APROVADO: 'APROVADO', A_CONFIRMAR: 'A CONFIRMAR', PENDENTE: 'PENDENTE' }

/**
 * Exporta a configuração de uma empresa no MESMO formato da planilha-modelo
 * (pode ser reimportada). Serve de cópia de segurança e para revisar no Excel.
 */
export async function gerarPlanilhaConfig(config: ConfigEmpresa): Promise<Blob> {
  const ExcelJS = await carregarExcelJS()
  const wb = new ExcelJS.Workbook()
  const linhas: Record<string, unknown[][]> = {
    Plano: config.plano.map((c) => [c.reduzido, c.classificacao, c.nome, c.analitica ? 'S' : 'N']),
    DePara: config.depara.map((r) => [
      r.contaProtheus, r.descricao ?? '', r.reduzido, STATUS_PLANILHA[r.status], r.criterio ?? '', r.aprovadoPor ?? '', r.aprovadoEm ?? '',
    ]),
    MapaItem: config.mapasItem.flatMap((m) => {
      const itens = Object.entries(m.itens)
      return itens.length
        ? itens.map(([item, red]) => [m.contaProtheus, m.anoIndividualizacao, m.contaGenerica, item, red])
        : [[m.contaProtheus, m.anoIndividualizacao, m.contaGenerica, '', '']]
    }),
    MapaDepreciacao: config.mapasDepreciacao.flatMap((m) =>
      Object.entries(m.porContrapartida).map(([contra, red]) => [m.contaProtheus, contra, red]),
    ),
    LotesExcluidos: config.regras.lotesExcluidos.map((l) => [l.lote, l.motivo]),
    Parametros: [
      ['Anos com apuração importada', config.regras.apuracao.importarNosAnos.join(';')],
      ['Lotes de encerramento', config.regras.apuracao.lotesEncerramento.join(';')],
      ['Limite do Complemento Histórico', config.regras.limiteComplemento ?? ''],
      ['Sufixo de rastreio', config.regras.sufixoRastreio],
    ],
  }
  for (const [aba, cabecalho] of Object.entries(MODELO_CONFIG)) {
    const ws = wb.addWorksheet(aba)
    ws.addRow(cabecalho)
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF083A73' } }
    ws.columns.forEach((c) => (c.width = 24))
    // Códigos como TEXTO: o Excel não pode comer zeros à esquerda nem virar notação científica.
    for (const l of linhas[aba] ?? []) ws.addRow(l.map((v) => (typeof v === 'number' && aba !== 'MapaItem' ? String(v) : v)))
  }
  const buffer = await wb.xlsx.writeBuffer()
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

const FUNDO: Record<Cor, string> = {
  VERDE: 'FFE6F4EC',
  AMARELO: 'FFFFF2CC',
  VERMELHO: 'FFFDE2DF',
  CINZA: 'FFE7E9EC',
  TITULO: 'FFE8F0FA',
}

/**
 * Grava abas montadas pelo núcleo (ex.: planilha de validação) em .xlsx,
 * com cabeçalho azul, cores por linha, filtro e valores em formato contábil.
 */
export async function gerarXlsx(abas: Aba[]): Promise<Blob> {
  const ExcelJS = await carregarExcelJS()
  const wb = new ExcelJS.Workbook()
  for (const aba of abas) {
    const ws = wb.addWorksheet(aba.nome, { views: [{ state: 'frozen', ySplit: aba.cabecalho.length ? 1 : 0 }] })
    aba.larguras.forEach((w, i) => (ws.getColumn(i + 1).width = w))
    if (aba.cabecalho.length) {
      ws.addRow(aba.cabecalho)
      ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
      ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF083A73' } }
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: aba.cabecalho.length } }
    }
    for (const l of aba.linhas) {
      const row = ws.addRow(l.valores)
      if (l.negrito) row.font = { bold: true }
      if (l.cor) {
        const n = Math.max(l.valores.length, aba.cabecalho.length)
        for (let c = 1; c <= n; c++) row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FUNDO[l.cor] } }
      }
      aba.colunasValor.forEach((c) => {
        if (typeof l.valores[c] === 'number') row.getCell(c + 1).numFmt = '#,##0.00;-#,##0.00'
      })
    }
  }
  const buffer = await wb.xlsx.writeBuffer()
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

/** Dispara o download de um arquivo gerado na memória. */
export function baixar(nome: string, conteudo: Blob) {
  const url = URL.createObjectURL(conteudo)
  const a = Object.assign(document.createElement('a'), { href: url, download: nome })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
