/**
 * TELA DA ETAPA 0 — DIAGNÓSTICO
 * ------------------------------------------------------------------
 * Antes de construir o conversor, esta tela confirma na prática que:
 *   1. o login Google funciona;
 *   2. dois usuários conseguem ler e gravar a MESMA pasta no Drive;
 *   3. a Domínio aceita o CSV gerado (e qual o limite do histórico).
 * Guiada em passos, na ordem em que devem ser feitos.
 * ------------------------------------------------------------------
 */
import { useState } from 'react'
import { config, configuracaoCompleta } from '../config'
import { entrar, sair } from '../google/auth'
import {
  buscarNaPasta,
  buscarOuCriarPasta,
  criarJson,
  criarPasta,
  ErroConflito,
  gravarArquivo,
  gravarJsonSeguro,
  idDoLink,
  lerJson,
  metadados,
  usuarioAtual,
} from '../google/drive'
import { escolherPasta, seletorDisponivel } from '../google/seletor'
import { gerarCsvDominio } from '../core/csv/dominio'
import { montarLotesTeste } from '../core/csv/csvTeste'

interface RegistroAcesso {
  usuario: string
  email: string
  quando: string
}
interface TesteAcesso {
  registros: RegistroAcesso[]
}

type Mensagem = { tipo: 'ok' | 'erro' | 'info'; texto: string }

/** A pasta raiz pode vir no endereço (?pasta=ID) para facilitar o favorito. */
const pastaDaUrl = () => new URLSearchParams(location.search).get('pasta')

function guardarPastaNaUrl(id: string) {
  const url = new URL(location.href)
  url.searchParams.set('pasta', id)
  history.replaceState(null, '', url)
}

export default function App() {
  const [usuario, setUsuario] = useState<{ nome: string; email: string } | null>(null)
  const [pasta, setPasta] = useState<{ id: string; nome: string } | null>(null)
  const [linkPasta, setLinkPasta] = useState(pastaDaUrl() ?? '')
  const [acessos, setAcessos] = useState<RegistroAcesso[]>([])
  const [msg, setMsg] = useState<Record<string, Mensagem | undefined>>({})
  const [ocupado, setOcupado] = useState(false)
  const [csvForm, setCsvForm] = useState({ data: '', contaA: '', contaB: '' })
  const [csvPrevia, setCsvPrevia] = useState<{ texto: string; bytes: Uint8Array; avisos: string[] } | null>(null)

  /** Executa uma ação mostrando "aguarde" e a mensagem de erro no passo certo. */
  async function executar(passo: string, acao: () => Promise<Mensagem | void>) {
    setOcupado(true)
    setMsg((m) => ({ ...m, [passo]: { tipo: 'info', texto: 'Aguarde...' } }))
    try {
      const r = await acao()
      setMsg((m) => ({ ...m, [passo]: r ?? undefined }))
    } catch (e) {
      setMsg((m) => ({ ...m, [passo]: { tipo: 'erro', texto: (e as Error).message } }))
    } finally {
      setOcupado(false)
    }
  }

  const passoLogin = () =>
    executar('login', async () => {
      await entrar()
      const u = await usuarioAtual()
      setUsuario(u)
      return { tipo: 'ok', texto: `Conectado como ${u.nome} (${u.email}).` }
    })

  const usarPasta = (p: { id: string; nome: string }) => {
    setPasta(p)
    guardarPastaNaUrl(p.id)
  }

  const criarPastaRaiz = () =>
    executar('pasta', async () => {
      const p = await criarPasta(config.nomePastaRaiz)
      await criarPasta('_config', p.id)
      usarPasta({ id: p.id, nome: p.name })
      return {
        tipo: 'ok',
        texto: `Pasta "${p.name}" criada no seu Drive. Compartilhe-a com o segundo usuário do teste (como Editor).`,
      }
    })

  const abrirPastaPeloLink = () =>
    executar('pasta', async () => {
      const id = idDoLink(linkPasta)
      if (!id) throw new Error('Link ou ID de pasta inválido. Copie o link da pasta no Drive.')
      const m = await metadados(id)
      usarPasta({ id: m.id, nome: m.name })
      return { tipo: 'ok', texto: `Pasta "${m.name}" aberta pelo link.` }
    })

  const abrirPastaPeloSeletor = () =>
    executar('pasta', async () => {
      const p = await escolherPasta()
      if (!p) return { tipo: 'info', texto: 'Seleção cancelada.' }
      usarPasta(p)
      return { tipo: 'ok', texto: `Pasta "${p.nome}" escolhida pelo seletor do Google.` }
    })

  /** Teste 2: grava o próprio acesso no JSON compartilhado e lê os dos outros. */
  const registrarAcesso = () =>
    executar('drive', async () => {
      const cfg = await buscarOuCriarPasta('_config', pasta!.id)
      const nome = 'teste_acesso.json'
      const existente = await buscarNaPasta(cfg.id, nome)
      const novo: RegistroAcesso = { usuario: usuario!.nome, email: usuario!.email, quando: new Date().toISOString() }
      let dados: TesteAcesso
      if (existente) {
        const lido = await lerJson<TesteAcesso>(existente.id)
        dados = { registros: [...lido.dados.registros, novo] }
        await gravarJsonSeguro(lido, dados)
      } else {
        dados = { registros: [novo] }
        await criarJson(nome, cfg.id, dados)
      }
      setAcessos(dados.registros)
      const outros = new Set(dados.registros.map((r) => r.email).filter((e) => e !== usuario!.email))
      return outros.size
        ? { tipo: 'ok', texto: `Sucesso: você leu e gravou um arquivo criado por outro usuário (${[...outros].join(', ')}).` }
        : { tipo: 'info', texto: 'Acesso gravado. Agora o SEGUNDO usuário deve fazer este mesmo passo.' }
    })

  /** Teste 3: simula duas pessoas salvando o mesmo arquivo ao mesmo tempo. */
  const testarConflito = () =>
    executar('conflito', async () => {
      const cfg = await buscarOuCriarPasta('_config', pasta!.id)
      const arq = await buscarNaPasta(cfg.id, 'teste_acesso.json')
      if (!arq) throw new Error('Faça primeiro o passo "Registrar meu acesso".')
      const telaA = await lerJson<TesteAcesso>(arq.id)
      const telaB = await lerJson<TesteAcesso>(arq.id)
      await gravarJsonSeguro(telaA, telaA.dados) // a "tela A" salva primeiro
      try {
        await gravarJsonSeguro(telaB, telaB.dados) // a "tela B" tenta salvar uma versão velha
        return { tipo: 'erro', texto: 'FALHA: a segunda gravação deveria ter sido recusada.' }
      } catch (e) {
        if (e instanceof ErroConflito) return { tipo: 'ok', texto: 'Proteção funcionando: ' + e.message }
        throw e
      }
    })

  const gerarCsv = () =>
    executar('csv', async () => {
      const { data, contaA, contaB } = csvForm
      if (!data || !contaA || !contaB) throw new Error('Preencha a data e as duas contas.')
      const r = gerarCsvDominio(montarLotesTeste({ data, contaA: contaA.trim(), contaB: contaB.trim() }))
      setCsvPrevia(r)
      return { tipo: 'ok', texto: 'Arquivo gerado. Confira a prévia e salve no Drive ou baixe.' }
    })

  const nomeCsv = 'TESTE_IMPORTACAO_DOMINIO.csv'
  const blobCsv = () => new Blob([csvPrevia!.bytes as BlobPart], { type: 'text/csv' })

  const salvarCsvDrive = () =>
    executar('csv', async () => {
      const testes = await buscarOuCriarPasta('_testes', pasta!.id)
      await gravarArquivo(nomeCsv, testes.id, blobCsv())
      return { tipo: 'ok', texto: `Salvo em ${pasta!.nome}/_testes/${nomeCsv}.` }
    })

  function baixarCsv() {
    const url = URL.createObjectURL(blobCsv())
    const a = Object.assign(document.createElement('a'), { href: url, download: nomeCsv })
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="pagina">
      <header className="topo">
        <div>
          <h1>Conversor Protheus → Domínio</h1>
          <p>Etapa 0 · Diagnóstico do ambiente</p>
        </div>
        {usuario && (
          <button className="secundario" onClick={() => { sair(); location.reload() }}>
            Sair ({usuario.email})
          </button>
        )}
      </header>

      <main>
        <aside className="aviso">
          Nada é guardado neste navegador. Ao fechar a aba, tudo some; o que precisa ficar vai para o seu Google Drive.
        </aside>

        {!configuracaoCompleta() && (
          <section className="cartao erro">
            <h2>Configuração pendente</h2>
            <p>
              O Client ID do Google não foi configurado. Siga o guia <code>docs/CONFIGURAR_GOOGLE.md</code> do
              repositório.
            </p>
          </section>
        )}

        <Passo n={1} titulo="Entrar com a conta Google" mensagem={msg.login} feito={!!usuario}>
          <button disabled={ocupado || !configuracaoCompleta() || !!usuario} onClick={passoLogin}>
            Entrar com Google
          </button>
        </Passo>

        <Passo n={2} titulo="Pasta raiz no Drive" mensagem={msg.pasta} feito={!!pasta} bloqueado={!usuario}>
          {pasta ? (
            <p>
              Usando a pasta <strong>{pasta.nome}</strong>. Salve esta página nos favoritos: o endereço já leva a pasta.
            </p>
          ) : (
            <>
              <p>Primeiro usuário: crie a pasta. Segundo usuário: abra a pasta que foi compartilhada com você.</p>
              <div className="linha">
                <button disabled={ocupado} onClick={criarPastaRaiz}>Criar pasta {config.nomePastaRaiz}</button>
                {seletorDisponivel() && (
                  <button className="secundario" disabled={ocupado} onClick={abrirPastaPeloSeletor}>
                    Escolher pasta existente
                  </button>
                )}
              </div>
              <div className="linha">
                <input
                  placeholder="ou cole aqui o link da pasta do Drive"
                  value={linkPasta}
                  onChange={(e) => setLinkPasta(e.target.value)}
                />
                <button className="secundario" disabled={ocupado || !linkPasta} onClick={abrirPastaPeloLink}>
                  Abrir pelo link
                </button>
              </div>
            </>
          )}
        </Passo>

        <Passo n={3} titulo="Teste de acesso compartilhado" mensagem={msg.drive} bloqueado={!pasta}>
          <p>
            Cada usuário clica uma vez. O teste passa quando o segundo usuário consegue gravar no arquivo criado pelo
            primeiro.
          </p>
          <button disabled={ocupado} onClick={registrarAcesso}>Registrar meu acesso</button>
          {acessos.length > 0 && (
            <table>
              <thead><tr><th>Usuário</th><th>E-mail</th><th>Quando</th></tr></thead>
              <tbody>
                {acessos.map((a, i) => (
                  <tr key={i}><td>{a.usuario}</td><td>{a.email}</td><td>{new Date(a.quando).toLocaleString('pt-BR')}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Passo>

        <Passo n={4} titulo="Teste de proteção contra sobrescrita" mensagem={msg.conflito} bloqueado={!pasta}>
          <p>Simula duas pessoas salvando o mesmo arquivo ao mesmo tempo. A segunda gravação deve ser recusada.</p>
          <button disabled={ocupado} onClick={testarConflito}>Executar teste</button>
        </Passo>

        <Passo n={5} titulo="CSV de teste para importar na Domínio" mensagem={msg.csv} bloqueado={!pasta}>
          <p>
            Use uma <strong>empresa de teste</strong> da Domínio. Informe uma data de período aberto e dois códigos
            reduzidos de contas analíticas dessa empresa. Veja o roteiro em <code>docs/TESTE_IMPORTACAO_DOMINIO.md</code>.
          </p>
          <div className="linha">
            <label>Data<input type="date" value={csvForm.data} onChange={(e) => setCsvForm({ ...csvForm, data: e.target.value })} /></label>
            <label>Conta A (reduzido)<input value={csvForm.contaA} onChange={(e) => setCsvForm({ ...csvForm, contaA: e.target.value })} /></label>
            <label>Conta B (reduzido)<input value={csvForm.contaB} onChange={(e) => setCsvForm({ ...csvForm, contaB: e.target.value })} /></label>
            <button disabled={ocupado} onClick={gerarCsv}>Gerar</button>
          </div>
          {csvPrevia && (
            <>
              <pre className="previa">{csvPrevia.texto}</pre>
              {csvPrevia.avisos.length > 0 && (
                <ul className="avisos">{csvPrevia.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul>
              )}
              <div className="linha">
                <button disabled={ocupado} onClick={salvarCsvDrive}>Salvar no Drive</button>
                <button className="secundario" onClick={baixarCsv}>Baixar</button>
              </div>
            </>
          )}
        </Passo>
      </main>
    </div>
  )
}

function Passo(props: {
  n: number
  titulo: string
  mensagem?: Mensagem
  feito?: boolean
  bloqueado?: boolean
  children: React.ReactNode
}) {
  return (
    <section className={`cartao ${props.bloqueado ? 'bloqueado' : ''}`}>
      <h2>
        <span className={`numero ${props.feito ? 'feito' : ''}`}>{props.feito ? '✓' : props.n}</span>
        {props.titulo}
      </h2>
      {props.bloqueado ? <p className="dica">Conclua o passo anterior.</p> : props.children}
      {props.mensagem && <p className={`mensagem ${props.mensagem.tipo}`}>{props.mensagem.texto}</p>}
    </section>
  )
}
