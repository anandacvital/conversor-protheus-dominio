/**
 * COMPARATIVO: CSV do conversor × CSV manual já validado
 * ------------------------------------------------------------------
 * Critério de aceite da Etapa 1: a saída do conversor tem que bater com a
 * conversão manual. Comparamos em dois níveis:
 *   1. MOVIMENTO por data e conta (débito e crédito) — o que importa para o
 *      balancete. Tem que dar diferença zero.
 *   2. LINHAS idênticas (data, contas, valor) — informativo: a montagem dos
 *      lotes pode ser diferente da manual e ainda assim estar correta.
 * O histórico não é comparado (o texto de rastreio é diferente).
 * ------------------------------------------------------------------
 */
import { paraCentavos, paraDataIso } from './util'

export interface LinhaCsv {
  data: string
  debito: string
  credito: string
  valorCentavos: number
}

/** Lê um CSV no leiaute da Domínio (texto já decodificado). Ignora o cabeçalho. */
export function lerCsvDominio(texto: string): LinhaCsv[] {
  return texto
    .split(/\r?\n/)
    .slice(1)
    .filter((l) => l.trim())
    .map((l) => {
      const c = l.split(';')
      return {
        data: paraDataIso(c[0]) ?? c[0],
        debito: (c[1] ?? '').trim(),
        credito: (c[2] ?? '').trim(),
        valorCentavos: paraCentavos(c[3]) ?? 0,
      }
    })
}

export interface DiferencaMovimento {
  data: string
  conta: string
  debitoConversor: number
  debitoManual: number
  creditoConversor: number
  creditoManual: number
}

export interface ResultadoComparativo {
  movimentoOk: boolean
  diferencasMovimento: DiferencaMovimento[]
  linhasIguais: number
  soNoConversor: LinhaCsv[]
  soNoManual: LinhaCsv[]
  totais: { conversor: number; manual: number }
}

function movimento(linhas: LinhaCsv[]) {
  const m = new Map<string, { d: number; c: number }>()
  for (const l of linhas) {
    for (const [conta, lado] of [[l.debito, 'd'], [l.credito, 'c']] as const) {
      if (!conta) continue
      const k = `${l.data}|${conta}`
      const v = m.get(k) ?? { d: 0, c: 0 }
      v[lado] += l.valorCentavos
      m.set(k, v)
    }
  }
  return m
}

const chave = (l: LinhaCsv) => `${l.data}|${l.debito}|${l.credito}|${l.valorCentavos}`

export function comparar(conversor: LinhaCsv[], manual: LinhaCsv[]): ResultadoComparativo {
  const mc = movimento(conversor)
  const mm = movimento(manual)
  const diferencasMovimento: DiferencaMovimento[] = []
  for (const k of new Set([...mc.keys(), ...mm.keys()])) {
    const a = mc.get(k) ?? { d: 0, c: 0 }
    const b = mm.get(k) ?? { d: 0, c: 0 }
    if (a.d !== b.d || a.c !== b.c) {
      const [data, conta] = k.split('|')
      diferencasMovimento.push({ data, conta, debitoConversor: a.d, debitoManual: b.d, creditoConversor: a.c, creditoManual: b.c })
    }
  }
  diferencasMovimento.sort((x, y) => (x.data + x.conta).localeCompare(y.data + y.conta))

  // Linhas: casa uma a uma (multiconjunto).
  const restantes = new Map<string, LinhaCsv[]>()
  manual.forEach((l) => restantes.set(chave(l), [...(restantes.get(chave(l)) ?? []), l]))
  let linhasIguais = 0
  const soNoConversor: LinhaCsv[] = []
  for (const l of conversor) {
    const fila = restantes.get(chave(l))
    if (fila?.length) {
      fila.pop()
      linhasIguais++
    } else soNoConversor.push(l)
  }
  const soNoManual = [...restantes.values()].flat()
  const total = (ls: LinhaCsv[]) => ls.reduce((s, l) => s + l.valorCentavos, 0)

  return {
    movimentoOk: diferencasMovimento.length === 0,
    diferencasMovimento,
    linhasIguais,
    soNoConversor,
    soNoManual,
    totais: { conversor: total(conversor), manual: total(manual) },
  }
}
