import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Toast from "../../components/Toast";
import SearchInput from "../../components/SearchInput";
import { ACCESS } from "../../config/permissions";
import { useAuth } from "../../contexts/authContext";
import api from "../../services/api";
import { matchesSearch } from "../../utils/search";
import "./Chips.css";

const parsePriceInCents = (price) => {
  const normalizedPrice = price.trim();

  if (!/^\d+(?:[.,]\d{1,2})?$/.test(normalizedPrice)) return null;

  const value = Number(normalizedPrice.replace(",", "."));
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
};

const Chips = () => {
  const { can } = useAuth();
  const createDialogRef = useRef(null);
  const [chips, setChips] = useState([]);
  const [status, setStatus] = useState("loading");
  const [searchTerm, setSearchTerm] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  const [toastMessage, setToastMessage] = useState(location.state?.toast ?? "");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createForm, setCreateForm] = useState({
    name: "",
    code: "",
    desc: "",
    price: "",
  });
  const filteredChips = useMemo(() => chips.filter((chip) => matchesSearch(chip, searchTerm, ["code", "name"])), [chips, searchTerm]);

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

  const openCreateDialog = () => {
    setCreateError("");
    createDialogRef.current?.showModal();
  };

  const closeCreateDialog = () => {
    if (!isCreating) createDialogRef.current?.close();
  };

  const handleCreateChange = (event) => {
    const { name, value } = event.target;
    setCreateForm((current) => ({ ...current, [name]: value }));
    setCreateError("");
  };

  const handleCreateSubmit = async (event) => {
    event.preventDefault();

    const price = parsePriceInCents(createForm.price);
    if (price === null) {
      setCreateError("Informe um preço válido com no máximo duas casas decimais.");
      return;
    }

    setIsCreating(true);
    setCreateError("");

    try {
      const { data } = await api.post("/chip", {
        name: createForm.name.trim(),
        code: createForm.code.trim(),
        desc: createForm.desc.trim(),
        price,
      });

      if (!data.success || !data.result) {
        throw new Error(data.message || "Não foi possível criar o chip");
      }

      setChips((current) => [...current, data.result]);
      setCreateForm({ name: "", code: "", desc: "", price: "" });
      setToastMessage(`Item "${data.result.name}" criado com sucesso.`);
      createDialogRef.current?.close();
    } catch (error) {
      setCreateError(error.response?.data?.message || error.message || "Não foi possível criar o chip.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <main className="chips-page">
      <header className="chips-header">
        <div>
          <h1>Chips</h1>
          <p>Todos os chips</p>
        </div>
        {can(ACCESS.write) && (
          <button type="button" className="chips-create-button" onClick={openCreateDialog}>
            Criar chip
          </button>
        )}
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
                    {searchTerm.trim() ? "Nenhum chip corresponde à pesquisa." : "Nenhum chip encontrado."}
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
                        aria-label={`Ver mais sobre ${chip.name}`}>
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
      {can(ACCESS.write) && (
        <dialog
          className="chips-create-dialog"
          ref={createDialogRef}
          aria-labelledby="chips-create-title"
          onCancel={(event) => {
            if (isCreating) event.preventDefault();
          }}>
          <form onSubmit={handleCreateSubmit} aria-labelledby="chips-create-title">
            <header className="chips-create-header">
              <div>
                <p className="chips-eyebrow">Novo cadastro</p>
                <h1 id="chips-create-title">Criar chip</h1>
              </div>
              <button type="button" className="chips-dialog-close" onClick={closeCreateDialog} disabled={isCreating} aria-label="Cancelar criação">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
            </header>

            <div className="chips-create-fields">
              <div className="chips-form-field">
                <label htmlFor="chip-create-name">Nome</label>
                <input id="chip-create-name" name="name" type="text" value={createForm.name} onChange={handleCreateChange} required autoFocus />
              </div>

              <div className="chips-form-field">
                <label htmlFor="chip-create-code">Código</label>
                <input
                  id="chip-create-code"
                  name="code"
                  type="text"
                  value={createForm.code}
                  onChange={handleCreateChange}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                  required
                />
              </div>

              <div className="chips-form-field chips-form-field-wide">
                <label htmlFor="chip-create-description">Descrição</label>
                <textarea id="chip-create-description" name="desc" value={createForm.desc} onChange={handleCreateChange} rows={4} required />
              </div>

              <div className="chips-form-field chips-form-field-wide">
                <label htmlFor="chip-create-price">Preço</label>
                <div className="chips-price-input">
                  <span aria-hidden="true">R$</span>
                  <input
                    id="chip-create-price"
                    name="price"
                    type="text"
                    inputMode="decimal"
                    placeholder="100,00"
                    value={createForm.price}
                    onChange={handleCreateChange}
                    aria-describedby="chip-create-price-help"
                    required
                  />
                </div>
              </div>
            </div>

            {createError && (
              <p className="chips-create-error" role="alert">
                {createError}
              </p>
            )}

            <div className="chips-create-actions">
              <button type="button" className="chips-button chips-button-secondary" onClick={closeCreateDialog} disabled={isCreating}>
                Cancelar
              </button>
              <button type="submit" className="chips-button chips-button-primary" disabled={isCreating}>
                {isCreating ? "Criando..." : "Criar chip"}
              </button>
            </div>
          </form>
        </dialog>
      )}
      {toastMessage && <Toast message={toastMessage} duration={4000} type="success" onClose={() => setToastMessage("")} />}
    </main>
  );
};

export default Chips;
