/**
 * EDITOR DA CONFIGURAÇÃO DE UMA EMPRESA
 * ------------------------------------------------------------------
 * Fluxo de edição seguro:
 *   1. abre em modo LEITURA (qualquer um consulta);
 *   2. "Editar" pega a trava da empresa (ninguém mais edita ao mesmo tempo);
 *   3. as alterações ficam na memória da aba até "Salvar no Drive";
 *   4. salvar confere trava + versão do arquivo e grava o log (antes/depois);
 *   5. "Terminar edição" libera a trava.
 * Fechar a aba com alterações não salvas: o navegador pede confirmação.
 * ------------------------------------------------------------------
 */
import { useEffect, useMemo, useState } from 'react'
import type { ConfigEmpresa } from '../../core/config/tipos'
import { formatarCnpj } from '../../core/empresas/cnpj'
import { resumoDePara } from '../../core/empresas/depara'
import { diferencas, type EntradaLog } from '../../core/empresas/log'
import type { ArquivoConfig, Empresa } from '../../core/empresas/modelo'
import type { SituacaoTrava } from '../../core/empresas/trava'
import { validarConfig } from '../../core/empresas/validarConfig'
import { abrirConfig, adquirirTrava, consultarTrava, liberarTrava, salvarConfig } from '../../google/cadastro'
import { ErroConflito, type JsonDrive } from '../../google/drive'
import { useSessao } from '../sessao'
import AbaDePara from './AbaDePara'
import AbaImportar from './AbaImportar'
import AbaMapas from './AbaMapas'
import AbaPlano from './AbaPlano'
import AbaRegras from './AbaRegras'

const ABAS = ['Resumo', 'Plano', 'De/para', 'Mapas', 'Regras', 'Importar e exportar'] as const
type Aba = (typeof ABAS)[number]

export interface PropsAba {
  config: ConfigEmpresa
  /** Aplica uma alteração (só funciona em modo edição). */
  alterar: (nova: ConfigEmpresa) => void
  editavel: boolean
}

export default function EditorEmpresa({ empresa, outras, onFechar }: { empresa: Empresa; outras: Empresa[]; onFechar: () => void }) {
  const { usuario, log } = useSessao()
  const [lido, setLido] = useState<JsonDrive<ArquivoConfig> | null>(null)
  const [config, setConfig] = useState<ConfigEmpresa | null>(null)
  const [trava, setTrava] = useState<SituacaoTrava | null>(null)
  const [aba, setAba] = useState<Aba>('Resumo')
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro' | 'info'; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const editavel = trava?.tipo === 'minha'
  const alterado = !!lido && !!config && JSON.stringify(config) !== JSON.stringify(lido.dados.config)

  async function agir(acao: () => Promise<void>) {
    setOcupado(true)
    setMsg(null)
    try {
      await acao()
    } catch (e) {
      setMsg({ tipo: 'erro', texto: (e as Error).message })
    } finally {
      setOcupado(false)
    }
  }

  const carregar = () =>
    agir(async () => {
      const l = await abrirConfig(empresa)
      setLido(l)
      setConfig(l.dados.config)
      setTrava(await consultarTrava(empresa, usuario!))
    })

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresa.cnpj])

  // Aviso do navegador ao fechar a aba com alterações não salvas.
  useEffect(() => {
    if (!alterado) return
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [alterado])

  const editar = (assumir = false) =>
    agir(async () => {
      await adquirirTrava(empresa, usuario!, assumir)
      // Relê depois de pegar a trava: garante editar a versão mais nova.
      const l = await abrirConfig(empresa)
      setLido(l)
      setConfig(l.dados.config)
      setTrava(await consultarTrava(empresa, usuario!))
      setMsg({ tipo: 'info', texto: 'Modo edição: só você edita esta empresa agora (trava de 2 horas, renovada a cada salvamento).' })
    })

  const salvar = () =>
    agir(async () => {
      try {
        const novo = await salvarConfig(lido!, config!, empresa, usuario!)
        setLido(novo)
        const hora = new Date().toLocaleTimeString('pt-BR')
        try {
          await log?.registrar(entradasDoLog(empresa.cnpj, lido!.dados.config, config!))
          setMsg({ tipo: 'ok', texto: `Salvo no Drive às ${hora}.` })
        } catch (e) {
          setMsg({ tipo: 'info', texto: `Salvo no Drive às ${hora}, mas o log de alterações falhou: ${(e as Error).message}` })
        }
      } catch (e) {
        if (e instanceof ErroConflito) throw new Error(`${e.message} Suas alterações continuam na tela: anote-as, recarregue e refaça.`)
        throw e
      }
    })

  const terminar = () =>
    agir(async () => {
      if (alterado && !confirm('Há alterações não salvas. Descartar e terminar a edição?')) return
      await liberarTrava(empresa, usuario!)
      await carregar()
    })

  const descartar = () => {
    if (lido && confirm('Descartar as alterações não salvas?')) setConfig(lido.dados.config)
  }

  const problemas = useMemo(() => (config ? validarConfig(config) : []), [config])

  if (!config || !lido) {
    return (
      <section className="cartao">
        <button className="link" onClick={onFechar}>← Empresas</button>
        <p className="dica">{ocupado ? 'Carregando do Drive...' : ''}</p>
        {msg && <p className={`mensagem ${msg.tipo}`}>{msg.texto}</p>}
      </section>
    )
  }

  const props: PropsAba = { config, alterar: (n) => editavel && setConfig(n), editavel }
  const resumo = resumoDePara(config.depara)

  return (
    <div>
      <section className="cartao">
        <button className="link" disabled={ocupado} onClick={() => (alterado && !confirm('Há alterações não salvas. Sair mesmo assim?') ? null : onFechar())}>
          ← Empresas
        </button>
        <h2 style={{ marginTop: 10 }}>{empresa.nomeCurto} <span className="dica">{formatarCnpj(empresa.cnpj)}</span></h2>
        <p className="dica">
          Última gravação: {lido.dados.atualizadoPor} em {new Date(lido.dados.atualizadoEm).toLocaleString('pt-BR')}.
        </p>
        <div className="linha">
          {trava?.tipo === 'livre' && <button disabled={ocupado} onClick={() => editar()}>Editar</button>}
          {trava?.tipo === 'vencida' && (
            <button disabled={ocupado} onClick={() => confirm(`A edição de ${trava.trava.nome} venceu. Assumir?`) && editar(true)}>
              Assumir edição (trava vencida de {trava.trava.nome})
            </button>
          )}
          {trava?.tipo === 'ocupada' && (
            <p className="mensagem info">
              Em edição por {trava.trava.nome} ({trava.trava.email}) até {new Date(trava.trava.ate).toLocaleTimeString('pt-BR')}. Você
              pode consultar, mas não editar.
            </p>
          )}
          {editavel && (
            <>
              <button disabled={ocupado || !alterado} onClick={salvar}>Salvar no Drive</button>
              <button className="secundario" disabled={ocupado || !alterado} onClick={descartar}>Descartar alterações</button>
              <button className="secundario" disabled={ocupado} onClick={terminar}>Terminar edição</button>
            </>
          )}
          {!editavel && <button className="secundario" disabled={ocupado} onClick={carregar}>Recarregar</button>}
        </div>
        {alterado && <p className="mensagem info">Há alterações não salvas.</p>}
        {msg && <p className={`mensagem ${msg.tipo}`}>{msg.texto}</p>}
      </section>

      <nav className="abas sub">
        {ABAS.map((a) => (
          <button key={a} className={aba === a ? 'ativa' : ''} onClick={() => setAba(a)}>{a}</button>
        ))}
      </nav>

      <section className="cartao">
        {aba === 'Resumo' && (
          <>
            <div className="indicadores">
              <Indicador rotulo="Contas no plano" valor={config.plano.length} />
              <Indicador rotulo="Analíticas" valor={config.plano.filter((c) => c.analitica).length} />
              <Indicador rotulo="De/para aprovados" valor={resumo.DIRETO + resumo.APROVADO} cor="verde" />
              <Indicador rotulo="A confirmar" valor={resumo.A_CONFIRMAR} cor="amarelo" />
              <Indicador rotulo="Pendentes" valor={resumo.PENDENTE} cor={resumo.PENDENTE ? 'vermelho' : undefined} />
              <Indicador rotulo="Mapas especiais" valor={config.mapasItem.length + config.mapasDepreciacao.length} />
            </div>
            <h3>Conferência da configuração</h3>
            {!problemas.length && <p className="mensagem ok">Nenhum problema encontrado.</p>}
            <ul className="avisos">
              {problemas.slice(0, 200).map((p, i) => (
                <li key={i} className={p.nivel === 'VERMELHO' ? 'texto-vermelho' : ''}>
                  <strong>{p.onde}:</strong> {p.texto}
                </li>
              ))}
            </ul>
            {problemas.length > 200 && <p className="dica">... e mais {problemas.length - 200}.</p>}
          </>
        )}
        {aba === 'Plano' && <AbaPlano {...props} />}
        {aba === 'De/para' && <AbaDePara {...props} outras={outras} nomeEmpresa={empresa.nomeCurto} />}
        {aba === 'Mapas' && <AbaMapas {...props} />}
        {aba === 'Regras' && <AbaRegras {...props} />}
        {aba === 'Importar e exportar' && <AbaImportar {...props} nomeEmpresa={empresa.nomeCurto} />}
      </section>
    </div>
  )
}

function Indicador({ rotulo, valor, cor }: { rotulo: string; valor: number; cor?: string }) {
  return (
    <div className={`indicador ${cor ?? ''}`}>
      <span>{rotulo}</span>
      <strong>{valor.toLocaleString('pt-BR')}</strong>
    </div>
  )
}

/** O que vai para o log ao salvar: só as diferenças, por parte da configuração. */
function entradasDoLog(cnpj: string, antes: ConfigEmpresa, depois: ConfigEmpresa): Omit<EntradaLog, 'quando' | 'email'>[] {
  const e: Omit<EntradaLog, 'quando' | 'email'>[] = []
  diferencas(antes.depara, depois.depara, (r) => r.contaProtheus).forEach((d) =>
    e.push({ cnpj, acao: 'DEPARA_ALTERADO', chave: d.chave, antes: d.antes, depois: d.depois }),
  )
  const planoMudou = diferencas(antes.plano, depois.plano, (c) => c.reduzido)
  if (planoMudou.length) {
    e.push({
      cnpj,
      acao: 'PLANO_ALTERADO',
      observacao: `${antes.plano.length} → ${depois.plano.length} contas; ${planoMudou.length} incluída(s), alterada(s) ou excluída(s)`,
      depois: planoMudou.slice(0, 500),
    })
  }
  diferencas(antes.mapasItem, depois.mapasItem, (m) => m.contaProtheus).forEach((d) =>
    e.push({ cnpj, acao: 'MAPA_ITEM_ALTERADO', chave: d.chave, antes: d.antes, depois: d.depois }),
  )
  diferencas(antes.mapasDepreciacao, depois.mapasDepreciacao, (m) => m.contaProtheus).forEach((d) =>
    e.push({ cnpj, acao: 'MAPA_DEPRECIACAO_ALTERADO', chave: d.chave, antes: d.antes, depois: d.depois }),
  )
  if (JSON.stringify(antes.regras) !== JSON.stringify(depois.regras)) {
    e.push({ cnpj, acao: 'REGRAS_ALTERADAS', antes: antes.regras, depois: depois.regras })
  }
  return e
}
