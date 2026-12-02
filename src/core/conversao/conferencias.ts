/**
 * CONFERÊNCIAS AUTOMÁTICAS OBRIGATÓRIAS
 * ------------------------------------------------------------------
 *  1. Nenhuma linha perdida: linhas lidas = convertidas + excluídas
 *     (com motivo) + continuações de histórico + erros de leitura.
 *  2. Movimento por conta Protheus: Protheus = convertido + excluído.
 *     É a rede de segurança: se o motor "perdesse" um valor, aparece aqui.
 *  3. D = C por lote da Domínio e no total.
 *  4. Movimento por conta Domínio (para conferir com o balancete).
 * O arquivo final só pode ser gerado se TODAS fecharem e não houver
 * documento em vermelho.
 * ------------------------------------------------------------------
 */
import type { LoteDominio } from '../csv/dominio'
import type { ResultadoLeitura } from '../protheus/leitorCtba102'
import type { DocumentoConvertido } from './converter'

export interface MovimentoContaProtheus {
  conta: string
  debitoProtheus: number
  creditoProtheus: number
  debitoConvertido: number
  creditoConvertido: number
  debitoExcluido: number
  creditoExcluido: number
  /** Protheus − convertido − excluído. Tem que ser zero. */
  diferencaDebito: number
  diferencaCredito: number
}

export interface MovimentoContaDominio {
  reduzido: string
  debito: number
  credito: number
}

export interface ConferenciaLote {
  numero: number
  documento: string
  tipo: 'DOBRADA' | 'SIMPLES'
  debito: number
  credito: number
  ok: boolean
}

export interface Conferencias {
  linhas: {
    lidas: number
    convertidas: number
    excluidas: number
    continuacoesHistorico: number
    errosLeitura: number
    ok: boolean
  }
  porContaProtheus: MovimentoContaProtheus[]
  porContaDominio: MovimentoContaDominio[]
  lotes: ConferenciaLote[]
  totalDebito: number
  totalCredito: number
  documentos: { verde: number; amarelo: number; vermelho: number; cinza: number }
  /** Lista de motivos que impedem gerar o arquivo final (vazia = pode gerar). */
  bloqueios: string[]
  podeGerarArquivo: boolean
}

const somaLote = (lote: LoteDominio, lado: 'D' | 'C') =>
  lote.linhas
    .filter((l) => (lado === 'D' ? l.contaDebito : l.contaCredito))
    .reduce((s, l) => s + l.valorCentavos, 0)

export function conferir(leitura: ResultadoLeitura, convertidos: DocumentoConvertido[]): Conferencias {
  const bloqueios: string[] = []

  // 1. Linhas
  let convertidas = 0
  let excluidas = 0
  for (const dc of convertidos) {
    if (dc.status === 'CINZA') excluidas += dc.documento.linhas.length
    else {
      excluidas += dc.linhasExcluidas.length
      convertidas += dc.documento.linhas.length - dc.linhasExcluidas.length
    }
  }
  const linhas = {
    lidas: leitura.totalLidas,
    convertidas,
    excluidas,
    continuacoesHistorico: leitura.totalContHist,
    errosLeitura: leitura.erros.length,
    ok: false,
  }
  linhas.ok =
    linhas.errosLeitura === 0 &&
    linhas.lidas === linhas.convertidas + linhas.excluidas + linhas.continuacoesHistorico + linhas.errosLeitura
  if (linhas.errosLeitura) bloqueios.push(`${linhas.errosLeitura} linha(s) da planilha não puderam ser lidas`)
  if (linhas.lidas !== linhas.convertidas + linhas.excluidas + linhas.continuacoesHistorico + linhas.errosLeitura) {
    bloqueios.push('Há linhas perdidas: lidas ≠ convertidas + excluídas + continuações + erros')
  }

  // 2. Por conta Protheus
  const contas = new Map<string, MovimentoContaProtheus>()
  const conta = (c: string) => {
    let m = contas.get(c)
    if (!m) {
      m = {
        conta: c, debitoProtheus: 0, creditoProtheus: 0, debitoConvertido: 0, creditoConvertido: 0,
        debitoExcluido: 0, creditoExcluido: 0, diferencaDebito: 0, diferencaCredito: 0,
      }
      contas.set(c, m)
    }
    return m
  }
  for (const dc of convertidos) {
    const excluidasDoc = new Set(dc.status === 'CINZA' ? dc.documento.linhas : dc.linhasExcluidas.map((e) => e.linha))
    for (const l of dc.documento.linhas) {
      if (l.contaDebito) {
        conta(l.contaDebito).debitoProtheus += l.valorCentavos
        if (excluidasDoc.has(l)) conta(l.contaDebito).debitoExcluido += l.valorCentavos
      }
      if (l.contaCredito) {
        conta(l.contaCredito).creditoProtheus += l.valorCentavos
        if (excluidasDoc.has(l)) conta(l.contaCredito).creditoExcluido += l.valorCentavos
      }
    }
    if (dc.status !== 'CINZA') {
      for (const p of dc.partidas) {
        if (p.lado === 'D') conta(p.contaProtheus).debitoConvertido += p.valorCentavos
        else conta(p.contaProtheus).creditoConvertido += p.valorCentavos
      }
    }
  }
  for (const m of contas.values()) {
    m.diferencaDebito = m.debitoProtheus - m.debitoConvertido - m.debitoExcluido
    m.diferencaCredito = m.creditoProtheus - m.creditoConvertido - m.creditoExcluido
    if (m.diferencaDebito || m.diferencaCredito) bloqueios.push(`Conta Protheus ${m.conta}: movimento convertido não bate`)
  }

  // 3. Lotes e 4. por conta Domínio
  const lotes: ConferenciaLote[] = []
  const dominio = new Map<string, MovimentoContaDominio>()
  let numero = 0
  for (const dc of convertidos) {
    for (const lote of dc.lotes) {
      const debito = somaLote(lote, 'D')
      const credito = somaLote(lote, 'C')
      const tipo = lote.linhas.length === 1 && lote.linhas[0].contaDebito && lote.linhas[0].contaCredito ? 'DOBRADA' : 'SIMPLES'
      lotes.push({
        numero: ++numero,
        documento: `Lote ${dc.documento.lote} Doc ${dc.documento.doc} (${dc.documento.data})`,
        tipo, debito, credito, ok: debito === credito,
      })
      for (const l of lote.linhas) {
        for (const [red, lado] of [[l.contaDebito, 'D'], [l.contaCredito, 'C']] as const) {
          if (!red) continue
          const m = dominio.get(red) ?? { reduzido: red, debito: 0, credito: 0 }
          if (lado === 'D') m.debito += l.valorCentavos
          else m.credito += l.valorCentavos
          dominio.set(red, m)
        }
      }
    }
  }
  lotes.filter((l) => !l.ok).forEach((l) => bloqueios.push(`Lote ${l.numero} (${l.documento}): D ≠ C`))
  const totalDebito = lotes.reduce((s, l) => s + l.debito, 0)
  const totalCredito = lotes.reduce((s, l) => s + l.credito, 0)
  if (totalDebito !== totalCredito) bloqueios.push('Total de débitos ≠ total de créditos')

  const documentos = { verde: 0, amarelo: 0, vermelho: 0, cinza: 0 }
  convertidos.forEach((dc) => documentos[dc.status.toLowerCase() as keyof typeof documentos]++)
  if (documentos.vermelho) bloqueios.push(`${documentos.vermelho} documento(s) bloqueado(s) em vermelho`)

  return {
    linhas,
    porContaProtheus: [...contas.values()].sort((a, b) => a.conta.localeCompare(b.conta)),
    porContaDominio: [...dominio.values()].sort((a, b) => a.reduzido.localeCompare(b.reduzido, 'pt-BR', { numeric: true })),
    lotes,
    totalDebito,
    totalCredito,
    documentos,
    bloqueios,
    podeGerarArquivo: bloqueios.length === 0,
  }
}
