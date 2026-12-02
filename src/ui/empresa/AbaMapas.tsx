/**
 * ABA MAPAS ESPECIAIS (1 conta Protheus → N contas Domínio)
 *  - Por Item Contábil: a conta do Protheus é aberta na Domínio pelo item
 *    (ex.: fornecedores individuais), a partir de um ano; antes dele, ou
 *    sem item, vai para a conta genérica.
 *  - Depreciação: a despesa única do Protheus é aberta pela contrapartida
 *    (a depreciação acumulada de cada classe de bem).
 */
import { useState } from 'react'
import type { MapaDepreciacao, MapaItemContabil } from '../../core/config/tipos'
import { somenteDigitos } from '../../core/util'
import type { PropsAba } from './EditorEmpresa'

const red = (v: string) => somenteDigitos(v).replace(/^0+(?=\d)/, '')

export default function AbaMapas({ config, alterar, editavel }: PropsAba) {
  const [novaItem, setNovaItem] = useState({ conta: '', ano: String(new Date().getFullYear()), generica: '' })
  const [novaDep, setNovaDep] = useState('')
  const nome = (r: string) => {
    const c = config.plano.find((x) => x.reduzido === r)
    return !r ? '' : !c ? '⚠ não existe no plano' : !c.analitica ? '⚠ sintética' : c.nome
  }

  const setItem = (conta: string, m: MapaItemContabil | null) =>
    alterar({ ...config, mapasItem: m ? config.mapasItem.map((x) => (x.contaProtheus === conta ? m : x)) : config.mapasItem.filter((x) => x.contaProtheus !== conta) })
  const setDep = (conta: string, m: MapaDepreciacao | null) =>
    alterar({
      ...config,
      mapasDepreciacao: m ? config.mapasDepreciacao.map((x) => (x.contaProtheus === conta ? m : x)) : config.mapasDepreciacao.filter((x) => x.contaProtheus !== conta),
    })

  return (
    <>
      <datalist id="contas-analiticas-mapas">
        {config.plano.filter((c) => c.analitica).map((c) => <option key={c.reduzido} value={c.reduzido}>{`${c.classificacao} ${c.nome}`}</option>)}
      </datalist>

      <h3>Por Item Contábil</h3>
      {!config.mapasItem.length && <p className="dica">Nenhum mapa por item.</p>}
      {config.mapasItem.map((m) => (
        <div key={m.contaProtheus} className="bloco">
          <div className="linha">
            <strong>Conta Protheus {m.contaProtheus}</strong>
            <label>A partir do ano
              <input className="curto" type="number" disabled={!editavel} value={m.anoIndividualizacao}
                onChange={(e) => setItem(m.contaProtheus, { ...m, anoIndividualizacao: Number(e.target.value) })} />
            </label>
            <label>Conta genérica (reduzido)
              <input className="curto" list="contas-analiticas-mapas" disabled={!editavel} defaultValue={m.contaGenerica} key={m.contaGenerica}
                onBlur={(e) => red(e.target.value) !== m.contaGenerica && setItem(m.contaProtheus, { ...m, contaGenerica: red(e.target.value) })} />
            </label>
            <span className="dica">{m.contaGenerica ? nome(m.contaGenerica) : 'Sem genérica: item sem mapa bloqueia'}</span>
            {editavel && <button className="link" onClick={() => confirm(`Excluir o mapa da conta ${m.contaProtheus}?`) && setItem(m.contaProtheus, null)}>excluir mapa</button>}
          </div>
          <ChaveValor
            rotuloChave="Item Contábil" rotuloValor="Reduzido individual" editavel={editavel} valores={m.itens} nome={nome}
            normalizarChave={(v) => v.trim()} onChange={(itens) => setItem(m.contaProtheus, { ...m, itens })}
          />
        </div>
      ))}
      {editavel && (
        <div className="linha">
          <label>Conta Protheus<input value={novaItem.conta} onChange={(e) => setNovaItem({ ...novaItem, conta: e.target.value })} /></label>
          <label>A partir do ano<input className="curto" type="number" value={novaItem.ano} onChange={(e) => setNovaItem({ ...novaItem, ano: e.target.value })} /></label>
          <label>Genérica (opcional)<input className="curto" list="contas-analiticas-mapas" value={novaItem.generica} onChange={(e) => setNovaItem({ ...novaItem, generica: e.target.value })} /></label>
          <button className="secundario" disabled={!somenteDigitos(novaItem.conta) || config.mapasItem.some((x) => x.contaProtheus === somenteDigitos(novaItem.conta))}
            onClick={() => {
              alterar({ ...config, mapasItem: [...config.mapasItem, { contaProtheus: somenteDigitos(novaItem.conta), anoIndividualizacao: Number(novaItem.ano), contaGenerica: red(novaItem.generica), itens: {} }] })
              setNovaItem({ ...novaItem, conta: '', generica: '' })
            }}>
            Novo mapa por item
          </button>
        </div>
      )}

      <h3>Depreciação por classe de bem</h3>
      {!config.mapasDepreciacao.length && <p className="dica">Nenhum mapa de depreciação.</p>}
      {config.mapasDepreciacao.map((m) => (
        <div key={m.contaProtheus} className="bloco">
          <div className="linha">
            <strong>Despesa de depreciação Protheus {m.contaProtheus}</strong>
            {editavel && <button className="link" onClick={() => confirm(`Excluir o mapa da conta ${m.contaProtheus}?`) && setDep(m.contaProtheus, null)}>excluir mapa</button>}
          </div>
          <ChaveValor
            rotuloChave="Deprec. acumulada Protheus (contrapartida)" rotuloValor="Reduzido da despesa na Domínio" editavel={editavel}
            valores={m.porContrapartida} nome={nome} normalizarChave={somenteDigitos} onChange={(porContrapartida) => setDep(m.contaProtheus, { ...m, porContrapartida })}
          />
        </div>
      ))}
      {editavel && (
        <div className="linha">
          <label>Conta de despesa Protheus<input value={novaDep} onChange={(e) => setNovaDep(e.target.value)} /></label>
          <button className="secundario" disabled={!somenteDigitos(novaDep) || config.mapasDepreciacao.some((x) => x.contaProtheus === somenteDigitos(novaDep))}
            onClick={() => { alterar({ ...config, mapasDepreciacao: [...config.mapasDepreciacao, { contaProtheus: somenteDigitos(novaDep), porContrapartida: {} }] }); setNovaDep('') }}>
            Novo mapa de depreciação
          </button>
        </div>
      )}
    </>
  )
}

/** Tabela "chave → reduzido" com inclusão e exclusão. */
function ChaveValor({ rotuloChave, rotuloValor, valores, onChange, editavel, nome, normalizarChave }: {
  rotuloChave: string
  rotuloValor: string
  valores: Record<string, string>
  onChange: (v: Record<string, string>) => void
  editavel: boolean
  nome: (reduzido: string) => string
  normalizarChave: (v: string) => string
}) {
  const [nova, setNova] = useState({ chave: '', valor: '' })
  const entradas = Object.entries(valores).sort(([a], [b]) => a.localeCompare(b))
  return (
    <table>
      <thead><tr><th>{rotuloChave}</th><th>{rotuloValor}</th><th>Conta Domínio</th>{editavel && <th></th>}</tr></thead>
      <tbody>
        {entradas.map(([k, v]) => (
          <tr key={k} className={nome(v).startsWith('⚠') ? 'status-vermelho' : ''}>
            <td>{k}</td>
            <td>
              {editavel ? (
                <input className="curto" list="contas-analiticas-mapas" defaultValue={v} key={v}
                  onBlur={(e) => red(e.target.value) !== v && onChange({ ...valores, [k]: red(e.target.value) })} />
              ) : v}
            </td>
            <td>{nome(v)}</td>
            {editavel && <td><button className="link" onClick={() => { const n = { ...valores }; delete n[k]; onChange(n) }}>excluir</button></td>}
          </tr>
        ))}
        {editavel && (
          <tr>
            <td><input className="curto" value={nova.chave} onChange={(e) => setNova({ ...nova, chave: e.target.value })} /></td>
            <td><input className="curto" list="contas-analiticas-mapas" value={nova.valor} onChange={(e) => setNova({ ...nova, valor: e.target.value })} /></td>
            <td>{nome(red(nova.valor))}</td>
            <td>
              <button className="secundario" disabled={!normalizarChave(nova.chave) || !red(nova.valor) || normalizarChave(nova.chave) in valores}
                onClick={() => { onChange({ ...valores, [normalizarChave(nova.chave)]: red(nova.valor) }); setNova({ chave: '', valor: '' }) }}>
                incluir
              </button>
            </td>
          </tr>
        )}
      </tbody>
    </table>
  )
}
