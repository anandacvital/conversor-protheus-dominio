// Leitura do CTBA102 — inclui o caso obrigatório "Cont.Hist".
import { describe, expect, it } from 'vitest'
import { juntarHistorico, lerCtba102, lerTipo } from '../src/core/protheus/leitorCtba102'
import { C, linha, planilha } from './fixtures'

describe('lerTipo', () => {
  it('reconhece os quatro tipos com ou sem acento', () => {
    expect(lerTipo('Debito')).toBe('DEBITO')
    expect(lerTipo('Crédito')).toBe('CREDITO')
    expect(lerTipo('Partida Dobrada')).toBe('DOBRADA')
    expect(lerTipo('Cont.Hist')).toBe('CONT_HIST')
    expect(lerTipo('Outro')).toBeNull()
  })
})

describe('Cont.Hist', () => {
  const pedaco40 = 'PAGAMENTO DE TITULO REFERENTE A SERVICOS' // 40 caracteres

  it('é concatenada ao histórico anterior e NÃO vira lançamento', () => {
    expect(pedaco40).toHaveLength(40)
    const r = lerCtba102(
      planilha(
        linha({ tipo: 'Partida Dobrada', d: C.despesaGeral, c: C.banco, valor: 100, hist: pedaco40 }),
        linha({ tipo: 'Cont.Hist', hist: ' PRESTADOS NO MES' }),
        linha({ tipo: 'Cont.Hist', hist: 'DE JANEIRO' }),
      ),
    )
    expect(r.linhas).toHaveLength(1)
    expect(r.linhas[0].historico).toBe('PAGAMENTO DE TITULO REFERENTE A SERVICOS PRESTADOS NO MES DE JANEIRO')
    expect(r.linhas[0].continuacoes).toEqual([4, 5])
    expect(r.totalContHist).toBe(2)
    expect(r.totalLidas).toBe(3)
  })

  it('pedaço de 40 caracteres cortado no meio da palavra é juntado sem espaço', () => {
    expect(juntarHistorico('PAGAMENTO FORNECEDOR REFERENTE A NOTA FI', 'PAGAMENTO FORNECEDOR REFERENTE A NOTA FI', 'SCAL 123')).toBe(
      'PAGAMENTO FORNECEDOR REFERENTE A NOTA FISCAL 123',
    )
  })

  it('Cont.Hist sem lançamento anterior vira erro (nunca some)', () => {
    const r = lerCtba102(planilha(linha({ tipo: 'Cont.Hist', hist: 'SOLTA' })))
    expect(r.erros).toHaveLength(1)
  })
})

describe('lerCtba102', () => {
  it('lê data, valor (número ou texto brasileiro) e agrupa por documento', () => {
    const r = lerCtba102(
      planilha(
        linha({ tipo: 'Debito', d: C.despesaGeral, valor: '1.234,56', doc: '000001' }),
        linha({ tipo: 'Credito', c: C.banco, valor: 1234.56, doc: '000001' }),
        linha({ tipo: 'Partida Dobrada', d: C.caixa, c: C.banco, valor: 10, doc: '000002', data: '16/01/2026' }),
      ),
    )
    expect(r.erros).toEqual([])
    expect(r.linhas[0].valorCentavos).toBe(123456)
    expect(r.linhas[1].valorCentavos).toBe(123456)
    expect(r.linhas[0].data).toBe('2026-01-15')
    expect(r.documentos.map((d) => d.linhas.length)).toEqual([2, 1])
  })

  it('partida simples ignora a conta do outro lado, se vier preenchida', () => {
    const r = lerCtba102(planilha(linha({ tipo: 'Debito', d: C.caixa, c: C.banco, valor: 1 })))
    expect(r.linhas[0].contaCredito).toBe('')
  })

  it('linha ilegível vira erro com o número da linha da planilha', () => {
    const r = lerCtba102(planilha(linha({ tipo: 'Partida Dobrada', d: C.caixa, valor: 1 })))
    expect(r.erros[0]).toEqual({ linhaPlanilha: 3, mensagem: 'partida dobrada sem as duas contas' })
  })

  it('aceita data como número de série do Excel', () => {
    const t = planilha(linha({ tipo: 'Partida Dobrada', d: C.caixa, c: C.banco, valor: 1 }))
    t[2][1] = 46037 // 15/01/2026
    expect(lerCtba102(t).linhas[0].data).toBe('2026-01-15')
  })
})
