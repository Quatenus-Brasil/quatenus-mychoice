import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Toast from "../../components/Toast";
import SearchInput from "../../components/SearchInput";
import { ACCESS } from "../../config/permissions";
import { useAuth } from "../../contexts/authContext";
import api from "../../services/api";
import { matchesSearch } from "../../utils/search";
import "./Accessories.css";
import NoImage from "../../assets/noimageavailable.webp";

const ACCESSORY_UNITS = [
  { value: "un", label: "Unidade" },
  { value: "cm", label: "Centímetro" },
  { value: "m", label: "Metro" },
  { value: "kit", label: "Kit" },
  { value: "sv", label: "Serviço" },
];

const ACCESSORY_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const createItemRow = (id) => ({ id, item: "", itemLabel: "", amount: "1", unit: "un" });
const parseDecimal = (value, maximum) => {
  const normalizedValue = value.trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(normalizedValue)) return null;

  const parsedValue = Number(normalizedValue.replace(",", "."));
  return Number.isFinite(parsedValue) && parsedValue <= maximum ? parsedValue : null;
};
const parsePriceInCents = (value) => {
  const parsedValue = parseDecimal(value, 1000000000);
  return parsedValue === null ? null : Math.round(parsedValue * 100);
};
const parseRiskFactor = (value) => {
  const normalizedValue = value.trim();
  if (!/^-?\d+(?:[.,]\d{1,2})?$/.test(normalizedValue)) return null;

  const parsedValue = Number(normalizedValue.replace(",", "."));
  return Number.isFinite(parsedValue) && parsedValue < 100 ? parsedValue / 100 : null;
};

const Accessories = () => {
  const { can } = useAuth();
  const createDialogRef = useRef(null);
  const bannerInputRef = useRef(null);
  const [accessories, setAccessories] = useState([]);
  const [status, setStatus] = useState("loading");
  const [searchTerm, setSearchTerm] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  const [toastMessage, setToastMessage] = useState(location.state?.toast ?? "");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const itemRowIdRef = useRef(1);
  const [availableItems, setAvailableItems] = useState([]);
  const [itemsStatus, setItemsStatus] = useState("idle");
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState("");
  const [createForm, setCreateForm] = useState({
    name: "",
    code: "",
    desc: "",
    observation: "",
    riskFactor: "",
    adhesion12Months: "0,00",
    adhesion24Months: "0,00",
    adhesion36Months: "0,00",
    adhesion48Months: "0,00",
    adhesion60Months: "0,00",
    installationCost: "",
    items: [createItemRow(0)],
  });
  const filteredAccessories = useMemo(() => accessories.filter((accessory) => matchesSearch(accessory, searchTerm, ["code", "name"])), [accessories, searchTerm]);

  useEffect(() => {
    let cancelled = false;

    api
      .get("/accessory")
      .then(({ data }) => {
        if (!data.success || !Array.isArray(data.result)) {
          throw new Error("Resposta inválida ao carregar acessórios");
        }
        if (!cancelled) {
          setAccessories(data.result);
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

  useEffect(() => {
    return () => {
      if (bannerPreview) URL.revokeObjectURL(bannerPreview);
    };
  }, [bannerPreview]);

  const loadAvailableItems = async () => {
    if (itemsStatus === "loading" || itemsStatus === "ready") return;

    setItemsStatus("loading");

    try {
      const { data } = await api.get("/item");

      if (!data.success || !Array.isArray(data.result)) {
        throw new Error("Resposta inválida ao carregar itens");
      }

      setAvailableItems(data.result);
      setItemsStatus("ready");
    } catch {
      setItemsStatus("error");
    }
  };

  const openCreateDialog = () => {
    setCreateError("");
    createDialogRef.current?.showModal();
    loadAvailableItems();
  };

  const closeCreateDialog = () => {
    if (!isCreating) createDialogRef.current?.close();
  };

  const handleCreateChange = (event) => {
    const { name, value } = event.target;
    setCreateForm((current) => ({ ...current, [name]: value }));
    setCreateError("");
  };

  const handleBannerChange = (event) => {
    const file = event.target.files?.[0] ?? null;

    if (file && !ACCESSORY_IMAGE_TYPES.includes(file.type)) {
      event.target.value = "";
      setBannerFile(null);
      setBannerPreview("");
      setCreateError("Selecione uma imagem JPEG, PNG ou WebP.");
      return;
    }

    if (file && file.size > 10 * 1024 * 1024) {
      event.target.value = "";
      setBannerFile(null);
      setBannerPreview("");
      setCreateError("O banner deve ter no máximo 10 MB.");
      return;
    }

    setBannerFile(file);
    setBannerPreview(file ? URL.createObjectURL(file) : "");
    setCreateError("");
  };

  const addItemRow = () => {
    const id = itemRowIdRef.current++;
    setCreateForm((current) => ({ ...current, items: [...current.items, createItemRow(id)] }));
    setCreateError("");
  };

  const updateItemRow = (id, field, value) => {
    setCreateForm((current) => ({
      ...current,
      items: current.items.map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    }));
    setCreateError("");
  };

  const handleItemSearch = (id, value) => {
    const selectedItem = availableItems.find((item) => `${item.code} — ${item.name}` === value);

    setCreateForm((current) => ({
      ...current,
      items: current.items.map((row) =>
        row.id === id
          ? {
              ...row,
              item: selectedItem?._id ?? "",
              itemLabel: value,
            }
          : row,
      ),
    }));
    setCreateError("");
  };

  const removeItemRow = (id) => {
    setCreateForm((current) => ({
      ...current,
      items: current.items.length > 1 ? current.items.filter((row) => row.id !== id) : current.items,
    }));
    setCreateError("");
  };

  const handleCreateSubmit = async (event) => {
    event.preventDefault();

    const riskFactor = parseRiskFactor(createForm.riskFactor);
    const adhesion12Months = parsePriceInCents(createForm.adhesion12Months);
    const adhesion24Months = parsePriceInCents(createForm.adhesion24Months);
    const adhesion36Months = parsePriceInCents(createForm.adhesion36Months);
    const adhesion48Months = parsePriceInCents(createForm.adhesion48Months);
    const adhesion60Months = parsePriceInCents(createForm.adhesion60Months);
    const installationCost = parsePriceInCents(createForm.installationCost);

    if (riskFactor === null) {
      setCreateError("Informe um fator de risco inferior a 100%, com no máximo duas casas decimais.");
      return;
    }

    if (
      [adhesion12Months, adhesion24Months, adhesion36Months, adhesion48Months, adhesion60Months, installationCost].some(
        (value) => value === null,
      )
    ) {
      setCreateError("Informe valores monetários válidos, com no máximo duas casas decimais.");
      return;
    }

    const invalidItem = createForm.items.find((row) => !row.item || !Number.isFinite(Number(row.amount)) || Number(row.amount) <= 0);
    if (invalidItem) {
      setCreateError("Selecione um item e informe uma quantidade válida maior que zero.");
      return;
    }

    setIsCreating(true);
    setCreateError("");

    try {
      const formData = new FormData();
      formData.append("name", createForm.name.trim());
      formData.append("code", createForm.code.trim());
      formData.append("desc", createForm.desc.trim());
      formData.append("observation", createForm.observation.trim());
      formData.append("riskFactor", riskFactor);
      formData.append("adhesion12Months", adhesion12Months);
      formData.append("adhesion24Months", adhesion24Months);
      formData.append("adhesion36Months", adhesion36Months);
      formData.append("adhesion48Months", adhesion48Months);
      formData.append("adhesion60Months", adhesion60Months);
      formData.append("installationCost", installationCost);
      formData.append(
        "items",
        JSON.stringify(
          createForm.items.map(({ item, amount, unit }) => ({
            item,
            amount: Number(amount),
            unit,
          })),
        ),
      );
      if (bannerFile) formData.append("banner", bannerFile);

      const { data } = await api.post("/accessory", formData);

      if (!data.success || !data.result) {
        throw new Error(data.message || "Não foi possível criar o acessório");
      }

      setAccessories((current) => [...current, data.result]);
      setCreateForm({
        name: "",
        code: "",
        desc: "",
        observation: "",
        riskFactor: "",
        adhesion12Months: "0,00",
        adhesion24Months: "0,00",
        adhesion36Months: "0,00",
        adhesion48Months: "0,00",
        adhesion60Months: "0,00",
        installationCost: "",
        items: [createItemRow(itemRowIdRef.current++)],
      });
      setBannerFile(null);
      setBannerPreview("");
      if (bannerInputRef.current) bannerInputRef.current.value = "";
      setToastMessage(`Acessório "${data.result.name}" criado com sucesso.`);
      createDialogRef.current?.close();
    } catch (error) {
      setCreateError(error.response?.data?.message || error.message || "Não foi possível criar o acessório.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <main className="accessories-page">
      <header className="accessories-header">
        <div>
          <h1>Acessórios</h1>
          <p>Todos os acessórios</p>
        </div>
        {can(ACCESS.write) && (
          <button type="button" className="accessories-create-button" onClick={openCreateDialog}>
            Criar acessório
          </button>
        )}
      </header>

      <div className="accessories-toolbar">
        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          label="Pesquisar acessórios por código ou nome"
          placeholder="Pesquise por código ou nome..."
          name="accessory-search"
          disabled={status !== "ready"}
        />
      </div>

      {status === "loading" && <p className="accessories-message">Carregando acessórios...</p>}
      {status === "error" && (
        <p className="accessories-message accessories-error" role="alert">
          Não foi possível carregar os acessórios.
        </p>
      )}
      {status === "ready" &&
        (filteredAccessories.length === 0 ? (
          <p className="accessories-empty">{searchTerm.trim() ? "Nenhum acessório corresponde à pesquisa." : "Nenhum acessório encontrado."}</p>
        ) : (
          <section className="accessories-grid" aria-label="Lista de acessórios">
            {filteredAccessories.map((accessory) => (
              <article className="accessories-card" key={accessory._id}>
                <img
                  className="accessories-card-banner accessories-banner-media"
                  src={accessory.banner?.replace("/t/", "/t/w_500,h_150,c_scale,q_auto,f_auto/") || NoImage}
                  width="500"
                  height="150"
                  loading="lazy"
                  alt={accessory.banner ? `Imagem do acessório ${accessory.name}` : `Imagem indisponível para ${accessory.name}`}
                />
                <header className="accessories-card-header">
                  <span className="accessories-code">{accessory.code}</span>
                  <h2>{accessory.name}</h2>
                </header>
                <p className="accessories-card-description">{accessory.desc}</p>
                <footer className="accessories-card-footer">
                  <Link
                    className="accessories-details"
                    to={`/acessorios/${encodeURIComponent(accessory.code)}`}
                    state={{ accessoryId: accessory._id, accessoryCode: accessory.code }}
                    aria-label={`Ver mais sobre ${accessory.name}`}>
                    Ver detalhes
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </Link>
                </footer>
              </article>
            ))}
          </section>
        ))}
      {can(ACCESS.write) && (
        <dialog
          className="accessories-create-dialog"
          ref={createDialogRef}
          aria-labelledby="accessories-create-title"
          onCancel={(event) => {
            if (isCreating) event.preventDefault();
          }}>
          <form onSubmit={handleCreateSubmit} aria-labelledby="accessories-create-title">
            <header className="accessories-create-header">
              <div>
                <p className="accessories-eyebrow">Novo cadastro</p>
                <h1 id="accessories-create-title">Criar acessório</h1>
              </div>
              <button type="button" className="accessories-dialog-close" onClick={closeCreateDialog} disabled={isCreating} aria-label="Cancelar criação">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
            </header>

            <div className="accessories-create-fields">
              <fieldset className="accessories-form-section accessories-form-section-wide">
                <legend>Dados do acessório</legend>
                <div className="accessories-form-section-grid">
                  <div className="accessories-form-field">
                    <label htmlFor="accessory-create-name">Nome</label>
                    <input id="accessory-create-name" name="name" type="text" value={createForm.name} onChange={handleCreateChange} required autoFocus />
                  </div>

                  <div className="accessories-form-field">
                    <label htmlFor="accessory-create-code">Código</label>
                    <input
                      id="accessory-create-code"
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

                  <div className="accessories-form-field accessories-form-field-wide">
                    <label htmlFor="accessory-create-description">Descrição</label>
                    <textarea id="accessory-create-description" name="desc" value={createForm.desc} onChange={handleCreateChange} rows={4} required />
                  </div>

                  <div className="accessories-form-field accessories-form-field-wide">
                    <label htmlFor="accessory-create-observation">Observação</label>
                    <textarea id="accessory-create-observation" name="observation" value={createForm.observation} onChange={handleCreateChange} rows={3} />
                  </div>
                </div>
              </fieldset>

              <fieldset className="accessories-form-section accessories-form-section-wide">
                <legend>Banner</legend>
                <div className="accessories-banner-field">
                  <label className="accessories-banner-upload" htmlFor="accessory-create-banner">
                    <input
                      ref={bannerInputRef}
                      id="accessory-create-banner"
                      name="banner"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleBannerChange}
                    />
                    <span>{bannerFile ? "Trocar imagem" : "Selecionar imagem"}</span>
                  </label>
                  <small>JPEG, PNG ou WebP. Tamanho máximo: 10 MB.</small>
                  {bannerPreview && (
                    <div className="accessories-banner-preview">
                      <article className="accessories-card accessories-card-preview">
                        <img className="accessories-banner-media" src={bannerPreview} width="500" height="150" alt="Prévia do banner selecionado no cartão" />
                      </article>
                      <button
                        type="button"
                        className="accessories-banner-remove"
                        onClick={() => {
                          setBannerFile(null);
                          setBannerPreview("");
                          if (bannerInputRef.current) bannerInputRef.current.value = "";
                        }}
                        aria-label="Remover banner selecionado">
                        Remover
                      </button>
                    </div>
                  )}
                </div>
              </fieldset>

              <fieldset className="accessories-form-section accessories-form-section-wide">
                <legend>Valores comerciais</legend>
                <div className="accessories-form-section-grid">
                  <div className="accessories-form-field">
                    <label htmlFor="accessory-create-risk-factor">Fator de risco (%)</label>
                    <div className="accessories-value-input">
                      <input
                        id="accessory-create-risk-factor"
                        name="riskFactor"
                        type="text"
                        inputMode="decimal"
                        placeholder="15,00"
                        value={createForm.riskFactor}
                        onChange={handleCreateChange}
                        required
                      />
                      <span aria-hidden="true">%</span>
                    </div>
                  </div>

                  <div className="accessories-form-field">
                    <label htmlFor="accessory-create-installation-cost">Custo de instalação (R$)</label>
                    <div className="accessories-value-input">
                      <span aria-hidden="true">R$</span>
                      <input
                        id="accessory-create-installation-cost"
                        name="installationCost"
                        type="text"
                        inputMode="decimal"
                        placeholder="100,00"
                        value={createForm.installationCost}
                        onChange={handleCreateChange}
                        required
                      />
                    </div>
                  </div>

                  {[
                    [12, "adhesion12Months"],
                    [24, "adhesion24Months"],
                    [36, "adhesion36Months"],
                    [48, "adhesion48Months"],
                    [60, "adhesion60Months"],
                  ].map(([months, field]) => (
                    <div className="accessories-form-field" key={field}>
                      <label htmlFor={`accessory-create-adhesion-${months}`}>Adesão {months} meses (R$)</label>
                      <div className="accessories-value-input">
                        <span aria-hidden="true">R$</span>
                        <input
                          id={`accessory-create-adhesion-${months}`}
                          name={field}
                          type="text"
                          inputMode="decimal"
                          value={createForm[field]}
                          onChange={handleCreateChange}
                          required
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </fieldset>

              <fieldset className="accessories-form-section accessories-form-section-wide">
                <legend>Composição do acessório</legend>
                {itemsStatus === "loading" && <p className="accessories-items-message">Carregando itens...</p>}
                {itemsStatus === "error" && (
                  <div className="accessories-items-message accessories-error" role="alert">
                    <span>Não foi possível carregar os itens.</span>
                    <button type="button" className="accessories-button accessories-button-secondary" onClick={loadAvailableItems}>
                      Tentar novamente
                    </button>
                  </div>
                )}
                {itemsStatus === "ready" && availableItems.length === 0 && (
                  <p className="accessories-items-message">Cadastre um item antes de criar um acessório.</p>
                )}
                {(itemsStatus === "idle" || itemsStatus === "ready") &&
                  availableItems.length > 0 &&
                  createForm.items.map((row, index) => (
                    <div className="accessories-item-row" key={row.id}>
                      <div className="accessories-form-field">
                        <label htmlFor={`accessory-item-${row.id}`}>Item {index + 1}</label>
                        <input
                          id={`accessory-item-${row.id}`}
                          type="search"
                          list={`accessory-item-options-${row.id}`}
                          value={row.itemLabel}
                          onChange={(event) => handleItemSearch(row.id, event.target.value)}
                          onClick={(event) => event.currentTarget.showPicker?.()}
                          placeholder="Pesquisar por código ou nome"
                          autoComplete="off"
                          required
                        />
                        <datalist id={`accessory-item-options-${row.id}`}>
                          {availableItems.map((item) => (
                            <option value={`${item.code} — ${item.name}`} key={item._id} />
                          ))}
                        </datalist>
                      </div>
                      <div className="accessories-form-field">
                        <label htmlFor={`accessory-amount-${row.id}`}>Quantidade</label>
                        <input
                          id={`accessory-amount-${row.id}`}
                          type="number"
                          min="0"
                          step="any"
                          value={row.amount}
                          onChange={(event) => updateItemRow(row.id, "amount", event.target.value)}
                          required
                        />
                      </div>
                      <div className="accessories-form-field">
                        <label htmlFor={`accessory-unit-${row.id}`}>Unidade</label>
                        <select
                          id={`accessory-unit-${row.id}`}
                          value={row.unit}
                          onChange={(event) => updateItemRow(row.id, "unit", event.target.value)}
                          required>
                          {ACCESSORY_UNITS.map((unit) => (
                            <option value={unit.value} key={unit.value}>
                              {unit.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        className="accessories-item-remove"
                        onClick={() => removeItemRow(row.id)}
                        disabled={createForm.items.length === 1}
                        aria-label={`Remover item ${index + 1}`}>
                        ×
                      </button>
                    </div>
                  ))}
                <button
                  type="button"
                  className="accessories-add-item"
                  onClick={addItemRow}
                  disabled={itemsStatus !== "ready" || availableItems.length === 0}>
                  + Adicionar item
                </button>
              </fieldset>
            </div>

            {createError && (
              <p className="accessories-create-error" role="alert">
                {createError}
              </p>
            )}

            <div className="accessories-create-actions">
              <button type="button" className="accessories-button accessories-button-secondary" onClick={closeCreateDialog} disabled={isCreating}>
                Cancelar
              </button>
              <button
                type="submit"
                className="accessories-button accessories-button-primary"
                disabled={isCreating || itemsStatus !== "ready" || availableItems.length === 0}>
                {isCreating ? "Criando..." : "Criar acessório"}
              </button>
            </div>
          </form>
        </dialog>
      )}
      {toastMessage && <Toast message={toastMessage} duration={4000} type="success" onClose={() => setToastMessage("")} />}
    </main>
  );
};

export default Accessories;
