/**
 * LANÇAMENTOS AVULSOS: ajustes que não vieram do Protheus, incluídos na
 * revisão com motivo obrigatório. Saem como partida dobrada em lote
 * próprio, com " - AVULSO REVISAO" no complemento do histórico.
 */
import { useMemo, useState } from 'react'
import type { ContaDominio } from '../../core/config/tipos'
import { contasAnaliticas } from '../../core/empresas/depara'
import { adicionarAvulso, removerAvulso, type Resultado } from '../../core/revisao/decisoes'
import type { Rascunho } from '../../core/revisao/modelo'
import type { ResultadoRevisao } from '../../core/revisao/revisao'
import { formatarMoeda, paraCentavos } from '../../core/util'

const VAZIO = { data: '', contaDebito: '', contaCredito: '', valor: '', historico: '', motivo: '' }

export default function Avulsos({
  resultado,
  rascunho,
  plano,
  periodo,
  decidir,
  usuario,
}: {
  resultado: ResultadoRevisao
  rascunho: Rascunho
  plano: ContaDominio[]
  periodo: string
  decidir: (f: (r: Rascunho) => Resultado) => string[]
  usuario: string
}) {
  const [aberto, setAberto] = useState(false)
  const [f, setF] = useState({ ...VAZIO, data: `${periodo}-01` })
  const nomes = useMemo(() => new Map(plano.map((c) => [c.reduzido, c.nome])), [plano])
  const analiticas = useMemo(() => contasAnaliticas(plano), [plano])
  const erros = new Map(resultado.avulsos.map((a) => [a.id, a.erros]))
  const valor = paraCentavos(f.valor) ?? NaN
  const nome = (r: string) => (r ? nomes.get(r) ?? 'fora do plano' : '')

  const incluir = () => {
    decidir((r) =>
      adicionarAvulso(r, { data: f.data, contaDebito: f.contaDebito, contaCredito: f.contaCredito, valorCentavos: valor, historico: f.historico, motivo: f.motivo }, usuario),
    )
    setF({ ...VAZIO, data: f.data })
  }

  return (
    <section className="cartao">
      <h2><span className="numero">4</span>Lançamentos avulsos ({rascunho.avulsos.length})</h2>
      <p className="dica">Ajustes que não estão no CTBA102. Cada um exige motivo e fica registrado no log com seu e-mail.</p>

      {rascunho.avulsos.length > 0 && (
        <table>
          <thead><tr><th>Id</th><th>Data</th><th>Débito</th><th>Crédito</th><th className="num">Valor</th><th>Histórico</th><th>Motivo</th><th>Por</th><th></th></tr></thead>
          <tbody>
            {rascunho.avulsos.map((a) => {
              const e = erros.get(a.id) ?? []
              return (
                <tr key={a.id} className={e.length ? 'status-vermelho' : ''}>
                  <td>{a.id}</td>
                  <td>{a.data.split('-').reverse().join('/')}</td>
                  <td>{a.contaDebito} {nome(a.contaDebito)}</td>
                  <td>{a.contaCredito} {nome(a.contaCredito)}</td>
                  <td className="num">{formatarMoeda(a.valorCentavos)}</td>
                  <td className="texto-curto">{a.historico}{e.length > 0 && <div className="texto-vermelho">{e.join('; ')}</div>}</td>
                  <td className="texto-curto">{a.motivo}</td>
                  <td>{a.por}</td>
                  <td><button className="secundario" onClick={() => decidir((r) => removerAvulso(r, a.id, usuario))}>Remover</button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      {!aberto ? (
        <button className="secundario" onClick={() => setAberto(true)}>Incluir lançamento avulso</button>
      ) : (
        <div className="bloco">
          <datalist id="contas-avulso">{analiticas.map((c) => <option key={c.reduzido} value={c.reduzido}>{c.nome}</option>)}</datalist>
          <div className="linha">
            <label>Data<input type="date" value={f.data} min={`${periodo}-01`} max={`${periodo}-31`} onChange={(e) => setF({ ...f, data: e.target.value })} /></label>
            <label>Débito (reduzido)<input list="contas-avulso" value={f.contaDebito} onChange={(e) => setF({ ...f, contaDebito: e.target.value.trim() })} /></label>
            <span className="dica">{nome(f.contaDebito)}</span>
            <label>Crédito (reduzido)<input list="contas-avulso" value={f.contaCredito} onChange={(e) => setF({ ...f, contaCredito: e.target.value.trim() })} /></label>
            <span className="dica">{nome(f.contaCredito)}</span>
            <label>Valor<input inputMode="decimal" value={f.valor} placeholder="0,00" onChange={(e) => setF({ ...f, valor: e.target.value })} /></label>
          </div>
          <div className="linha">
            <label className="largo">Histórico<input value={f.historico} onChange={(e) => setF({ ...f, historico: e.target.value })} /></label>
            <label className="largo">Motivo (obrigatório)<input value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} /></label>
          </div>
          <div className="linha">
            <button
              disabled={!f.data || !f.contaDebito || !f.contaCredito || !(valor > 0) || !f.historico.trim() || f.motivo.trim().length < 5}
              onClick={incluir}
            >
              Incluir
            </button>
            <button className="secundario" onClick={() => setAberto(false)}>Fechar</button>
            {f.valor && !(valor > 0) && <span className="texto-vermelho">Valor inválido.</span>}
          </div>
        </div>
      )}
    </section>
  )
}
