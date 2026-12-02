/** Tabela paginada simples (listas de milhares de linhas sem travar a tela). */
import { useEffect, useState, type ReactNode } from 'react'

export default function Paginado<T>({
  itens,
  cabecalho,
  linha,
  porPagina = 100,
}: {
  itens: T[]
  cabecalho: ReactNode
  linha: (item: T, indice: number) => ReactNode
  porPagina?: number
}) {
  const [pagina, setPagina] = useState(0)
  const total = Math.max(1, Math.ceil(itens.length / porPagina))
  useEffect(() => {
    if (pagina >= total) setPagina(0)
  }, [total, pagina])
  const inicio = pagina * porPagina
  return (
    <>
      <table>
        <thead>{cabecalho}</thead>
        <tbody>{itens.slice(inicio, inicio + porPagina).map((x, i) => linha(x, inicio + i))}</tbody>
      </table>
      {total > 1 && (
        <div className="linha paginacao">
          <button className="secundario" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>‹ Anterior</button>
          <span className="dica">
            Página {pagina + 1} de {total} · {itens.length.toLocaleString('pt-BR')} linhas
          </span>
          <button className="secundario" disabled={pagina >= total - 1} onClick={() => setPagina(pagina + 1)}>Próxima ›</button>
        </div>
      )}
    </>
  )
}
