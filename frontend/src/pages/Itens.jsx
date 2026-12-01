import { useEffect, useState } from "react";
import api from "../services/api";
import "./Itens.css";

const Itens = () => {
  const [itens, setItens] = useState([]);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let cancelled = false;

    api
      .get("/item")
      .then(({ data }) => {
        if (!data.success || !Array.isArray(data.result)) {
          throw new Error("Resposta inválida ao carregar itens");
        }
        if (!cancelled) {
          setItens(data.result);
          setStatus("ready");
        }
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="itens-page">
      <header className="itens-header">
        <h1>Itens</h1>
        <p>Todos os itens</p>
      </header>

      <div className="itens-toolbar">
        <div className="itens-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m16 16 4 4" />
          </svg>
          <input type="search" aria-label="Pesquise por código ou nome" placeholder="Pesquise por código ou nome..." disabled />
        </div>
        <button type="button" className="itens-reload" disabled>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 7v5h-5M4 17v-5h5" />
            <path d="M5.5 9a7 7 0 0 1 11.6-2L20 12M4 12l2.9 5a7 7 0 0 0 11.6-2" />
          </svg>
          Recarregar
        </button>
      </div>

      {status === "loading" && <p className="itens-message">Carregando itens...</p>}
      {status === "error" && (
        <p className="itens-message itens-error" role="alert">
          Não foi possível carregar os itens.
        </p>
      )}
      {status === "ready" && (
        <div className="itens-table-wrapper" role="region" aria-label="Lista de itens" tabIndex={0}>
          <table className="itens-table">
            <thead>
              <tr>
                <th scope="col">Código</th>
                <th scope="col">Nome do item</th>
                <th scope="col">Descrição</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {itens.length === 0 ? (
                <tr>
                  <td className="itens-empty" colSpan={4}>
                    Nenhum item encontrado.
                  </td>
                </tr>
              ) : (
                itens.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <span className="itens-code">{item.code}</span>
                    </td>
                    <th scope="row">{item.name}</th>
                    <td>{item.desc || <span className="itens-no-description">N/A</span>}</td>
                    <td className="itens-actions">
                      <button type="button" className="itens-details" disabled aria-label={`Ver mais sobre ${item.name}`}>
                        Ver mais
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
};

export default Itens;
