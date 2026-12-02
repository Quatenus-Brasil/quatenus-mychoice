import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Toast from "../../components/Toast";
import SearchInput from "../../components/SearchInput";
import api from "../../services/api";
import { matchesSearch } from "../../utils/search";
import "./Chips.css";

const Chips = () => {
  const [chips, setChips] = useState([]);
  const [status, setStatus] = useState("loading");
  const [searchTerm, setSearchTerm] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  const [toastMessage, setToastMessage] = useState(location.state?.toast ?? "");
  const filteredChips = useMemo(
    () =>
      chips.filter((chip) => matchesSearch(chip, searchTerm, ["code", "name"])),
    [chips, searchTerm],
  );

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

  useEffect(() => {
    if (!location.state?.toast) return;
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  return (
    <main className="chips-page">
      <header className="chips-header">
        <h1>Chips</h1>
        <p>Todos os chips</p>
      </header>

      <div className="chips-toolbar">
        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          label="Pesquisar chips por código ou nome"
          placeholder="Pesquise por código ou nome..."
          name="chip-search"
          disabled={status !== "ready"}
        />
        {/* <button type="button" className="chips-reload" disabled>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 7v5h-5M4 17v-5h5" />
            <path d="M5.5 9a7 7 0 0 1 11.6-2L20 12M4 12l2.9 5a7 7 0 0 0 11.6-2" />
          </svg>
          Recarregar
        </button> */}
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
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              {filteredChips.length === 0 ? (
                <tr>
                  <td className="chips-empty" colSpan={4}>
                    {searchTerm.trim()
                      ? "Nenhum chip corresponde à pesquisa."
                      : "Nenhum chip encontrado."}
                  </td>
                </tr>
              ) : (
                filteredChips.map((chip) => (
                  <tr key={chip._id}>
                    <td>
                      <span className="chips-code">{chip.code}</span>
                    </td>
                    <th scope="row">{chip.name}</th>
                    <td>{chip.desc || <span className="chips-no-description">N/A</span>}</td>
                    <td className="chips-actions">
                      <Link
                        className="chips-details"
                        to={`/chips/${encodeURIComponent(chip.code)}`}
                        state={{ chipId: chip._id, chipCode: chip.code }}
                        aria-label={`Ver mais sobre ${chip.name}`}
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

export default Chips;
