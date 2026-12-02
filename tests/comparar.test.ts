// Comparativo conversor × manual. Dados FICTÍCIOS.
import { describe, expect, it } from 'vitest'
import { comparar, lerCsvDominio } from '../src/core/comparar'
import { CABECALHO_DOMINIO } from '../src/core/csv/dominio'

const csv = (...linhas: string[]) => [CABECALHO_DOMINIO, ...linhas].join('\r\n')

describe('comparar', () => {
  it('dobrada no conversor × simples no manual: movimento igual, linhas diferentes', () => {
    const conversor = lerCsvDominio(csv('15/01/2026;10;11;100,00;;A;1;;;'))
    const manual = lerCsvDominio(csv('15/01/2026;10;;100,00;;A;1;;;', '15/01/2026;;11;100,00;;A;;;;'))
    const r = comparar(conversor, manual)
    expect(r.movimentoOk).toBe(true)
    expect(r.linhasIguais).toBe(0)
  })

  it('aponta diferença de movimento por data e conta', () => {
    const r = comparar(lerCsvDominio(csv('15/01/2026;10;11;100,00;;;1;;;')), lerCsvDominio(csv('15/01/2026;10;12;100,00;;;1;;;')))
    expect(r.movimentoOk).toBe(false)
    expect(r.diferencasMovimento.map((d) => d.conta)).toEqual(['11', '12'])
    expect(r.soNoConversor).toHaveLength(1)
    expect(r.soNoManual).toHaveLength(1)
  })
})
