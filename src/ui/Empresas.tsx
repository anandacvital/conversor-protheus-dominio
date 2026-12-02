/**
 * TELA DE EMPRESAS (ETAPA 2)
 * ------------------------------------------------------------------
 * Lista as empresas cadastradas na pasta do Drive, cadastra empresa nova e
 * abre o editor da configuração (plano, de/para, mapas e regras).
 * Tudo é lido e gravado no Drive; nada fica no navegador.
 * ------------------------------------------------------------------
 */
import { useEffect, useState } from 'react'
import { formatarCnpj } from '../core/empresas/cnpj'
import { empresasAtivas, type CadastroEmpresas, type Empresa } from '../core/empresas/modelo'
import { abrirCadastro, criarEmpresa } from '../google/cadastro'
import type { JsonDrive } from '../google/drive'
import Conexao from './Conexao'
import EditorEmpresa from './empresa/EditorEmpresa'
import { useSessao } from './sessao'

export default function Empresas() {
  const { usuario, pasta, log } = useSessao()
  const [cadastro, setCadastro] = useState<JsonDrive<CadastroEmpresas> | null>(null)
  const [aberta, setAberta] = useState<Empresa | null>(null)
  const [nova, setNova] = useState({ cnpj: '', nomeCurto: '', razaoSocial: '' })
  const [mostrarNova, setMostrarNova] = useState(false)
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function agir(acao: () => Promise<void>) {
    setOcupado(true)
    setErro('')
    try {
      await acao()
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  const recarregar = () => agir(async () => setCadastro(await abrirCadastro(pasta!.id)))

  useEffect(() => {
    if (pasta) recarregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pasta?.id])

  const cadastrar = () =>
    agir(async () => {
      const r = await criarEmpresa(cadastro!, nova, usuario!)
      await log?.registrar([{ cnpj: r.empresa.cnpj, acao: 'EMPRESA_CRIADA', depois: { nomeCurto: r.empresa.nomeCurto } }])
      setCadastro(r.cadastro)
      setNova({ cnpj: '', nomeCurto: '', razaoSocial: '' })
      setMostrarNova(false)
      setAberta(r.empresa)
    })

  if (!usuario || !pasta) return <Conexao />

  if (aberta && cadastro) {
    return <EditorEmpresa empresa={aberta} outras={empresasAtivas(cadastro.dados).filter((e) => e.cnpj !== aberta.cnpj)} onFechar={() => setAberta(null)} />
  }

  const lista = cadastro ? empresasAtivas(cadastro.dados) : []
  return (
    <div>
      <Conexao />
      <section className="cartao">
        <h2>Empresas cadastradas</h2>
        {!cadastro && ocupado && <p className="dica">Carregando do Drive...</p>}
        {cadastro && !lista.length && <p className="dica">Nenhuma empresa ainda. Cadastre a primeira abaixo.</p>}
        {lista.length > 0 && (
          <table>
            <thead>
              <tr><th>Empresa</th><th>CNPJ</th><th>Razão social</th><th>Cadastrada por</th><th></th></tr>
            </thead>
            <tbody>
              {lista.map((e) => (
                <tr key={e.cnpj}>
                  <td><strong>{e.nomeCurto}</strong></td>
                  <td>{formatarCnpj(e.cnpj)}</td>
                  <td>{e.razaoSocial ?? ''}</td>
                  <td>{e.criadaPor}</td>
                  <td><button className="secundario" onClick={() => setAberta(e)}>Abrir</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="linha">
          <button className="secundario" disabled={ocupado} onClick={recarregar}>Atualizar lista</button>
          {!mostrarNova && <button disabled={ocupado || !cadastro} onClick={() => setMostrarNova(true)}>Cadastrar empresa</button>}
        </div>
      </section>

      {mostrarNova && (
        <section className="cartao">
          <h2>Nova empresa</h2>
          <p className="dica">
            O CNPJ identifica a empresa e não muda. O nome curto aparece nas telas e no nome das pastas (pode ser
            alterado depois). Aceita CNPJ alfanumérico.
          </p>
          <div className="linha">
            <label>CNPJ<input value={nova.cnpj} onChange={(e) => setNova({ ...nova, cnpj: e.target.value })} /></label>
            <label>Nome curto<input value={nova.nomeCurto} maxLength={30} onChange={(e) => setNova({ ...nova, nomeCurto: e.target.value })} /></label>
          </div>
          <div className="linha">
            <label style={{ flex: 1 }}>Razão social (opcional)<input value={nova.razaoSocial} onChange={(e) => setNova({ ...nova, razaoSocial: e.target.value })} /></label>
          </div>
          <div className="linha">
            <button disabled={ocupado || !nova.cnpj || !nova.nomeCurto} onClick={cadastrar}>Cadastrar</button>
            <button className="secundario" onClick={() => setMostrarNova(false)}>Cancelar</button>
          </div>
        </section>
      )}
      {erro && <p className="mensagem erro">{erro}</p>}
    </div>
  )
}
