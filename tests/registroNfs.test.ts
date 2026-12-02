// Estorno de desconto entre meses — caso obrigatório. Dados FICTÍCIOS.
import { describe, expect, it } from 'vitest'
import { avaliarPagamento, linhaEstorno, registrarDesconto, registroVazio } from '../src/core/conversao/registroNfs'
import { gerarCsvDominio } from '../src/core/csv/dominio'

describe('registro de NFs liquidadas por desconto', () => {
  it('desconto e pagamento no MESMO mês: o desconto não é importado', () => {
    const reg = registrarDesconto(registroVazio(), 'forn', '1001', '2026-05-10')
    expect(avaliarPagamento(reg, 'forn', '1001', '2026-05').acao).toBe('NAO_IMPORTAR_DESCONTO')
  })

  it('desconto em mês ANTERIOR: gera estorno (lançamento original invertido)', () => {
    const reg = registrarDesconto(registroVazio(), 'forn', '1001', '2026-04-28')
    const decisao = avaliarPagamento(reg, 'forn', '1001', '2026-05')
    expect(decisao.acao).toBe('ESTORNAR_DESCONTO')
    if (decisao.acao !== 'ESTORNAR_DESCONTO') return
    // Desconto original: D fornecedor (21) × C desconto obtido (60). Estorno: D 60 × C 21.
    const estorno = linhaEstorno({ debitoOriginal: '21', creditoOriginal: '60' }, '1001', 150000, '2026-05-12', decisao.desconto)
    const csv = gerarCsvDominio([{ linhas: [estorno] }]).texto.split('\r\n')[1]
    expect(csv).toBe('12/05/2026;60;21;1500,00;;ESTORNO DESCONTO NF 1001 LANCADO EM 28/04/2026;1;;;')
  })

  it('é idempotente: reprocessar o mesmo mês com a mesma data dá o mesmo resultado', () => {
    const r1 = registrarDesconto(registroVazio(), 'cli', '2002', '2026-05-03')
    const r2 = registrarDesconto(r1, 'cli', '2002', '2026-05-03')
    expect(r2).toBe(r1)
    expect(avaliarPagamento(r2, 'cli', '2002', '2026-05').acao).toBe('NAO_IMPORTAR_DESCONTO')
  })

  it('NF sem desconto registrado segue normal; cliente e fornecedor são separados', () => {
    const reg = registrarDesconto(registroVazio(), 'cli', '3003', '2026-01-05')
    expect(avaliarPagamento(reg, 'forn', '3003', '2026-02').acao).toBe('NORMAL')
    expect(avaliarPagamento(reg, 'cli', '9999', '2026-02').acao).toBe('NORMAL')
  })

  it('reprocessar um mês ANTERIOR ao desconto não gera estorno', () => {
    const reg = registrarDesconto(registroVazio(), 'forn', '1001', '2026-06-10')
    expect(avaliarPagamento(reg, 'forn', '1001', '2026-05').acao).toBe('NORMAL')
  })
})
