import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Toast from "../../components/Toast";
import SearchInput from "../../components/SearchInput";
import api from "../../services/api";
import { matchesSearch } from "../../utils/search";
import "./Itens.css";

const Itens = () => {
  const [itens, setItens] = useState([]);
  const [status, setStatus] = useState("loading");
  const [searchTerm, setSearchTerm] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  const [toastMessage, setToastMessage] = useState(location.state?.toast ?? "");
  const filteredItens = useMemo(
    () =>
      itens.filter((item) => matchesSearch(item, searchTerm, ["code", "name"])),
    [itens, searchTerm],
  );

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

  useEffect(() => {
    if (!location.state?.toast) return;
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  return (
    <main className="itens-page">
      <header className="itens-header">
        <h1>Itens</h1>
        <p>Todos os itens</p>
      </header>

      <div className="itens-toolbar">
        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          label="Pesquisar itens por código ou nome"
          placeholder="Pesquise por código ou nome..."
          name="item-search"
          disabled={status !== "ready"}
        />
        {/* <button type="button" className="itens-reload" disabled>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 7v5h-5M4 17v-5h5" />
            <path d="M5.5 9a7 7 0 0 1 11.6-2L20 12M4 12l2.9 5a7 7 0 0 0 11.6-2" />
          </svg>
          Recarregar
        </button> */}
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
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              {filteredItens.length === 0 ? (
                <tr>
                  <td className="itens-empty" colSpan={4}>
                    {searchTerm.trim()
                      ? "Nenhum item corresponde à pesquisa."
                      : "Nenhum item encontrado."}
                  </td>
                </tr>
              ) : (
                filteredItens.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <span className="itens-code">{item.code}</span>
                    </td>
                    <th scope="row">{item.name}</th>
                    <td>{item.desc || <span className="itens-no-description">N/A</span>}</td>
                    <td className="itens-actions">
                      <Link
                        className="itens-details"
                        to={`/itens/${encodeURIComponent(item.code)}`}
                        state={{ itemId: item._id, itemCode: item.code }}
                        aria-label={`Ver mais sobre ${item.name}`}
                      >
                        Ver mais
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
      {toastMessage && (
        <Toast
          message={toastMessage}
          duration={4000}
          type="success"
          onClose={() => setToastMessage("")}
        />
      )}
    </main>
  );
};

export default Itens;
