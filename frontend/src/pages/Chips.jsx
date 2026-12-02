import { useEffect, useState } from "react";
import api from "../services/api";
import "./Chips.css";

const Chips = () => {
  const [chips, setChips] = useState([]);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let cancelled = false;

    api
      .get("/chip")
      .then(({ data }) => {
        if (!data.success || !Array.isArray(data.result)) {
          throw new Error("Resposta inválida ao carregar chips");
        }
        if (!cancelled) {
          setChips(data.result);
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
    <main className="chips-page">
      <header className="chips-header">
        <h1>Chips</h1>
        <p>Todos os chips</p>
      </header>

      <div className="chips-toolbar">
        <div className="chips-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m16 16 4 4" />
          </svg>
          <input type="search" aria-label="Pesquise por código ou nome" placeholder="Pesquise por código ou nome..." disabled />
        </div>
        <button type="button" className="chips-reload" disabled>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 7v5h-5M4 17v-5h5" />
            <path d="M5.5 9a7 7 0 0 1 11.6-2L20 12M4 12l2.9 5a7 7 0 0 0 11.6-2" />
          </svg>
          Recarregar
        </button>
      </div>

      {status === "loading" && <p className="chips-message">Carregando chips...</p>}
      {status === "error" && (
        <p className="chips-message chips-error" role="alert">
          Não foi possível carregar os chips.
        </p>
      )}
      {status === "ready" && (
        <div className="chips-table-wrapper" role="region" aria-label="Lista de chips" tabIndex={0}>
          <table className="chips-table">
            <thead>
              <tr>
                <th scope="col">Código</th>
                <th scope="col">Nome do chip</th>
                <th scope="col">Descrição</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {chips.length === 0 ? (
                <tr>
                  <td className="chips-empty" colSpan={4}>
                    Nenhum chip encontrado.
                  </td>
                </tr>
              ) : (
                chips.map((chip) => (
                  <tr key={chip._id}>
                    <td>
                      <span className="chips-code">{chip.code}</span>
                    </td>
                    <th scope="row">{chip.name}</th>
                    <td>{chip.desc || <span className="chips-no-description">N/A</span>}</td>
                    <td className="chips-actions">
                      <button type="button" className="chips-details" disabled aria-label={`Ver mais sobre ${chip.name}`}>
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

export default Chips;
