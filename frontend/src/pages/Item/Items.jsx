import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Toast from "../../components/Toast";
import SearchInput from "../../components/SearchInput";
import { ACCESS } from "../../config/permissions";
import { useAuth } from "../../contexts/authContext";
import api from "../../services/api";
import { matchesSearch } from "../../utils/search";
import "./Items.css";

const parsePriceInCents = (price) => {
  const normalizedPrice = price.trim();

  if (!/^\d+(?:[.,]\d{1,2})?$/.test(normalizedPrice)) return null;

  const value = Number(normalizedPrice.replace(",", "."));
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
};

const Items = () => {
  const { can } = useAuth();
  const createDialogRef = useRef(null);
  const [itens, setItens] = useState([]);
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
  const filteredItens = useMemo(() => itens.filter((item) => matchesSearch(item, searchTerm, ["code", "name"])), [itens, searchTerm]);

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
      const { data } = await api.post("/item", {
        name: createForm.name.trim(),
        code: createForm.code.trim(),
        desc: createForm.desc.trim(),
        price,
      });

      if (!data.success || !data.result) {
        throw new Error(data.message || "Não foi possível criar o item");
      }

      setItens((current) => [...current, data.result]);
      setCreateForm({ name: "", code: "", desc: "", price: "" });
      setToastMessage(`Item "${data.result.name}" criado com sucesso.`);
      createDialogRef.current?.close();
    } catch (error) {
      setCreateError(error.response?.data?.message || error.message || "Não foi possível criar o item.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <main className="itens-page">
      <header className="itens-header">
        <div>
          <h1>Itens</h1>
          <p>Todos os itens</p>
        </div>
        {can(ACCESS.write) && (
          <button type="button" className="itens-create-button" onClick={openCreateDialog}>
            Criar item
          </button>
        )}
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
                    {searchTerm.trim() ? "Nenhum item corresponde à pesquisa." : "Nenhum item encontrado."}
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
                        aria-label={`Ver mais sobre ${item.name}`}>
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
          className="itens-create-dialog"
          ref={createDialogRef}
          aria-labelledby="itens-create-title"
          onCancel={(event) => {
            if (isCreating) event.preventDefault();
          }}>
          <form onSubmit={handleCreateSubmit} aria-labelledby="itens-create-title">
            <header className="itens-create-header">
              <div>
                <p className="itens-eyebrow">Novo cadastro</p>
                <h1 id="itens-create-title">Criar item</h1>
              </div>
              <button type="button" className="itens-dialog-close" onClick={closeCreateDialog} disabled={isCreating} aria-label="Cancelar criação">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
            </header>

            <div className="itens-create-fields">
              <div className="itens-form-field">
                <label htmlFor="item-create-name">Nome</label>
                <input id="item-create-name" name="name" type="text" value={createForm.name} onChange={handleCreateChange} required autoFocus />
              </div>

              <div className="itens-form-field">
                <label htmlFor="item-create-code">Código</label>
                <input
                  id="item-create-code"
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

              <div className="itens-form-field itens-form-field-wide">
                <label htmlFor="item-create-description">Descrição</label>
                <textarea id="item-create-description" name="desc" value={createForm.desc} onChange={handleCreateChange} rows={4} required />
              </div>

              <div className="itens-form-field itens-form-field-wide">
                <label htmlFor="item-create-price">Preço</label>
                <div className="itens-price-input">
                  <span aria-hidden="true">R$</span>
                  <input
                    id="item-create-price"
                    name="price"
                    type="text"
                    inputMode="decimal"
                    placeholder="100,00"
                    value={createForm.price}
                    onChange={handleCreateChange}
                    aria-describedby="item-create-price-help"
                    required
                  />
                </div>
              </div>
            </div>

            {createError && (
              <p className="itens-create-error" role="alert">
                {createError}
              </p>
            )}

            <div className="itens-create-actions">
              <button type="button" className="itens-button itens-button-secondary" onClick={closeCreateDialog} disabled={isCreating}>
                Cancelar
              </button>
              <button type="submit" className="itens-button itens-button-primary" disabled={isCreating}>
                {isCreating ? "Criando..." : "Criar item"}
              </button>
            </div>
          </form>
        </dialog>
      )}
      {toastMessage && <Toast message={toastMessage} duration={4000} type="success" onClose={() => setToastMessage("")} />}
    </main>
  );
};

export default Items;
