// Testes da codificação Windows-1252 (o "latin-1" da Domínio).
import { describe, expect, it } from 'vitest'
import { codificarWindows1252, decodificarWindows1252 } from '../src/core/csv/windows1252'

describe('codificarWindows1252', () => {
  it('converte acentos do português para 1 byte cada', () => {
    const { bytes, substituidos } = codificarWindows1252('AÇÃO É ÚNICA')
    expect(bytes.length).toBe(12)
    expect(bytes[1]).toBe(0xc7) // Ç
    expect(bytes[2]).toBe(0xc3) // Ã
    expect(substituidos).toEqual([])
  })

  it('converte os símbolos especiais da faixa 0x80–0x9F (€, travessão, aspas curvas)', () => {
    const { bytes } = codificarWindows1252('€–“”')
    expect([...bytes]).toEqual([0x80, 0x96, 0x93, 0x94])
  })

  it('ida e volta preserva o texto', () => {
    const texto = 'Nº 1ª ÁÉÍÓÚ âêô ãõ ç à ü – fim\r\n'
    expect(decodificarWindows1252(codificarWindows1252(texto).bytes)).toBe(texto)
  })

  it('caractere inexistente é trocado e INFORMADO (nunca em silêncio)', () => {
    const { bytes, substituidos } = codificarWindows1252('a😀b ő')
    expect(decodificarWindows1252(bytes)).toBe('a?b o')
    expect(substituidos).toEqual(['😀', 'ő'])
  })
})
