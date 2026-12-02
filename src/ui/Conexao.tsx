/**
 * BARRA DE CONEXÃO: entrar com Google e abrir a pasta raiz do Drive.
 * Usada no topo das telas que precisam do Drive. Quando a sessão está
 * pronta, mostra só uma linha discreta com o usuário e a pasta.
 */
import { useState } from 'react'
import { config, configuracaoCompleta } from '../config'
import { entrar, sair } from '../google/auth'
import { criarPasta, idDoLink, metadados, usuarioAtual } from '../google/drive'
import { escolherPasta, seletorDisponivel } from '../google/seletor'
import { pastaDaUrl, useSessao } from './sessao'

export default function Conexao() {
  const { usuario, pasta, setUsuario, usarPasta } = useSessao()
  const [link, setLink] = useState(pastaDaUrl() ?? '')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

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

  const login = () =>
    agir(async () => {
      await entrar()
      setUsuario(await usuarioAtual())
      // Favorito com ?pasta=ID: abre a pasta direto após o login.
      const id = pastaDaUrl()
      if (id) {
        const m = await metadados(id)
        usarPasta({ id: m.id, nome: m.name })
      }
    })

  if (usuario && pasta) {
    return (
      <p className="dica">
        {usuario.email} · pasta <strong>{pasta.nome}</strong> ·{' '}
        <button className="link" onClick={() => { sair(); location.reload() }}>Sair</button>
      </p>
    )
  }

  return (
    <section className="cartao">
      <h2>Conectar ao Google Drive</h2>
      {!configuracaoCompleta() && <p className="mensagem erro">Client ID do Google não configurado (docs/CONFIGURAR_GOOGLE.md).</p>}
      {!usuario ? (
        <button disabled={ocupado || !configuracaoCompleta()} onClick={login}>Entrar com Google</button>
      ) : (
        <>
          <p className="dica">Conectado como {usuario.email}. Agora abra a pasta raiz do conversor.</p>
          <div className="linha">
            {seletorDisponivel() && (
              <button disabled={ocupado} onClick={() => agir(async () => { const p = await escolherPasta(); if (p) usarPasta(p) })}>
                Escolher pasta no Drive
              </button>
            )}
            <button
              className="secundario"
              disabled={ocupado}
              onClick={() => agir(async () => { const p = await criarPasta(config.nomePastaRaiz); usarPasta({ id: p.id, nome: p.name }) })}
            >
              Criar pasta {config.nomePastaRaiz}
            </button>
          </div>
          <div className="linha">
            <input placeholder="ou cole o link da pasta do Drive" value={link} onChange={(e) => setLink(e.target.value)} />
            <button
              className="secundario"
              disabled={ocupado || !link}
              onClick={() =>
                agir(async () => {
                  const id = idDoLink(link)
                  if (!id) throw new Error('Link ou ID de pasta inválido.')
                  const m = await metadados(id)
                  usarPasta({ id: m.id, nome: m.name })
                })
              }
            >
              Abrir pelo link
            </button>
          </div>
        </>
      )}
      {erro && <p className="mensagem erro">{erro}</p>}
    </section>
  )
}
