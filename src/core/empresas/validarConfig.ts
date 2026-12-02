/**
 * CONFERÊNCIA DA CONFIGURAÇÃO DE UMA EMPRESA
 * ------------------------------------------------------------------
 * Roda antes de salvar e na tela de resumo. Bloqueio (VERMELHO) impede
 * salvar? Não: salvar trabalho incompleto é normal no cadastro. Os
 * problemas aparecem na tela e a CONVERSÃO é que trava nas contas ruins.
 * ------------------------------------------------------------------
 */
import type { ConfigEmpresa } from '../config/tipos'
import { conferirPlano } from '../dominio/planoContas'

export interface Problema {
  nivel: 'VERMELHO' | 'AMARELO'
  onde: 'Plano' | 'De/para' | 'Mapas' | 'Regras'
  texto: string
}

export function validarConfig(config: ConfigEmpresa): Problema[] {
  const p: Problema[] = []
  const plano = new Map(config.plano.map((c) => [c.reduzido, c]))
  const conferirReduzido = (red: string, onde: Problema['onde'], contexto: string) => {
    if (!red) return
    const c = plano.get(red)
    if (!c) p.push({ nivel: 'VERMELHO', onde, texto: `${contexto}: reduzido ${red} não existe no plano` })
    else if (!c.analitica) p.push({ nivel: 'VERMELHO', onde, texto: `${contexto}: reduzido ${red} (${c.nome}) é sintético` })
  }

  if (!config.plano.length) p.push({ nivel: 'VERMELHO', onde: 'Plano', texto: 'Plano de contas da Domínio não importado' })
  conferirPlano(config.plano).forEach((t) => p.push({ nivel: 'VERMELHO', onde: 'Plano', texto: t }))

  const vistas = new Set<string>()
  for (const r of config.depara) {
    if (vistas.has(r.contaProtheus)) p.push({ nivel: 'VERMELHO', onde: 'De/para', texto: `Conta ${r.contaProtheus} repetida` })
    vistas.add(r.contaProtheus)
    conferirReduzido(r.reduzido, 'De/para', `Conta ${r.contaProtheus}`)
    if (r.status !== 'PENDENTE' && !r.reduzido) {
      p.push({ nivel: 'VERMELHO', onde: 'De/para', texto: `Conta ${r.contaProtheus}: status ${r.status} sem reduzido` })
    }
  }
  const pendentes = config.depara.filter((r) => r.status === 'PENDENTE').length
  if (pendentes) p.push({ nivel: 'AMARELO', onde: 'De/para', texto: `${pendentes} conta(s) PENDENTE(S): bloqueiam a conversão se aparecerem no movimento` })

  for (const m of config.mapasItem) {
    conferirReduzido(m.contaGenerica, 'Mapas', `Item contábil da conta ${m.contaProtheus}, genérica`)
    Object.entries(m.itens).forEach(([item, red]) => conferirReduzido(red, 'Mapas', `Conta ${m.contaProtheus}, item ${item}`))
    if (vistas.has(m.contaProtheus)) {
      p.push({ nivel: 'AMARELO', onde: 'Mapas', texto: `Conta ${m.contaProtheus} está no MapaItem e no de/para: vale o MapaItem` })
    }
  }
  for (const m of config.mapasDepreciacao) {
    Object.entries(m.porContrapartida).forEach(([contra, red]) =>
      conferirReduzido(red, 'Mapas', `Depreciação ${m.contaProtheus} × ${contra}`),
    )
  }

  for (const padrao of config.regras.sinalizacoes.map((s) => s.padrao)) {
    try {
      new RegExp(padrao)
    } catch {
      p.push({ nivel: 'VERMELHO', onde: 'Regras', texto: `Sinalização com padrão inválido: ${padrao}` })
    }
  }
  return p
}
