import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SearchInput from "../../components/SearchInput";
import api from "../../services/api";
import { matchesSearch } from "../../utils/search";
import NoImage from "../../assets/noimageavailable.webp";
import "./Combos.css";

const Combos = () => {
  const [combos, setCombos] = useState([]);
  const [status, setStatus] = useState("loading");
  const [searchTerm, setSearchTerm] = useState("");
  const filteredCombos = useMemo(
    () =>
      combos.filter((combo) =>
        matchesSearch(
          {
            code: combo.baseFamily?.code,
            name: combo.baseFamily?.name,
          },
          searchTerm,
          ["code", "name"],
        ),
      ),
    [combos, searchTerm],
  );

  useEffect(() => {
    let cancelled = false;

    api
      .get("/combo")
      .then(({ data }) => {
        if (!data.success || !Array.isArray(data.result)) {
          throw new Error("Resposta inválida ao carregar combos");
        }

        if (!cancelled) {
          setCombos(data.result);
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
    <main className="combos-page">
      <header className="combos-header">
        <div>
          <h1>Combos</h1>
          <p>Todos os combos</p>
        </div>
      </header>

      <div className="combos-toolbar">
        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          label="Pesquisar combos por código ou nome"
          placeholder="Pesquise por código ou nome..."
          name="combo-search"
          disabled={status !== "ready"}
        />
      </div>

      {status === "loading" && <p className="combos-message">Carregando combos...</p>}
      {status === "error" && (
        <p className="combos-message combos-error" role="alert">
          Não foi possível carregar os combos.
        </p>
      )}
      {status === "ready" &&
        (filteredCombos.length === 0 ? (
          <p className="combos-empty">{searchTerm.trim() ? "Nenhum combo corresponde à pesquisa." : "Nenhum combo encontrado."}</p>
        ) : (
          <ul className="combos-grid" role="list" aria-label="Lista de combos">
            {filteredCombos.map((combo) => {
              const family = combo.baseFamily;
              const productCount = combo.products?.length ?? 0;

              return (
                <li className="combos-list-item" key={combo._id}>
                  <article className="combos-card">
                    <img
                      className="combos-card-banner"
                      src={combo.banner?.replace("/t/", "/t/w_500,h_150,c_scale,q_auto,f_auto/") || NoImage}
                      width="500"
                      height="150"
                      loading="lazy"
                      alt={combo.banner ? `Banner do combo ${family?.name}` : `Banner indisponível para ${family?.name}`}
                    />

                    <header className="combos-card-header">
                      <span className="combos-code">{family?.code || "Sem código"}</span>
                      <h2>{family?.name || "Combo sem nome"}</h2>
                    </header>

                    <div className="combos-card-content">
                      <p className="combos-card-description">{family?.desc || "Sem descrição."}</p>
                    </div>

                    <footer className="combos-card-footer">
                      <span>{productCount === 1 ? "1 produto" : `${productCount} produtos`}</span>
                      <Link
                        className="combos-details-button"
                        to={`/combos/${encodeURIComponent(family?.code || combo._id)}`}
                        state={{ comboId: combo._id, comboCode: family?.code }}
                        aria-label={`Ver mais de ${family?.name || "combo"}`}>
                        Ver mais
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true">
                          <path d="m9 18 6-6-6-6" />
                        </svg>
                      </Link>
                    </footer>
                  </article>
                </li>
              );
            })}
          </ul>
        ))}
    </main>
  );
};

export default Combos;
