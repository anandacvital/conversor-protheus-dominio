/**
 * PROPOSTAS DE REGRA: trocas de conta marcadas como "propor no de/para".
 * ------------------------------------------------------------------
 * "Gravar no de/para" leva as propostas abertas para o config.json da
 * empresa como A CONFIRMAR (nunca aprovadas: a aprovação continua no
 * cadastro). Usa a mesma trava de edição do cadastro e relê o config na
 * hora, para não sobrescrever o trabalho de outra pessoa.
 * ------------------------------------------------------------------
 */
import { useState } from 'react'
import type { ContaDominio } from '../../core/config/tipos'
import type { ArquivoConfig, Empresa } from '../../core/empresas/modelo'
import { gravarPropostas } from '../../core/revisao/decisoes'
import type { Rascunho } from '../../core/revisao/modelo'
import { abrirConfig, adquirirTrava, consultarTrava, liberarTrava, salvarConfig } from '../../google/cadastro'
import type { JsonDrive } from '../../google/drive'
import { useSessao } from '../sessao'

export default function Propostas({
  rascunho,
  empresa,
  plano,
  onGravadas,
}: {
  rascunho: Rascunho
  empresa: Empresa
  plano: ContaDominio[]
  onGravadas: (r: Rascunho, cfg: JsonDrive<ArquivoConfig>) => void
}) {
  const { usuario, log } = useSessao()
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string; lista?: string[] } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const abertas = rascunho.propostas.filter((p) => !p.gravadaEm)
  const gravadas = rascunho.propostas.filter((p) => p.gravadaEm)
  const nomes = new Map(plano.map((c) => [c.reduzido, c.nome]))

  if (!rascunho.propostas.length) return null

  async function gravar() {
    setOcupado(true)
    setMsg(null)
    let pegueiATrava = false
    try {
      const antes = await consultarTrava(empresa, usuario!)
      await adquirirTrava(empresa, usuario!) // recusa se outra pessoa está editando
      pegueiATrava = antes.tipo !== 'minha'
      const lido = await abrirConfig(empresa) // versão mais recente
      const g = gravarPropostas(lido.dados.config, rascunho, usuario!.email)
      const novo = g.gravadas ? await salvarConfig(lido, g.config, empresa, usuario!) : lido
      if (g.gravadas) {
        await log?.registrar(
          abertas
            .filter((p) => !g.recusadas.some((t) => t.startsWith(`Conta ${p.contaProtheus}:`)))
            .map((p) => ({ cnpj: empresa.cnpj, acao: 'DEPARA_PROPOSTA_GRAVADA', chave: p.contaProtheus, depois: { reduzido: p.reduzido, status: 'A_CONFIRMAR' }, observacao: `${rascunho.periodo} ${p.documento}` })),
        )
      }
      onGravadas(g.rascunho, novo)
      setMsg({
        tipo: g.recusadas.length ? 'erro' : 'ok',
        texto: `${g.gravadas} regra(s) gravada(s) no de/para como A CONFIRMAR.`,
        lista: g.recusadas,
      })
    } catch (e) {
      setMsg({ tipo: 'erro', texto: (e as Error).message })
    } finally {
      if (pegueiATrava) await liberarTrava(empresa, usuario!).catch(() => undefined)
      setOcupado(false)
    }
  }

  return (
    <section className="cartao">
      <h2><span className="numero">5</span>Propostas de regra no de/para</h2>
      <p className="dica">
        A troca já vale para este mês. Gravar no de/para faz a conta sair igual nos próximos meses, depois que quem cuida do cadastro aprovar.
      </p>
      <table>
        <thead><tr><th>Conta Protheus</th><th>Reduzido proposto</th><th>Origem</th><th>Por</th><th>Situação</th></tr></thead>
        <tbody>
          {[...abertas, ...gravadas].map((p) => (
            <tr key={`${p.contaProtheus}-${p.em}`} className={p.gravadaEm ? '' : 'status-amarelo'}>
              <td>{p.contaProtheus}</td>
              <td>{p.reduzido} {nomes.get(p.reduzido) ?? '(fora do plano)'}</td>
              <td className="texto-curto">{p.documento}</td>
              <td>{p.por}</td>
              <td>{p.gravadaEm ? `Gravada em ${new Date(p.gravadaEm).toLocaleString('pt-BR')}` : 'Aberta'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="linha">
        <button disabled={!abertas.length || ocupado} onClick={gravar}>{ocupado ? 'Gravando...' : `Gravar ${abertas.length} no de/para (A CONFIRMAR)`}</button>
      </div>
      {msg && (
        <div className={`mensagem ${msg.tipo}`}>
          {msg.texto}
          {msg.lista && msg.lista.length > 0 && <ul>{msg.lista.map((t, i) => <li key={i}>{t}</li>)}</ul>}
        </div>
      )}
    </section>
  )
}
