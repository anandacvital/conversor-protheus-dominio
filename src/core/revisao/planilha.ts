/**
 * PLANILHA DE VALIDAÇÃO — conteúdo das abas (sem formatação)
 * ------------------------------------------------------------------
 * Monta as linhas das 4 abas pedidas na especificação. Quem grava o .xlsx
 * (com cores) é a tela; aqui ficam só os dados, para poder testar.
 *
 *  Lançamentos            cada linha do Protheus e, logo abaixo, as linhas
 *                         convertidas da Domínio; cor pela situação.
 *  Conferência por conta  Protheus × convertido × excluído (diferença zero)
 *                         e movimento por conta Domínio.
 *  Lotes                  D = C de cada lote; dobrada isolada ou simples.
 *  Pendências             o que impede o arquivo final e o que falta decidir.
 *
 * Valores em REAIS (número), para a planilha somar e filtrar.
 * ------------------------------------------------------------------
 */
import type { ContaDominio } from '../config/tipos'
import type { Rascunho } from './modelo'
import { corDaSituacao, ROTULO_SITUACAO, type ResultadoRevisao } from './revisao'

export type Cor = 'VERDE' | 'AMARELO' | 'VERMELHO' | 'CINZA' | 'TITULO'

export interface LinhaPlanilha {
  valores: (string | number | null)[]
  cor?: Cor
  negrito?: boolean
}

export interface Aba {
  nome: string
  cabecalho: string[]
  linhas: LinhaPlanilha[]
  /** Colunas com valor em reais (índices base 0), para formatar como número. */
  colunasValor: number[]
  larguras: number[]
}

const reais = (centavos: number) => Math.round(centavos) / 100
const dataBr = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')

export function montarPlanilhaValidacao(rev: ResultadoRevisao, plano: ContaDominio[], rascunho: Rascunho): Aba[] {
  const nomeConta = new Map(plano.map((c) => [c.reduzido, c.nome]))
  const nome = (r?: string) => (r ? nomeConta.get(r) ?? '(não existe no plano)' : '')

  // --- Lançamentos ---------------------------------------------------------------
  const lanc: LinhaPlanilha[] = []
  for (const { dc, situacao, aprovacaoVencida } of rev.documentos) {
    const cor = corDaSituacao(situacao)
    const d = dc.documento
    const ap = rascunho.aprovacoes[d.chave]
    const ex = rascunho.exclusoes[d.chave]
    const acao = ex ? `EXCLUÍDO por ${ex.por}` : situacao === 'APROVADO' && ap ? `APROVADO por ${ap.por}` : aprovacaoVencida ? 'Aprovação vencida (documento mudou)' : ''
    const motivo = ex?.motivo ?? dc.motivoExclusao ?? ''
    const notasDoc = dc.mensagens.filter((m) => !m.linhaPlanilha).map((m) => m.texto)

    d.linhas.forEach((l, i) => {
      const notas = [...(i === 0 ? notasDoc : []), ...dc.mensagens.filter((m) => m.linhaPlanilha === l.linhaPlanilha).map((m) => m.texto)]
      const excluidaLinha = dc.linhasExcluidas.find((e) => e.linha === l)
      lanc.push({
        cor,
        valores: [
          'PROTHEUS', dataBr(l.data), l.lote, l.doc, l.linha, l.tipo, l.contaDebito, l.contaCredito, '', '', '',
          reais(l.valorCentavos), l.historico, [l.itemDebito, l.itemCredito].filter(Boolean).join(' / '),
          ROTULO_SITUACAO[situacao], notas.join(' | '), i === 0 ? acao : '', excluidaLinha?.motivo ?? (i === 0 ? motivo : ''),
        ],
      })
    })
    for (const lote of dc.lotes) {
      for (const x of lote.linhas) {
        lanc.push({
          cor,
          valores: [
            'DOMÍNIO', dataBr(x.data), d.lote, d.doc, '', x.contaDebito && x.contaCredito ? 'DOBRADA' : x.contaDebito ? 'DEBITO' : 'CREDITO',
            '', '', x.contaDebito ?? '', x.contaCredito ?? '', [nome(x.contaDebito), nome(x.contaCredito)].filter(Boolean).join(' / '),
            reais(x.valorCentavos), x.complemento, '', ROTULO_SITUACAO[situacao], '', '', '',
          ],
        })
      }
    }
  }
  for (const a of rev.avulsos) {
    const av = rascunho.avulsos.find((x) => x.id === a.id)!
    const x = a.lote.linhas[0]
    lanc.push({
      cor: a.erros.length ? 'VERMELHO' : 'VERDE',
      valores: [
        'AVULSO', dataBr(x.data), 'AVULSO', a.id, '', 'DOBRADA', '', '', x.contaDebito ?? '', x.contaCredito ?? '',
        [nome(x.contaDebito), nome(x.contaCredito)].join(' / '), reais(x.valorCentavos), x.complemento, '',
        a.erros.length ? 'Bloqueado' : 'Avulso', a.erros.join(' | '), `INCLUÍDO por ${av.por}`, av.motivo,
      ],
    })
  }

  // --- Conferência por conta -------------------------------------------------------
  const conf: LinhaPlanilha[] = [{ cor: 'TITULO', negrito: true, valores: ['POR CONTA PROTHEUS (diferença tem que ser zero)'] }]
  conf.push({ negrito: true, valores: ['Conta Protheus', 'Débito Protheus', 'Crédito Protheus', 'Débito convertido', 'Crédito convertido', 'Débito excluído', 'Crédito excluído', 'Diferença D', 'Diferença C'] })
  for (const m of rev.conf.porContaProtheus) {
    conf.push({
      cor: m.diferencaDebito || m.diferencaCredito ? 'VERMELHO' : undefined,
      valores: [m.conta, reais(m.debitoProtheus), reais(m.creditoProtheus), reais(m.debitoConvertido), reais(m.creditoConvertido), reais(m.debitoExcluido), reais(m.creditoExcluido), reais(m.diferencaDebito), reais(m.diferencaCredito)],
    })
  }
  conf.push({ valores: [] })
  conf.push({ cor: 'TITULO', negrito: true, valores: ['POR CONTA DOMÍNIO (movimento do período; saldo anterior na conferência de balancete)'] })
  conf.push({ negrito: true, valores: ['Reduzido', 'Nome', 'Débito', 'Crédito', 'Movimento (D − C)'] })
  for (const m of rev.conf.porContaDominio) {
    conf.push({ valores: [m.reduzido, nome(m.reduzido), reais(m.debito), reais(m.credito), reais(m.debito - m.credito)] })
  }

  // --- Lotes -----------------------------------------------------------------------
  const lotes: LinhaPlanilha[] = rev.conf.lotes.map((l) => ({
    cor: l.ok ? undefined : 'VERMELHO',
    valores: [l.numero, l.documento, l.tipo === 'DOBRADA' ? 'Dobrada isolada' : 'Simples', reais(l.debito), reais(l.credito), l.ok ? 'OK' : 'D ≠ C'],
  }))
  lotes.push({ negrito: true, valores: ['TOTAL', '', '', reais(rev.conf.totalDebito), reais(rev.conf.totalCredito), rev.conf.totalDebito === rev.conf.totalCredito ? 'OK' : 'D ≠ C'] })

  // --- Pendências ------------------------------------------------------------------
  const pend: LinhaPlanilha[] = []
  const c = rev.conf.linhas
  pend.push({ cor: 'TITULO', negrito: true, valores: ['RESUMO'] })
  pend.push({ valores: ['Linhas lidas', c.lidas] })
  pend.push({ valores: ['Convertidas', c.convertidas] })
  pend.push({ valores: ['Excluídas (com motivo)', c.excluidas] })
  pend.push({ valores: ['Continuações de histórico (Cont.Hist)', c.continuacoesHistorico] })
  pend.push({ valores: ['Erros de leitura', c.errosLeitura] })
  pend.push({ valores: ['Total débito', reais(rev.conf.totalDebito)] })
  pend.push({ valores: ['Total crédito', reais(rev.conf.totalCredito)] })
  pend.push({ cor: rev.podeGerarFinal ? 'VERDE' : 'VERMELHO', negrito: true, valores: ['Arquivo final', rev.podeGerarFinal ? 'Pode ser gerado' : 'BLOQUEADO'] })
  pend.push({ valores: [] })
  pend.push({ cor: 'TITULO', negrito: true, valores: ['O QUE IMPEDE O ARQUIVO FINAL'] })
  rev.bloqueios.forEach((b) => pend.push({ cor: 'VERMELHO', valores: [b] }))
  if (!rev.bloqueios.length) pend.push({ valores: ['Nada.'] })
  pend.push({ valores: [] })
  pend.push({ cor: 'TITULO', negrito: true, valores: ['DOCUMENTOS PARA DECIDIR OU CORRIGIR', 'Situação', 'Mensagens'] })
  for (const { dc, situacao } of rev.documentos.filter((d) => d.situacao === 'BLOQUEADO' || d.situacao === 'A_DECIDIR')) {
    pend.push({
      cor: corDaSituacao(situacao),
      valores: [`Lote ${dc.documento.lote} Doc ${dc.documento.doc} (${dataBr(dc.documento.data)})`, ROTULO_SITUACAO[situacao], dc.mensagens.filter((m) => m.nivel !== 'VERDE').map((m) => m.texto).join(' | ')],
    })
  }
  const abertas = rascunho.propostas.filter((p) => !p.gravadaEm)
  if (abertas.length) {
    pend.push({ valores: [] })
    pend.push({ cor: 'TITULO', negrito: true, valores: ['PROPOSTAS DE REGRA PARA O DE/PARA', 'Reduzido', 'Origem'] })
    abertas.forEach((p) => pend.push({ cor: 'AMARELO', valores: [`Conta Protheus ${p.contaProtheus}`, `${p.reduzido} ${nome(p.reduzido)}`, `${p.documento}, por ${p.por}`] }))
  }

  return [
    {
      nome: 'Lançamentos',
      cabecalho: ['Origem', 'Data', 'Lote', 'Doc', 'Linha', 'Tipo', 'Conta D Protheus', 'Conta C Protheus', 'Reduzido D', 'Reduzido C', 'Nome da conta Domínio', 'Valor', 'Histórico', 'Item D/C', 'Status', 'Critério/Nota', 'Ação do usuário', 'Motivo'],
      linhas: lanc,
      colunasValor: [11],
      larguras: [11, 11, 9, 9, 7, 10, 16, 16, 10, 10, 30, 14, 50, 14, 12, 50, 28, 40],
    },
    { nome: 'Conferência por conta', cabecalho: [], linhas: conf, colunasValor: [1, 2, 3, 4, 5, 6, 7, 8], larguras: [18, 30, 16, 16, 16, 16, 16, 14, 14] },
    { nome: 'Lotes', cabecalho: ['Nº', 'Documento', 'Tipo', 'Débito', 'Crédito', 'D = C'], linhas: lotes, colunasValor: [3, 4], larguras: [7, 45, 16, 16, 16, 9] },
    { nome: 'Pendências', cabecalho: [], linhas: pend, colunasValor: [], larguras: [60, 30, 90] },
  ]
}
