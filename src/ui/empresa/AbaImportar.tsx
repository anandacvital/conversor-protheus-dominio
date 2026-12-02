/**
 * ABA IMPORTAR E EXPORTAR
 *  - Importar a planilha de configuração (modelo da Etapa 1): substitui a
 *    configuração inteira. É o caminho para trazer as empresas que já
 *    foram montadas em Excel.
 *  - Baixar a configuração em planilha (mesmo modelo): cópia de segurança e
 *    revisão no Excel. O arquivo baixado é do usuário: não vai ao GitHub.
 */
import { useState } from 'react'
import { lerPlanilhaConfig, type ResultadoConfig } from '../../core/config/planilhaConfig'
import { resumoDePara } from '../../core/empresas/depara'
import { baixar, gerarPlanilhaConfig, lerXlsx } from '../arquivos'
import type { PropsAba } from './EditorEmpresa'

export default function AbaImportar({ config, alterar, editavel, nomeEmpresa }: PropsAba & { nomeEmpresa: string }) {
  const [lido, setLido] = useState<(ResultadoConfig & { arquivo: string }) | null>(null)
  const [erro, setErro] = useState('')

  const abrir = async (f: File) => {
    setErro('')
    try {
      setLido({ ...lerPlanilhaConfig(await lerXlsx(f)), arquivo: f.name })
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <>
      <h3>Baixar configuração em planilha</h3>
      <p className="dica">Mesmo formato do modelo: pode ser reimportada. Guarde no Drive, nunca no GitHub.</p>
      <button className="secundario" onClick={async () => baixar(`CONFIG_${nomeEmpresa}_${new Date().toISOString().slice(0, 10)}.xlsx`, await gerarPlanilhaConfig(config))}>
        Baixar planilha
      </button>

      {editavel && (
        <>
          <h3>Importar planilha de configuração</h3>
          <p className="dica">
            Substitui plano, de/para, mapas, lotes excluídos e parâmetros pelos da planilha. As sinalizações e os padrões de apuração
            atuais são mantidos. Nada é salvo até você clicar em "Salvar no Drive".
          </p>
          <label className="arquivo">
            Escolher planilha (.xlsx)
            <input type="file" accept=".xlsx" onChange={(e) => { if (e.target.files?.[0]) abrir(e.target.files[0]); e.target.value = '' }} />
          </label>
          {lido && (
            <>
              <p className={`mensagem ${lido.erros.length ? 'info' : 'ok'}`}>
                {lido.arquivo}: {lido.config.plano.length} contas no plano, {lido.config.depara.length} linhas de de/para (
                {Object.entries(resumoDePara(lido.config.depara)).map(([s, n]) => `${n} ${s.replace('_', ' ').toLowerCase()}`).join(', ')}),{' '}
                {lido.config.mapasItem.length} mapa(s) por item, {lido.config.mapasDepreciacao.length} de depreciação,{' '}
                {lido.config.regras.lotesExcluidos.length} lote(s) excluído(s).
              </p>
              {lido.erros.length > 0 && <ul className="avisos">{lido.erros.slice(0, 50).map((e, i) => <li key={i}>{e}</li>)}</ul>}
              <div className="linha">
                <button
                  onClick={() => {
                    if (config.depara.length && !confirm(`Substituir a configuração atual (${config.depara.length} linhas de de/para) pela planilha?`)) return
                    alterar({
                      ...lido.config,
                      regras: {
                        ...lido.config.regras,
                        sinalizacoes: config.regras.sinalizacoes,
                        apuracao: { ...lido.config.regras.apuracao, padroesHistorico: config.regras.apuracao.padroesHistorico },
                      },
                    })
                    setLido(null)
                  }}
                >
                  Substituir configuração pela planilha
                </button>
                <button className="secundario" onClick={() => setLido(null)}>Cancelar</button>
              </div>
            </>
          )}
          {erro && <p className="mensagem erro">{erro}</p>}
        </>
      )}
    </>
  )
}
