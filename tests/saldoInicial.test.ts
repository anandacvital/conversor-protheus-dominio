// Saldo inicial com histórico 74 — caso obrigatório. Dados FICTÍCIOS.
import { describe, expect, it } from 'vitest'
import { loteSaldoInicial, saldosParaDominio } from '../src/core/conversao/saldoInicial'
import { gerarCsvDominio } from '../src/core/csv/dominio'
import { C, configFicticia, R } from './fixtures'

describe('saldo inicial', () => {
  it('lote único em 31/12 do ano anterior, histórico 74, devedor a débito e credor a crédito', () => {
    const { saldos, pendencias } = saldosParaDominio(
      configFicticia(),
      [
        { contaProtheus: C.banco, saldoCentavos: 100000 },
        { contaProtheus: C.caixa, saldoCentavos: 20000 },
        { contaProtheus: C.deprecAcumMaquinas, saldoCentavos: -120000 },
      ],
      2026,
    )
    expect(pendencias).toEqual([])
    const linhas = gerarCsvDominio([loteSaldoInicial(saldos, 2026)]).texto.split('\r\n')
    expect(linhas[1]).toBe(`31/12/2025;${R.banco};;1000,00;74;SALDO INICIAL 2026;1;;;`)
    expect(linhas[2]).toBe(`31/12/2025;${R.caixa};;200,00;74;SALDO INICIAL 2026;;;;`)
    expect(linhas[3]).toBe(`31/12/2025;;${R.acumMaquinas};1200,00;74;SALDO INICIAL 2026;;;;`)
  })

  it('saldos que não fecham são recusados', () => {
    expect(() => loteSaldoInicial([{ reduzido: R.banco, saldoCentavos: 1 }], 2026)).toThrow(/não fecha/)
  })

  it('conta sem de/para vai para pendências', () => {
    const r = saldosParaDominio(configFicticia(), [{ contaProtheus: C.semDePara, saldoCentavos: 1 }], 2026)
    expect(r.pendencias[0]).toMatch(/sem de\/para/)
  })
})
