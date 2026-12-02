// Testes do gerador do CSV da Domínio — inclui o caso obrigatório
// "lote misto dobrada + simples" (armadilha da Domínio).
// Contas e valores FICTÍCIOS.
import { describe, expect, it } from 'vitest'
import {
  CABECALHO_DOMINIO,
  ErroLoteDominio,
  formatarData,
  formatarValor,
  gerarCsvDominio,
  type LoteDominio,
} from '../src/core/csv/dominio'
import { decodificarWindows1252 } from '../src/core/csv/windows1252'

const data = '2026-01-15'

describe('formatação', () => {
  it('valor com vírgula decimal e sem separador de milhar', () => {
    expect(formatarValor(123456789)).toBe('1234567,89')
    expect(formatarValor(5)).toBe('0,05')
    expect(formatarValor(100)).toBe('1,00')
  })
  it('recusa valor que não está em centavos inteiros', () => {
    expect(() => formatarValor(10.5)).toThrow(ErroLoteDominio)
  })
  it('data dd/mm/aaaa', () => {
    expect(formatarData('2026-01-05')).toBe('05/01/2026')
    expect(() => formatarData('05/01/2026')).toThrow(ErroLoteDominio)
  })
})

describe('gerarCsvDominio', () => {
  it('gera cabeçalho exato, CRLF e Inicia Lote só na 1ª linha de cada lote', () => {
    const lotes: LoteDominio[] = [
      { linhas: [{ data, contaDebito: '11', contaCredito: '22', valorCentavos: 1000, complemento: 'DOBRADA' }] },
      {
        linhas: [
          { data, contaDebito: '11', valorCentavos: 300, complemento: 'S1' },
          { data, contaCredito: '22', valorCentavos: 200, complemento: 'S2' },
          { data, contaCredito: '33', valorCentavos: 100, complemento: 'S3' },
        ],
      },
    ]
    const { texto } = gerarCsvDominio(lotes)
    const linhas = texto.split('\r\n')
    expect(linhas[0]).toBe(CABECALHO_DOMINIO)
    expect(linhas[1]).toBe('15/01/2026;11;22;10,00;;DOBRADA;1;;;')
    expect(linhas[2]).toBe('15/01/2026;11;;3,00;;S1;1;;;')
    expect(linhas[3]).toBe('15/01/2026;;22;2,00;;S2;;;;')
    expect(linhas[4]).toBe('15/01/2026;;33;1,00;;S3;;;;')
    expect(texto.endsWith('\r\n')).toBe(true)
    expect(texto.includes('\n') && !/[^\r]\n/.test(texto)).toBe(true) // só CRLF
  })

  it('BLOQUEIA lote misto (partida dobrada + simples): a Domínio ignoraria linhas sem avisar', () => {
    const misto: LoteDominio = {
      linhas: [
        { data, contaDebito: '11', contaCredito: '22', valorCentavos: 1000, complemento: 'DOBRADA' },
        { data, contaDebito: '33', valorCentavos: 500, complemento: 'SIMPLES' },
        { data, contaCredito: '22', valorCentavos: 500, complemento: 'SIMPLES' },
      ],
    }
    expect(() => gerarCsvDominio([misto])).toThrow(/partida dobrada misturada/)
  })

  it('BLOQUEIA lote de partidas simples com D ≠ C', () => {
    const lote: LoteDominio = {
      linhas: [
        { data, contaDebito: '11', valorCentavos: 1000, complemento: 'D' },
        { data, contaCredito: '22', valorCentavos: 999, complemento: 'C' },
      ],
    }
    expect(() => gerarCsvDominio([lote])).toThrow(/débito \(10,00\) diferente do crédito \(9,99\)/)
  })

  it('BLOQUEIA valor zero ou negativo e linha sem conta', () => {
    expect(() =>
      gerarCsvDominio([{ linhas: [{ data, contaDebito: '1', contaCredito: '2', valorCentavos: 0, complemento: '' }] }]),
    ).toThrow(/maior que zero/)
    expect(() => gerarCsvDominio([{ linhas: [{ data, valorCentavos: 10, complemento: '' }] }])).toThrow(/sem conta/)
  })

  it('saldo inicial com código de histórico 74 em 31/12, partidas simples', () => {
    const saldoInicial: LoteDominio = {
      linhas: [
        { data: '2025-12-31', contaDebito: '11', valorCentavos: 150000, codigoHistorico: 74, complemento: 'SALDO INICIAL' },
        { data: '2025-12-31', contaCredito: '22', valorCentavos: 150000, codigoHistorico: 74, complemento: 'SALDO INICIAL' },
      ],
    }
    const linhas = gerarCsvDominio([saldoInicial]).texto.split('\r\n')
    expect(linhas[1]).toBe('31/12/2025;11;;1500,00;74;SALDO INICIAL;1;;;')
    expect(linhas[2]).toBe('31/12/2025;;22;1500,00;74;SALDO INICIAL;;;;')
  })

  it('histórico com "|" sai corrigido e a correção vai para os avisos', () => {
    const r = gerarCsvDominio([
      { linhas: [{ data, contaDebito: '1', contaCredito: '2', valorCentavos: 1, complemento: 'A|B' }] },
    ])
    expect(r.texto).toContain(';A B;')
    expect(r.avisos[0]).toMatch(/Lote 1, linha 1: "\|" substituído/)
  })

  it('bytes saem em Windows-1252 (acento ocupa 1 byte)', () => {
    const r = gerarCsvDominio([
      { linhas: [{ data, contaDebito: '1', contaCredito: '2', valorCentavos: 1, complemento: 'AÇÃO' }] },
    ])
    expect(decodificarWindows1252(r.bytes)).toBe(r.texto)
    expect(r.bytes.length).toBe(r.texto.length)
  })
})
