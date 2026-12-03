/**
 * MOTOR DE CONVERSÃO: documentos do Protheus → lotes da Domínio
 * ------------------------------------------------------------------
 * Para cada documento (Data + Lote + SubLote + Doc):
 *   1. decide se é excluído (lote da Escrita/Folha, apuração/zeramento);
 *   2. transforma cada linha em "partidas" (um débito ou um crédito);
 *   3. resolve a conta Domínio de cada partida (de/para, mapas 1→N);
 *   4. monta o lote da Domínio:
 *        - 1 débito × 1 crédito de mesmo valor → partida dobrada em lote próprio;
 *        - qualquer outro formato → todas as linhas como partidas simples
 *          no mesmo lote, que precisa fechar D = C.
 *
 * Cada documento sai com uma cor (status):
 *   VERDE    convertido por regra DIRETO/APROVADO;
 *   AMARELO  convertido, mas requer confirmação humana;
 *   VERMELHO bloqueante (sem de/para, conta inexistente, D ≠ C...);
 *   CINZA    excluído, sempre com motivo.
 *
 * Depreciação (mapa 1→N pela contrapartida): os documentos de apuração são
 * processados DEPOIS dos demais, porque a apuração de 31/12 pode vir no
 * arquivo antes da depreciação do mesmo dia e precisa dos saldos por classe.
 * ------------------------------------------------------------------
 */
import type { ConfigEmpresa, MapaDepreciacao } from '../config/tipos'
import type { LinhaDominio, LoteDominio } from '../csv/dominio'
import { montarComplemento } from '../csv/historico'
import type { DocumentoProtheus, LinhaProtheus } from '../protheus/modelo'
import { anoDe, formatarMoeda, normalizarTexto } from '../util'
import { montarIndices, type Indices, type Nivel, piorNivel, resolverConta, validarReduzido } from './resolverConta'

export type Status = Nivel | 'CINZA'

export interface Mensagem {
  nivel: Nivel | 'CINZA'
  texto: string
  linhaPlanilha?: number
}

/** Um débito ou um crédito, já com a conta da Domínio (quando resolvida). */
export interface Partida {
  lado: 'D' | 'C'
  contaProtheus: string
  reduzido?: string
  valorCentavos: number
  linha: LinhaProtheus
  nivel: Nivel
}

export interface DocumentoConvertido {
  documento: DocumentoProtheus
  status: Status
  /** Preenchido quando o documento inteiro foi excluído. */
  motivoExclusao?: string
  /** Linhas excluídas individualmente (ex.: valor zero), com motivo. */
  linhasExcluidas: { linha: LinhaProtheus; motivo: string }[]
  mensagens: Mensagem[]
  partidas: Partida[]
  /** Lotes da Domínio gerados (vazio se excluído ou bloqueado). */
  lotes: LoteDominio[]
  ehApuracao: boolean
}

export interface OpcoesConversao {
  /** Período selecionado ("aaaa-mm-dd"); datas fora dele geram alerta. */
  periodo?: { inicio: string; fim: string }
  /**
   * Saldo acumulado de depreciação por reduzido de DESPESA, de meses
   * anteriores ao arquivo (para abrir a apuração anual por classe).
   */
  saldosDepreciacaoAnteriores?: Record<string, number>
  /**
   * Decisões da revisão humana (Etapa 3) que mudam a conversão:
   *  - trocas: conta Domínio escolhida para uma partida, pela chave
   *    "<linha da planilha>|<D ou C>"; vale sobre de/para e mapas;
   *  - exclusoes: documentos excluídos, pela chave do documento.
   */
  trocas?: Record<string, { reduzido: string; por: string }>
  exclusoes?: Record<string, { motivo: string; por: string }>
}

/** Chave de uma partida para a troca de conta na revisão. */
export const chavePartida = (linhaPlanilha: number, lado: 'D' | 'C') => `${linhaPlanilha}|${lado}`

// --- Classificação do documento ----------------------------------------------------

function motivoExclusaoPorLote(config: ConfigEmpresa, doc: DocumentoProtheus): string | undefined {
  const regra = config.regras.lotesExcluidos.find((l) => l.lote === doc.lote)
  return regra ? `Lote ${doc.lote} não importado: ${regra.motivo}` : undefined
}

export function ehDocumentoApuracao(config: ConfigEmpresa, doc: DocumentoProtheus): boolean {
  const { padroesHistorico, lotesEncerramento } = config.regras.apuracao
  if (lotesEncerramento.includes(doc.lote)) return true
  const padroes = padroesHistorico.map(normalizarTexto)
  return doc.linhas.some((l) => padroes.some((p) => normalizarTexto(l.historico).includes(p)))
}

function sinalizacoes(config: ConfigEmpresa, l: LinhaProtheus): Mensagem[] {
  const hist = normalizarTexto(l.historico)
  return config.regras.sinalizacoes
    .filter((s) => !(s.excetoContaDebito ?? []).includes(l.contaDebito))
    .filter((s) => new RegExp(s.padrao).test(hist))
    .map((s) => ({ nivel: 'AMARELO' as const, texto: `${s.nome}: ${s.mensagem}`, linhaPlanilha: l.linhaPlanilha }))
}

// --- Partidas ----------------------------------------------------------------------

function partidasDaLinha(l: LinhaProtheus): Omit<Partida, 'nivel'>[] {
  const p: Omit<Partida, 'nivel'>[] = []
  if (l.contaDebito) p.push({ lado: 'D', contaProtheus: l.contaDebito, valorCentavos: l.valorCentavos, linha: l })
  if (l.contaCredito) p.push({ lado: 'C', contaProtheus: l.contaCredito, valorCentavos: l.valorCentavos, linha: l })
  return p
}

/** Contas do lado oposto que servem de contrapartida para uma partida. */
function contrapartidas(doc: DocumentoProtheus, p: Omit<Partida, 'nivel'>): { conta: string; valor: number }[] {
  if (p.linha.tipo === 'DOBRADA') {
    return [{ conta: p.lado === 'D' ? p.linha.contaCredito : p.linha.contaDebito, valor: p.valorCentavos }]
  }
  return doc.linhas
    .filter((l) => l.tipo !== 'DOBRADA')
    .map((l) => ({ conta: p.lado === 'D' ? l.contaCredito : l.contaDebito, valor: l.valorCentavos }))
    .filter((c) => c.conta)
}

interface ContextoDocumento {
  ix: Indices
  doc: DocumentoProtheus
  ehApuracao: boolean
  saldosDepreciacao: Map<string, number>
  mensagens: Mensagem[]
  trocas?: OpcoesConversao['trocas']
}

/**
 * Despesa de depreciação: abre a conta única pela classe do bem.
 * Devolve uma ou mais partidas (uma por classe).
 */
function resolverDepreciacao(ctx: ContextoDocumento, mapa: MapaDepreciacao, p: Omit<Partida, 'nivel'>): Partida[] {
  const { ix, doc, mensagens } = ctx
  const origem = `Linha ${p.linha.linhaPlanilha}`
  const classes = contrapartidas(doc, p).filter((c) => mapa.porContrapartida[c.conta])

  // Caso normal: contrapartida é a depreciação acumulada de uma ou mais classes.
  if (classes.length) {
    const soma = classes.reduce((s, c) => s + c.valor, 0)
    if (soma === p.valorCentavos) {
      return classes.map((c) => {
        const r = validarReduzido(ix, mapa.porContrapartida[c.conta], `${origem} (depreciação)`)
        r.mensagens.forEach((t) => mensagens.push({ nivel: r.nivel, texto: t, linhaPlanilha: p.linha.linhaPlanilha }))
        return { ...p, valorCentavos: c.valor, reduzido: r.reduzido, nivel: r.nivel }
      })
    }
  }

  // Apuração: abre pelos saldos acumulados de cada classe.
  if (ctx.ehApuracao) {
    const saldos = [...ctx.saldosDepreciacao.entries()].filter(([, v]) => v !== 0)
    const total = saldos.reduce((s, [, v]) => s + v, 0)
    if (total === p.valorCentavos && saldos.length) {
      return saldos.map(([reduzido, valor]) => {
        const r = validarReduzido(ix, reduzido, `${origem} (apuração da depreciação)`)
        r.mensagens.forEach((t) => mensagens.push({ nivel: r.nivel, texto: t, linhaPlanilha: p.linha.linhaPlanilha }))
        return { ...p, valorCentavos: valor, reduzido: r.reduzido, nivel: r.nivel }
      })
    }
    mensagens.push({
      nivel: 'VERMELHO',
      linhaPlanilha: p.linha.linhaPlanilha,
      texto:
        `${origem}: apuração da depreciação de ${formatarMoeda(p.valorCentavos)} não fecha com os saldos ` +
        `por classe (${formatarMoeda(total)}). Informe os saldos de meses anteriores ou ajuste manualmente.`,
    })
    return [{ ...p, nivel: 'VERMELHO' }]
  }

  mensagens.push({
    nivel: 'VERMELHO',
    linhaPlanilha: p.linha.linhaPlanilha,
    texto: `${origem}: despesa de depreciação sem contrapartida de classe identificável no mapa`,
  })
  return [{ ...p, nivel: 'VERMELHO' }]
}

function resolverPartida(ctx: ContextoDocumento, p: Omit<Partida, 'nivel'>): Partida[] {
  // Conta escolhida por uma pessoa na revisão: vale sobre de/para e mapas.
  const troca = ctx.trocas?.[chavePartida(p.linha.linhaPlanilha, p.lado)]
  if (troca) {
    const r = validarReduzido(ctx.ix, troca.reduzido, `Linha ${p.linha.linhaPlanilha} (conta trocada na revisão)`)
    r.mensagens.forEach((t) => ctx.mensagens.push({ nivel: r.nivel, texto: t, linhaPlanilha: p.linha.linhaPlanilha }))
    if (r.reduzido) {
      ctx.mensagens.push({
        nivel: 'VERDE',
        texto: `Conta ${p.lado === 'D' ? 'débito' : 'crédito'} trocada na revisão por ${troca.por}: reduzido ${troca.reduzido}`,
        linhaPlanilha: p.linha.linhaPlanilha,
      })
    }
    return [{ ...p, reduzido: r.reduzido, nivel: r.nivel }]
  }
  const mapaDep = ctx.ix.config.mapasDepreciacao.find((m) => m.contaProtheus === p.contaProtheus)
  if (mapaDep) return resolverDepreciacao(ctx, mapaDep, p)

  const item = p.lado === 'D' ? p.linha.itemDebito : p.linha.itemCredito
  const r = resolverConta(ctx.ix, p.contaProtheus, item, anoDe(p.linha.data))
  r.mensagens.forEach((t) => ctx.mensagens.push({ nivel: r.nivel, texto: t, linhaPlanilha: p.linha.linhaPlanilha }))
  return [{ ...p, reduzido: r.reduzido, nivel: r.nivel }]
}

// --- Montagem dos lotes ------------------------------------------------------------

function sufixo(modelo: string, l: LinhaProtheus): string {
  return modelo
    .replaceAll('{lote}', l.lote)
    .replaceAll('{sublote}', l.sublote)
    .replaceAll('{doc}', l.doc)
    .replaceAll('{linha}', l.linha)
}

function complemento(config: ConfigEmpresa, l: LinhaProtheus): string {
  return montarComplemento(l.historico, sufixo(config.regras.sufixoRastreio, l), config.regras.limiteComplemento).texto
}

/** Monta os lotes da Domínio de um documento já resolvido e balanceado. */
export function montarLotes(config: ConfigEmpresa, partidas: Partida[]): LoteDominio[] {
  const debitos = partidas.filter((p) => p.lado === 'D')
  const creditos = partidas.filter((p) => p.lado === 'C')

  // 1 D × 1 C de mesmo valor → partida dobrada em lote próprio.
  if (debitos.length === 1 && creditos.length === 1 && debitos[0].valorCentavos === creditos[0].valorCentavos) {
    const d = debitos[0]
    return [
      {
        linhas: [
          {
            data: d.linha.data,
            contaDebito: d.reduzido,
            contaCredito: creditos[0].reduzido,
            valorCentavos: d.valorCentavos,
            complemento: complemento(config, d.linha),
          },
        ],
      },
    ]
  }

  // Demais casos → todas simples, no mesmo lote (ordem: débitos, depois créditos).
  const linhas: LinhaDominio[] = [...debitos, ...creditos].map((p) => ({
    data: p.linha.data,
    contaDebito: p.lado === 'D' ? p.reduzido : undefined,
    contaCredito: p.lado === 'C' ? p.reduzido : undefined,
    valorCentavos: p.valorCentavos,
    complemento: complemento(config, p.linha),
  }))
  return [{ linhas }]
}

// --- Conversão de um documento ----------------------------------------------------

function converterDocumento(
  ix: Indices,
  doc: DocumentoProtheus,
  opcoes: OpcoesConversao,
  saldosDepreciacao: Map<string, number>,
): DocumentoConvertido {
  const config = ix.config
  const mensagens: Mensagem[] = []
  const linhasExcluidas: DocumentoConvertido['linhasExcluidas'] = []
  const ehApuracao = ehDocumentoApuracao(config, doc)
  const base = { documento: doc, mensagens, linhasExcluidas, partidas: [] as Partida[], lotes: [] as LoteDominio[], ehApuracao }

  // 1. Exclusões do documento inteiro (decisão da revisão primeiro)
  const excluido = opcoes.exclusoes?.[doc.chave]
  if (excluido) return { ...base, status: 'CINZA', motivoExclusao: `Excluído na revisão por ${excluido.por}: ${excluido.motivo}` }
  const porLote = motivoExclusaoPorLote(config, doc)
  if (porLote) return { ...base, status: 'CINZA', motivoExclusao: porLote }

  const ano = anoDe(doc.data)
  if (ehApuracao) {
    if (!config.regras.apuracao.importarNosAnos.includes(ano)) {
      return {
        ...base,
        status: 'CINZA',
        motivoExclusao: 'Apuração/zeramento do Protheus: não importado. O zeramento é refeito pela rotina da Domínio.',
      }
    }
    mensagens.push({
      nivel: 'AMARELO',
      texto: `Apuração IMPORTADA (ano ${ano} igual à ECD). NÃO rode o zeramento da Domínio em ${ano}.`,
    })
  }

  // 2. Alertas por linha e linhas excluídas individualmente
  const linhasValidas: LinhaProtheus[] = []
  // Cada sinalização (REC, PIX...) aparece UMA vez por documento, na 1ª linha em que ocorre.
  const sinalizados = new Set<string>()
  for (const l of doc.linhas) {
    if (l.valorCentavos === 0) {
      linhasExcluidas.push({ linha: l, motivo: 'Valor zero' })
      mensagens.push({ nivel: 'AMARELO', texto: 'Linha com valor zero: não importada', linhaPlanilha: l.linhaPlanilha })
      continue
    }
    if (l.valorCentavos < 0) {
      mensagens.push({ nivel: 'VERMELHO', texto: 'Valor negativo: decidir manualmente', linhaPlanilha: l.linhaPlanilha })
    }
    if (opcoes.periodo && (l.data < opcoes.periodo.inicio || l.data > opcoes.periodo.fim)) {
      mensagens.push({ nivel: 'AMARELO', texto: `Data ${l.data} fora do período selecionado`, linhaPlanilha: l.linhaPlanilha })
    }
    for (const m of sinalizacoes(config, l)) {
      if (sinalizados.has(m.texto)) continue
      sinalizados.add(m.texto)
      mensagens.push(m)
    }
    linhasValidas.push(l)
  }

  if (!linhasValidas.length) {
    return { ...base, status: 'CINZA', motivoExclusao: 'Documento sem linhas com valor' }
  }

  // 3. Partidas e contas
  const ctx: ContextoDocumento = { ix, doc, ehApuracao, saldosDepreciacao, mensagens, trocas: opcoes.trocas }
  const partidas = linhasValidas.flatMap(partidasDaLinha).flatMap((p) => resolverPartida(ctx, p))

  // 4. D = C do documento
  const debito = partidas.filter((p) => p.lado === 'D').reduce((s, p) => s + p.valorCentavos, 0)
  const credito = partidas.filter((p) => p.lado === 'C').reduce((s, p) => s + p.valorCentavos, 0)
  if (debito !== credito) {
    mensagens.push({
      nivel: 'VERMELHO',
      texto: `Documento desbalanceado: débito ${formatarMoeda(debito)} × crédito ${formatarMoeda(credito)}`,
    })
  }

  const status = piorNivel(...mensagens.map((m) => (m.nivel === 'CINZA' ? 'VERDE' : m.nivel)), ...partidas.map((p) => p.nivel))
  const lotes = status === 'VERMELHO' ? [] : montarLotes(config, partidas)
  return { ...base, status, partidas, lotes }
}

// --- Conversão do arquivo ---------------------------------------------------------

/** Soma a depreciação lançada por reduzido de despesa (débito +, crédito −). */
function acumularDepreciacao(ix: Indices, dc: DocumentoConvertido, saldos: Map<string, number>) {
  for (const p of dc.partidas) {
    if (!p.reduzido || !ix.config.mapasDepreciacao.some((m) => m.contaProtheus === p.contaProtheus)) continue
    saldos.set(p.reduzido, (saldos.get(p.reduzido) ?? 0) + (p.lado === 'D' ? p.valorCentavos : -p.valorCentavos))
  }
}

/** Marca como AMARELO documentos idênticos (mesma data, contas, valores e histórico). */
function marcarDuplicidades(resultado: DocumentoConvertido[]) {
  const vistos = new Map<string, DocumentoConvertido>()
  for (const dc of resultado) {
    if (dc.status === 'CINZA') continue
    const assinatura = JSON.stringify(
      dc.documento.linhas.map((l) => [l.data, l.contaDebito, l.contaCredito, l.valorCentavos, normalizarTexto(l.historico)]),
    )
    const anterior = vistos.get(assinatura)
    if (anterior) {
      dc.mensagens.push({
        nivel: 'AMARELO',
        texto: `Possível duplicidade: igual ao documento Lote ${anterior.documento.lote} Doc ${anterior.documento.doc}`,
      })
      if (dc.status === 'VERDE') dc.status = 'AMARELO'
    } else vistos.set(assinatura, dc)
  }
}

export function converterDocumentos(
  config: ConfigEmpresa,
  documentos: DocumentoProtheus[],
  opcoes: OpcoesConversao = {},
): DocumentoConvertido[] {
  const ix = montarIndices(config)
  const saldos = new Map<string, number>(Object.entries(opcoes.saldosDepreciacaoAnteriores ?? {}))
  const resultado = new Array<DocumentoConvertido>(documentos.length)

  // 1ª passada: documentos comuns (acumulam a depreciação por classe).
  documentos.forEach((doc, i) => {
    if (ehDocumentoApuracao(config, doc)) return
    resultado[i] = converterDocumento(ix, doc, opcoes, saldos)
    acumularDepreciacao(ix, resultado[i], saldos)
  })
  // 2ª passada: apurações, já com os saldos completos.
  documentos.forEach((doc, i) => {
    if (resultado[i]) return
    resultado[i] = converterDocumento(ix, doc, opcoes, saldos)
  })

  marcarDuplicidades(resultado)
  return resultado
}
