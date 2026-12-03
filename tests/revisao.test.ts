// Etapa 3: revisão humana sobre a conversão. Dados FICTÍCIOS.
import { describe, expect, it } from 'vitest'
import { lerCtba102 } from '../src/core/protheus/leitorCtba102'
import { aprovar, adicionarAvulso, desfazer, excluir, gravarPropostas, removerAvulso, trocarConta } from '../src/core/revisao/decisoes'
import { assinar, mesAno, rascunhoVazio } from '../src/core/revisao/modelo'
import { montarPlanilhaValidacao } from '../src/core/revisao/planilha'
import { processarRevisao } from '../src/core/revisao/revisao'
import { gerarCsvDominio } from '../src/core/csv/dominio'
import { C, configFicticia, linha, planilha, R } from './fixtures'

const POR = 'revisor@exemplo.com'
const config = configFicticia()
// Doc 1: verde (caixa × banco). Doc 2: amarelo (despesa A CONFIRMAR). Doc 3: vermelho (conta sem de/para).
const leitura = lerCtba102(
  planilha(
    linha({ tipo: 'Partida Dobrada', d: C.caixa, c: C.banco, valor: 10, doc: '000001', hist: 'SAQUE' }),
    linha({ tipo: 'Partida Dobrada', d: C.despesaGeral, c: C.banco, valor: 20, doc: '000002', hist: 'TARIFA' }),
    linha({ tipo: 'Partida Dobrada', d: C.semDePara, c: C.banco, valor: 30, doc: '000003', hist: 'CONTA NOVA' }),
  ),
)
const novo = () => rascunhoVazio('12345678000195', '2026-01', { nome: 'teste.xlsx', assinatura: 'x' }, POR) // FICTICIO
const rev = (r = novo()) => processarRevisao(config, leitura, r)
const doc = (r: ReturnType<typeof rev>, n: string) => r.documentos.find((d) => d.dc.documento.doc === n)!

describe('situação de cada documento', () => {
  it('verde = OK, amarelo = A DECIDIR, vermelho = BLOQUEADO; arquivo final bloqueado', () => {
    const r = rev()
    expect(['000001', '000002', '000003'].map((n) => doc(r, n).situacao)).toEqual(['OK', 'A_DECIDIR', 'BLOQUEADO'])
    expect(r.podeGerarFinal).toBe(false)
    expect(r.bloqueios.some((b) => b.includes('aguardando decisão'))).toBe(true)
  })
})

describe('decisões', () => {
  it('aprovar amarelo vale; aprovar vermelho é recusado', () => {
    const r0 = rev()
    const a = aprovar(novo(), [doc(r0, '000002').dc, doc(r0, '000003').dc], POR)
    expect(a.recusados).toHaveLength(1)
    expect(a.log.map((l) => l.acao)).toEqual(['REVISAO_APROVADO'])
    expect(doc(rev(a.rascunho), '000002').situacao).toBe('APROVADO')
  })

  it('excluir exige motivo e leva o documento para EXCLUIDO, com o motivo e quem decidiu', () => {
    const r0 = rev()
    expect(() => excluir(novo(), [doc(r0, '000003').dc], ' ', POR)).toThrow(/motivo/)
    const e = excluir(novo(), [doc(r0, '000003').dc], 'Lançamento em duplicidade', POR)
    const d = doc(rev(e.rascunho), '000003')
    expect(d.situacao).toBe('EXCLUIDO')
    expect(d.dc.motivoExclusao).toBe(`Excluído na revisão por ${POR}: Lançamento em duplicidade`)
  })

  it('trocar a conta resolve o bloqueio; a troca vale sobre o de/para', () => {
    const r0 = rev()
    const linhaDoc3 = doc(r0, '000003').dc.documento.linhas[0].linhaPlanilha
    const t = trocarConta(novo(), doc(r0, '000003').dc, linhaDoc3, 'D', R.despesaGeral, POR, false)
    const d = doc(rev(t.rascunho), '000003')
    expect(d.situacao).toBe('OK')
    expect(d.dc.lotes[0].linhas[0]).toMatchObject({ contaDebito: R.despesaGeral, contaCredito: R.banco })
    expect(d.dc.mensagens.some((m) => m.texto.includes('trocada na revisão'))).toBe(true)
  })

  it('troca para conta sintética continua bloqueada', () => {
    const r0 = rev()
    const l = doc(r0, '000003').dc.documento.linhas[0].linhaPlanilha
    const t = trocarConta(novo(), doc(r0, '000003').dc, l, 'D', R.sintetica, POR, false)
    expect(doc(rev(t.rascunho), '000003').situacao).toBe('BLOQUEADO')
  })

  it('aprovação vence se o documento mudar depois (ex.: troca de conta)', () => {
    const r0 = rev()
    let r = aprovar(novo(), [doc(r0, '000002').dc], POR).rascunho
    const l = doc(r0, '000002').dc.documento.linhas[0].linhaPlanilha
    r = trocarConta(r, doc(r0, '000002').dc, l, 'C', R.caixa, POR, false).rascunho
    const d = doc(rev(r), '000002')
    expect(d.situacao).toBe('A_DECIDIR')
    expect(d.aprovacaoVencida).toBe(true)
  })

  it('desfazer volta o documento ao estado automático', () => {
    const r0 = rev()
    const e = excluir(novo(), [doc(r0, '000001').dc], 'Teste de exclusão', POR).rascunho
    const d = desfazer(e, doc(r0, '000001').dc, POR).rascunho
    expect(doc(rev(d), '000001').situacao).toBe('OK')
  })

  it('com todas as decisões tomadas, o arquivo final é liberado e o CSV fecha', () => {
    const r0 = rev()
    let r = aprovar(novo(), [doc(r0, '000002').dc], POR).rascunho
    const l = doc(r0, '000003').dc.documento.linhas[0].linhaPlanilha
    r = trocarConta(r, doc(r0, '000003').dc, l, 'D', R.despesaGeral, POR, true).rascunho
    const fim = rev(r)
    expect(fim.bloqueios).toEqual([])
    expect(fim.podeGerarFinal).toBe(true)
    expect(gerarCsvDominio(fim.lotes).texto.split('\r\n').length).toBe(1 + 3 + 1) // cabeçalho + 3 lotes + fim
  })
})

describe('lançamento avulso', () => {
  it('exige motivo, contas, valor e data no período; entra como lote dobrado com rastreio AVULSO', () => {
    expect(() => adicionarAvulso(novo(), { data: '2026-01-10', contaDebito: R.caixa, contaCredito: R.banco, valorCentavos: 100, historico: 'X', motivo: '' }, POR)).toThrow(/motivo/)
    expect(() => adicionarAvulso(novo(), { data: '2026-02-10', contaDebito: R.caixa, contaCredito: R.banco, valorCentavos: 100, historico: 'X', motivo: 'Recibo sem NF' }, POR)).toThrow(/período/)
    const a = adicionarAvulso(novo(), { data: '2026-01-10', contaDebito: R.caixa, contaCredito: R.banco, valorCentavos: 100, historico: 'RECIBO R/1', motivo: 'Recibo sem NF' }, POR)
    const r = rev(a.rascunho)
    expect(r.avulsos[0]).toMatchObject({ id: 'A001', erros: [] })
    expect(r.avulsos[0].lote.linhas[0].complemento).toBe('RECIBO R/1 - AVULSO REVISAO')
    expect(r.conf.lotes).toHaveLength(3) // 2 documentos convertidos (o 3º está bloqueado) + 1 avulso
    expect(r.conf.linhas.ok).toBe(true) // avulso não altera a contagem de linhas do Protheus
    expect(removerAvulso(a.rascunho, 'A001', POR).rascunho.avulsos).toEqual([])
  })

  it('avulso com conta inexistente bloqueia', () => {
    const a = adicionarAvulso(novo(), { data: '2026-01-10', contaDebito: '777', contaCredito: R.banco, valorCentavos: 100, historico: 'X', motivo: 'Teste conta' }, POR)
    expect(rev(a.rascunho).bloqueios.some((b) => b.startsWith('Avulso A001'))).toBe(true)
  })
})

describe('propostas de regra para o de/para', () => {
  it('troca com proposta vira A CONFIRMAR no de/para; não sobrescreve aprovado nem mapa', () => {
    const r0 = rev()
    const l3 = doc(r0, '000003').dc.documento.linhas[0].linhaPlanilha
    const l1 = doc(r0, '000001').dc.documento.linhas[0].linhaPlanilha
    let r = trocarConta(novo(), doc(r0, '000003').dc, l3, 'D', R.despesaGeral, POR, true).rascunho
    r = trocarConta(r, doc(r0, '000001').dc, l1, 'D', R.banco, POR, true).rascunho // caixa já APROVADO com outro reduzido
    const g = gravarPropostas(config, r, POR)
    expect(g.gravadas).toBe(1)
    expect(g.config.depara.find((d) => d.contaProtheus === C.semDePara)).toMatchObject({ reduzido: R.despesaGeral, status: 'A_CONFIRMAR' })
    expect(g.recusadas[0]).toMatch(/já aprovada/)
    expect(g.rascunho.propostas.filter((p) => p.gravadaEm)).toHaveLength(1)
  })
})

describe('planilha de validação', () => {
  it('tem as 4 abas; cada linha Protheus vem seguida da(s) linha(s) Domínio, com a cor da situação', () => {
    const r = rev()
    const abas = montarPlanilhaValidacao(r, config.plano, novo())
    expect(abas.map((a) => a.nome)).toEqual(['Lançamentos', 'Conferência por conta', 'Lotes', 'Pendências'])
    const lanc = abas[0].linhas
    expect(lanc.slice(0, 2).map((l) => [l.valores[0], l.cor])).toEqual([['PROTHEUS', 'VERDE'], ['DOMÍNIO', 'VERDE']])
    expect(lanc[1].valores.slice(8, 11)).toEqual([R.caixa, R.banco, 'CAIXA / BANCO FICTICIO'])
    expect(lanc.find((l) => l.valores[3] === '000003')?.cor).toBe('VERMELHO')
    expect(abas[3].linhas.some((l) => String(l.valores[0]).includes('Doc 000003'))).toBe(true)
  })
})

describe('utilidades', () => {
  it('mês-ano e assinatura estável', () => {
    expect(mesAno('2026-05')).toBe('05-2026')
    expect(assinar('abc')).toBe(assinar('abc'))
    expect(assinar('abc')).not.toBe(assinar('abd'))
  })
})
