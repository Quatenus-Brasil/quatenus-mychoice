import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Toast from "../../components/Toast";
import SearchInput from "../../components/SearchInput";
import { ACCESS } from "../../config/permissions";
import { useAuth } from "../../contexts/authContext";
import api from "../../services/api";
import { matchesSearch } from "../../utils/search";
import "./Devices.css";
import NoImage from "../../assets/noimageavailable.webp";

const DEVICE_UNITS = [
  { value: "un", label: "Unidade" },
  { value: "cm", label: "Centímetro" },
  { value: "m", label: "Metro" },
  { value: "kit", label: "Kit" },
  { value: "sv", label: "Serviço" },
];

const DEVICE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const createItemRow = (id) => ({ id, item: "", itemLabel: "", amount: "1", unit: "un" });

const Devices = () => {
  const { can } = useAuth();
  const createDialogRef = useRef(null);
  const bannerInputRef = useRef(null);
  const [devices, setDevices] = useState([]);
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
    items: [createItemRow(0)],
  });
  const filteredDevices = useMemo(() => devices.filter((device) => matchesSearch(device, searchTerm, ["code", "name"])), [devices, searchTerm]);

  useEffect(() => {
    let cancelled = false;

    api
      .get("/device")
      .then(({ data }) => {
        if (!data.success || !Array.isArray(data.result)) {
          throw new Error("Resposta inválida ao carregar devices");
        }
        if (!cancelled) {
          setDevices(data.result);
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

    if (file && !DEVICE_IMAGE_TYPES.includes(file.type)) {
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

      const { data } = await api.post("/device", formData);

      if (!data.success || !data.result) {
        throw new Error(data.message || "Não foi possível criar o dispositivo");
      }

      setDevices((current) => [...current, data.result]);
      setCreateForm({ name: "", code: "", desc: "", observation: "", items: [createItemRow(itemRowIdRef.current++)] });
      setBannerFile(null);
      setBannerPreview("");
      if (bannerInputRef.current) bannerInputRef.current.value = "";
      setToastMessage(`Dispositivo "${data.result.name}" criado com sucesso.`);
      createDialogRef.current?.close();
    } catch (error) {
      setCreateError(error.response?.data?.message || error.message || "Não foi possível criar o dispositivo.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <main className="devices-page">
      <header className="devices-header">
        <div>
          <h1>Dispositivos</h1>
          <p>Todos os dispositivos</p>
        </div>
        {can(ACCESS.write) && (
          <button type="button" className="devices-create-button" onClick={openCreateDialog}>
            Criar dispositivo
          </button>
        )}
      </header>

      <div className="devices-toolbar">
        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          label="Pesquisar dispositivos por código ou nome"
          placeholder="Pesquise por código ou nome..."
          name="device-search"
          disabled={status !== "ready"}
        />
      </div>

      {status === "loading" && <p className="devices-message">Carregando dispositivos...</p>}
      {status === "error" && (
        <p className="devices-message devices-error" role="alert">
          Não foi possível carregar os dispositivos.
        </p>
      )}
      {status === "ready" &&
        (filteredDevices.length === 0 ? (
          <p className="devices-empty">{searchTerm.trim() ? "Nenhum dispositivo corresponde à pesquisa." : "Nenhum dispositivo encontrado."}</p>
        ) : (
          <section className="devices-grid" aria-label="Lista de devices">
            {filteredDevices.map((device) => (
              <article className="device-card" key={device._id}>
                <img
                  className="device-card-banner device-banner-media"
                  src={device.banner?.replace("/t/", "/t/w_500,h_150,c_scale,q_auto,f_auto/") || NoImage}
                  width="500"
                  height="150"
                  loading="lazy"
                  alt={device.banner ? `Imagem do dispositivo ${device.name}` : `Imagem indisponível para ${device.name}`}
                />
                <header className="device-card-header">
                  <span className="devices-code">{device.code}</span>
                  <h2>{device.name}</h2>
                </header>
                <p className={"device-card-description"}>{device.desc}</p>
                <footer className="device-card-footer">
                  <Link
                    className="devices-details"
                    to={`/dispositivos/${encodeURIComponent(device.code)}`}
                    state={{ deviceId: device._id, deviceCode: device.code }}
                    aria-label={`Ver mais sobre ${device.name}`}>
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
          className="devices-create-dialog"
          ref={createDialogRef}
          aria-labelledby="devices-create-title"
          onCancel={(event) => {
            if (isCreating) event.preventDefault();
          }}>
          <form onSubmit={handleCreateSubmit} aria-labelledby="devices-create-title">
            <header className="devices-create-header">
              <div>
                <p className="devices-eyebrow">Novo cadastro</p>
                <h1 id="devices-create-title">Criar dispositivo</h1>
              </div>
              <button type="button" className="devices-dialog-close" onClick={closeCreateDialog} disabled={isCreating} aria-label="Cancelar criação">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
            </header>

            <div className="devices-create-fields">
              <fieldset className="devices-form-section devices-form-section-wide">
                <legend>Dados do dispositivo</legend>
                <div className="devices-form-section-grid">
                  <div className="devices-form-field">
                    <label htmlFor="device-create-name">Nome</label>
                    <input id="device-create-name" name="name" type="text" value={createForm.name} onChange={handleCreateChange} required autoFocus />
                  </div>

                  <div className="devices-form-field">
                    <label htmlFor="device-create-code">Código</label>
                    <input
                      id="device-create-code"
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

                  <div className="devices-form-field devices-form-field-wide">
                    <label htmlFor="device-create-description">Descrição</label>
                    <textarea id="device-create-description" name="desc" value={createForm.desc} onChange={handleCreateChange} rows={4} required />
                  </div>

                  <div className="devices-form-field devices-form-field-wide">
                    <label htmlFor="device-create-observation">Observação</label>
                    <textarea id="device-create-observation" name="observation" value={createForm.observation} onChange={handleCreateChange} rows={3} />
                  </div>
                </div>
              </fieldset>

              <fieldset className="devices-form-section devices-form-section-wide">
                <legend>Banner</legend>
                <div className="devices-banner-field">
                  <label className="devices-banner-upload" htmlFor="device-create-banner">
                    <input
                      ref={bannerInputRef}
                      id="device-create-banner"
                      name="banner"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleBannerChange}
                    />
                    <span>{bannerFile ? "Trocar imagem" : "Selecionar imagem"}</span>
                  </label>
                  <small>JPEG, PNG ou WebP. Tamanho máximo: 10 MB.</small>
                  {bannerPreview && (
                    <div className="devices-banner-preview">
                      <article className="device-card device-card-preview">
                        <img className="device-banner-media" src={bannerPreview} width="500" height="150" alt="Prévia do banner selecionado no cartão" />
                      </article>
                      <button
                        type="button"
                        className="devices-banner-remove"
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

              <fieldset className="devices-form-section devices-form-section-wide">
                <legend>Composição do dispositivo</legend>
                {itemsStatus === "loading" && <p className="devices-items-message">Carregando itens...</p>}
                {itemsStatus === "error" && (
                  <div className="devices-items-message devices-error" role="alert">
                    <span>Não foi possível carregar os itens.</span>
                    <button type="button" className="devices-button devices-button-secondary" onClick={loadAvailableItems}>
                      Tentar novamente
                    </button>
                  </div>
                )}
                {itemsStatus === "ready" && availableItems.length === 0 && (
                  <p className="devices-items-message">Cadastre um item antes de criar um dispositivo.</p>
                )}
                {(itemsStatus === "idle" || itemsStatus === "ready") &&
                  availableItems.length > 0 &&
                  createForm.items.map((row, index) => (
                    <div className="devices-item-row" key={row.id}>
                      <div className="devices-form-field">
                        <label htmlFor={`device-item-${row.id}`}>Item {index + 1}</label>
                        <input
                          id={`device-item-${row.id}`}
                          type="search"
                          list={`device-item-options-${row.id}`}
                          value={row.itemLabel}
                          onChange={(event) => handleItemSearch(row.id, event.target.value)}
                          onClick={(event) => event.currentTarget.showPicker?.()}
                          placeholder="Pesquisar por código ou nome"
                          autoComplete="off"
                          required
                        />
                        <datalist id={`device-item-options-${row.id}`}>
                          {availableItems.map((item) => (
                            <option value={`${item.code} — ${item.name}`} key={item._id} />
                          ))}
                        </datalist>
                      </div>
                      <div className="devices-form-field">
                        <label htmlFor={`device-amount-${row.id}`}>Quantidade</label>
                        <input
                          id={`device-amount-${row.id}`}
                          type="number"
                          min="0"
                          step="any"
                          value={row.amount}
                          onChange={(event) => updateItemRow(row.id, "amount", event.target.value)}
                          required
                        />
                      </div>
                      <div className="devices-form-field">
                        <label htmlFor={`device-unit-${row.id}`}>Unidade</label>
                        <select
                          id={`device-unit-${row.id}`}
                          value={row.unit}
                          onChange={(event) => updateItemRow(row.id, "unit", event.target.value)}
                          required>
                          {DEVICE_UNITS.map((unit) => (
                            <option value={unit.value} key={unit.value}>
                              {unit.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        className="devices-item-remove"
                        onClick={() => removeItemRow(row.id)}
                        disabled={createForm.items.length === 1}
                        aria-label={`Remover item ${index + 1}`}>
                        ×
                      </button>
                    </div>
                  ))}
                <button
                  type="button"
                  className="devices-add-item"
                  onClick={addItemRow}
                  disabled={itemsStatus !== "ready" || availableItems.length === 0}>
                  + Adicionar item
                </button>
              </fieldset>
            </div>

            {createError && (
              <p className="devices-create-error" role="alert">
                {createError}
              </p>
            )}

            <div className="devices-create-actions">
              <button type="button" className="devices-button devices-button-secondary" onClick={closeCreateDialog} disabled={isCreating}>
                Cancelar
              </button>
              <button
                type="submit"
                className="devices-button devices-button-primary"
                disabled={isCreating || itemsStatus !== "ready" || availableItems.length === 0}>
                {isCreating ? "Criando..." : "Criar dispositivo"}
              </button>
            </div>
          </form>
        </dialog>
      )}
      {toastMessage && <Toast message={toastMessage} duration={4000} type="success" onClose={() => setToastMessage("")} />}
    </main>
  );
};

export default Devices;
