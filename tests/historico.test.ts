// Testes do Complemento Histórico — inclui o caso obrigatório "histórico com |".
import { describe, expect, it } from 'vitest'
import { limparHistorico, montarComplemento } from '../src/core/csv/historico'

describe('limparHistorico', () => {
  it('troca "|" por espaço e registra a correção (quebra a ECD)', () => {
    const r = limparHistorico('PGTO NF 123|FORNECEDOR')
    expect(r.texto).toBe('PGTO NF 123 FORNECEDOR')
    expect(r.correcoes).toContain('"|" substituído por espaço')
  })

  it('troca ";" por "," para não deslocar as colunas do CSV', () => {
    expect(limparHistorico('A;B').texto).toBe('A,B')
  })

  it('remove quebras de linha e espaços duplos', () => {
    const r = limparHistorico('  LINHA 1\r\nLINHA   2\t ')
    expect(r.texto).toBe('LINHA 1 LINHA 2')
    expect(r.correcoes).toContain('quebra de linha removida')
  })

  it('texto limpo não gera correção', () => {
    expect(limparHistorico('PAGAMENTO TITULO').correcoes).toEqual([])
  })
})

describe('montarComplemento', () => {
  const sufixo = ' - PROT L009999 D000001'

  it('junta histórico e sufixo de rastreio', () => {
    expect(montarComplemento('TARIFA BANCARIA', sufixo).texto).toBe('TARIFA BANCARIA - PROT L009999 D000001')
  })

  it('ao encurtar, corta o histórico e PRESERVA o sufixo de rastreio', () => {
    const r = montarComplemento('X'.repeat(100), sufixo, 50)
    expect(r.texto.length).toBeLessThanOrEqual(50)
    expect(r.texto.endsWith(sufixo)).toBe(true)
    expect(r.correcoes.some((c) => c.includes('rastreio preservado'))).toBe(true)
  })

  it('sem limite, não corta', () => {
    expect(montarComplemento('X'.repeat(600), sufixo).texto.length).toBe(600 + sufixo.length)
  })
})
