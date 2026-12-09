import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import DocumentDebugDialog from "../../components/DocumentDebugDialog";
import Toast from "../../components/Toast";
import { ACCESS } from "../../config/permissions";
import { useAuth } from "../../contexts/authContext";
import api from "../../services/api";
import NoImage from "../../assets/noimageavailable.webp";
import "./Accessory.css";

const auditDateFormatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" });
const auditTimeFormatter = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short" });
const priceFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const ACCESSORY_UNITS = [
  { value: "un", label: "Unidade" },
  { value: "cm", label: "Centímetro" },
  { value: "m", label: "Metro" },
  { value: "kit", label: "Kit" },
  { value: "sv", label: "Serviço" },
];
const ACCESSORY_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const formatDecimalForInput = (value) => Number(value ?? 0).toFixed(2).replace(".", ",");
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

const formatAuditDate = (value) => {
  if (!value) return "data não informada";
  const date = new Date(value);
  return `${auditDateFormatter.format(date)} às ${auditTimeFormatter.format(date)}`;
};

const createItemRow = (id, row = {}) => ({
  id,
  item: row.item?._id ?? row.item ?? "",
  itemLabel: row.item?.code && row.item?.name ? `${row.item.code} — ${row.item.name}` : "",
  amount: String(row.amount ?? 1),
  unit: row.unit ?? "un",
});

const Accessory = () => {
  const { code } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = useAuth();
  const editDialogRef = useRef(null);
  const deleteDialogRef = useRef(null);
  const bannerInputRef = useRef(null);
  const itemRowIdRef = useRef(1);
  const [accessory, setAccessory] = useState(null);
  const [status, setStatus] = useState("loading");
  const [notFound, setNotFound] = useState(false);
  const [availableItems, setAvailableItems] = useState([]);
  const [itemsStatus, setItemsStatus] = useState("idle");
  const [editForm, setEditForm] = useState({
    name: "",
    code: "",
    desc: "",
    observation: "",
    riskFactor: "",
    adhesion12Months: "",
    adhesion24Months: "",
    adhesion36Months: "",
    adhesion48Months: "",
    adhesion60Months: "",
    installationCost: "",
    items: [],
  });
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState("");
  const [removeBanner, setRemoveBanner] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleteDependents, setDeleteDependents] = useState([]);

  useEffect(() => {
    let cancelled = false;

    const loadAccessory = async () => {
      setAccessory(null);
      setNotFound(false);
      setStatus("loading");

      try {
        let accessoryId = location.state?.accessoryId && location.state.accessoryCode === code ? location.state.accessoryId : null;

        if (!accessoryId) {
          const { data: listData } = await api.get("/accessory");
          if (!listData.success || !Array.isArray(listData.result)) throw new Error("Resposta inválida ao localizar acessório");
          accessoryId = listData.result.find((entry) => entry.code === code)?._id;
        }

        if (!accessoryId) {
          if (!cancelled) {
            setNotFound(true);
            setStatus("error");
          }
          return;
        }

        const { data } = await api.get(`/accessory/${accessoryId}`);
        if (!data.success || !data.result) throw new Error("Resposta inválida ao carregar acessório");

        if (!cancelled) {
          setAccessory(data.result);
          setStatus("ready");
          // document.title = `${data.result.name} | Quatenus MyChoice`;
        }
      } catch (error) {
        if (!cancelled) {
          setNotFound(error.response?.status === 404);
          setStatus("error");
        }
      }
    };

    loadAccessory();
    return () => {
      cancelled = true;
    };
  }, [code, location.state]);

  useEffect(
    () => () => {
      if (bannerPreview.startsWith("blob:")) URL.revokeObjectURL(bannerPreview);
    },
    [bannerPreview],
  );

  const loadAvailableItems = async () => {
    if (itemsStatus === "loading" || itemsStatus === "ready") return;
    setItemsStatus("loading");
    try {
      const { data } = await api.get("/item");
      if (!data.success || !Array.isArray(data.result)) throw new Error("Resposta inválida ao carregar itens");
      setAvailableItems(data.result);
      setItemsStatus("ready");
    } catch {
      setItemsStatus("error");
    }
  };

  const openEditDialog = () => {
    itemRowIdRef.current = accessory.items.length;
    setEditForm({
      name: accessory.name,
      code: accessory.code,
      desc: accessory.desc,
      observation: accessory.observation ?? "",
      riskFactor: formatDecimalForInput((accessory.riskFactor ?? 0) * 100),
      adhesion12Months: formatDecimalForInput((accessory.adhesion12Months ?? 0) / 100),
      adhesion24Months: formatDecimalForInput((accessory.adhesion24Months ?? 0) / 100),
      adhesion36Months: formatDecimalForInput((accessory.adhesion36Months ?? 0) / 100),
      adhesion48Months: formatDecimalForInput((accessory.adhesion48Months ?? 0) / 100),
      adhesion60Months: formatDecimalForInput((accessory.adhesion60Months ?? 0) / 100),
      installationCost: formatDecimalForInput((accessory.installationCost ?? 0) / 100),
      items: accessory.items.map((row, index) => createItemRow(index, row)),
    });
    setBannerFile(null);
    setBannerPreview(accessory.banner || "");
    setRemoveBanner(false);
    setEditError("");
    setSaveMessage("");
    editDialogRef.current?.showModal();
    loadAvailableItems();
  };

  const closeEditDialog = () => {
    if (!isSaving) editDialogRef.current?.close();
  };

  const handleEditChange = (event) => {
    const { name, value } = event.target;
    setEditForm((current) => ({ ...current, [name]: value }));
    setEditError("");
  };

  const handleBannerChange = (event) => {
    const file = event.target.files?.[0] ?? null;
    if (file && !ACCESSORY_IMAGE_TYPES.includes(file.type)) {
      event.target.value = "";
      setEditError("Selecione uma imagem JPEG, PNG ou WebP.");
      return;
    }
    if (file && file.size > 10 * 1024 * 1024) {
      event.target.value = "";
      setEditError("O banner deve ter no máximo 10 MB.");
      return;
    }

    setBannerFile(file);
    setBannerPreview(file ? URL.createObjectURL(file) : accessory.banner || "");
    setRemoveBanner(false);
    setEditError("");
  };

  const updateItemRow = (id, field, value) => {
    setEditForm((current) => ({
      ...current,
      items: current.items.map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    }));
    setEditError("");
  };

  const handleItemSearch = (id, value) => {
    const selectedItem = availableItems.find((item) => `${item.code} — ${item.name}` === value);
    setEditForm((current) => ({
      ...current,
      items: current.items.map((row) => (row.id === id ? { ...row, item: selectedItem?._id ?? "", itemLabel: value } : row)),
    }));
    setEditError("");
  };

  const addItemRow = () => {
    setEditForm((current) => ({ ...current, items: [...current.items, createItemRow(itemRowIdRef.current++)] }));
    setEditError("");
  };

  const removeItemRow = (id) => {
    setEditForm((current) => ({
      ...current,
      items: current.items.length > 1 ? current.items.filter((row) => row.id !== id) : current.items,
    }));
    setEditError("");
  };

  const handleEditSubmit = async (event) => {
    event.preventDefault();
    const riskFactor = parseRiskFactor(editForm.riskFactor);
    const adhesion12Months = parsePriceInCents(editForm.adhesion12Months);
    const adhesion24Months = parsePriceInCents(editForm.adhesion24Months);
    const adhesion36Months = parsePriceInCents(editForm.adhesion36Months);
    const adhesion48Months = parsePriceInCents(editForm.adhesion48Months);
    const adhesion60Months = parsePriceInCents(editForm.adhesion60Months);
    const installationCost = parsePriceInCents(editForm.installationCost);

    if (riskFactor === null) {
      setEditError("Informe um fator de risco inferior a 100%, com no máximo duas casas decimais.");
      return;
    }

    if (
      [adhesion12Months, adhesion24Months, adhesion36Months, adhesion48Months, adhesion60Months, installationCost].some(
        (value) => value === null,
      )
    ) {
      setEditError("Informe valores monetários válidos, com no máximo duas casas decimais.");
      return;
    }

    const invalidItem = editForm.items.find((row) => !row.item || !Number.isFinite(Number(row.amount)) || Number(row.amount) <= 0);
    if (invalidItem) {
      setEditError("Selecione um item e informe uma quantidade válida maior que zero.");
      return;
    }

    setIsSaving(true);
    setEditError("");

    try {
      const formData = new FormData();
      formData.append("name", editForm.name.trim());
      formData.append("code", editForm.code.trim());
      formData.append("desc", editForm.desc.trim());
      formData.append("observation", editForm.observation.trim());
      formData.append("riskFactor", riskFactor);
      formData.append("adhesion12Months", adhesion12Months);
      formData.append("adhesion24Months", adhesion24Months);
      formData.append("adhesion36Months", adhesion36Months);
      formData.append("adhesion48Months", adhesion48Months);
      formData.append("adhesion60Months", adhesion60Months);
      formData.append("installationCost", installationCost);
      formData.append(
        "items",
        JSON.stringify(editForm.items.map(({ item, amount, unit }) => ({ item, amount: Number(amount), unit }))),
      );
      if (bannerFile) formData.append("banner", bannerFile);
      if (!bannerFile && removeBanner) formData.append("banner", "null");

      const { data } = await api.patch(`/accessory/${accessory._id}`, formData);
      if (!data.success) throw new Error(data.message || "Não foi possível editar o acessório");

      const { data: refreshedData } = await api.get(`/accessory/${accessory._id}`);
      if (!refreshedData.success || !refreshedData.result) throw new Error("Não foi possível recarregar o acessório editado");

      const refreshedAccessory = refreshedData.result;
      setAccessory(refreshedAccessory);
      // document.title = `${refreshedAccessory.name} | Quatenus MyChoice`;
      setSaveMessage("Acessório atualizado com sucesso.");
      editDialogRef.current?.close();

      if (refreshedAccessory.code !== code) {
        navigate(`/acessorios/${encodeURIComponent(refreshedAccessory.code)}`, {
          replace: true,
          state: { accessoryId: refreshedAccessory._id, accessoryCode: refreshedAccessory.code },
        });
      }
    } catch (error) {
      setEditError(error.response?.data?.message || error.message || "Não foi possível editar o acessório.");
    } finally {
      setIsSaving(false);
    }
  };

  const openDeleteDialog = () => {
    setDeleteError("");
    setDeleteDependents([]);
    deleteDialogRef.current?.showModal();
  };

  const closeDeleteDialog = () => {
    if (!isDeleting) deleteDialogRef.current?.close();
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setDeleteError("");
    setDeleteDependents([]);
    try {
      const { data } = await api.delete(`/accessory/${accessory._id}`);
      if (!data.success) throw new Error(data.message || "Não foi possível excluir o acessório");
      deleteDialogRef.current?.close();
      navigate("/acessorios", { replace: true, state: { toast: `Acessório "${accessory.name}" excluído com sucesso.` } });
    } catch (error) {
      const response = error.response?.data;
      setDeleteDependents(Array.isArray(response?.result) ? response.result : []);
      setDeleteError(response?.message || error.message || "Não foi possível excluir o acessório.");
    } finally {
      setIsDeleting(false);
    }
  };

  if (status === "loading") {
    return (
      <main className="accessory-page">
        <p className="accessory-message">Carregando acessório...</p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="accessory-page">
        <div className="accessory-message accessory-error" role="alert">
          <h1>{notFound ? "Acessório não encontrado" : "Não foi possível carregar o acessório"}</h1>
          <p>{notFound ? `Não existe um acessório com o código ${code}.` : "Tente novamente em alguns instantes."}</p>
          <Link className="accessory-back-link" to="/acessorios">
            Voltar para acessórios
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="accessory-page">
      <nav className="accessory-breadcrumb" aria-label="Navegação estrutural">
        <Link className="accessory-back-link" to="/acessorios">
          Acessórios
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{accessory.name}</span>
      </nav>

      <article className="accessory-detail-card">
        <div className="accessory-hero">
          <img
            className="accessory-hero-banner"
            src={accessory.banner?.replace("/t/", "/t/w_1000,h_300,c_scale,q_auto,f_auto/") || NoImage}
            width="1000"
            height="300"
            alt={accessory.banner ? `Banner do acessório ${accessory.name}` : `Imagem indisponível para ${accessory.name}`}
          />
        </div>

        <header className="accessory-header">
          <div>
            <p className="accessory-eyebrow">Detalhes do acessório</p>
            <h1>{accessory.name}</h1>
          </div>
          <div className="accessory-header-actions">
            <span className="accessory-code">{accessory.code}</span>
            <DocumentDebugDialog data={accessory} title={`Acessório (${accessory.code})`} />
            {can(ACCESS.write) && (
              <>
                <button type="button" className="accessory-edit-button" onClick={openEditDialog}>
                  Editar acessório
                </button>
                <button type="button" className="accessory-delete-button" onClick={openDeleteDialog}>
                  Excluir
                </button>
              </>
            )}
          </div>
        </header>

        <dl className="accessory-details">
          <div className="accessory-details-wide">
            <dt>Descrição</dt>
            <dd>{accessory.desc || "N/A"}</dd>
          </div>
          <div className="accessory-details-wide">
            <dt>Observação</dt>
            <dd>{accessory.observation || "N/A"}</dd>
          </div>
          {accessory.riskFactor !== undefined && (
            <div>
              <dt>Fator de risco</dt>
              <dd>{formatDecimalForInput(accessory.riskFactor * 100)}%</dd>
            </div>
          )}
          {accessory.installationCost !== undefined && (
            <div>
              <dt>Custo de instalação</dt>
              <dd>{priceFormatter.format(accessory.installationCost / 100)}</dd>
            </div>
          )}
          {[
            [12, "adhesion12Months"],
            [24, "adhesion24Months"],
            [36, "adhesion36Months"],
            [48, "adhesion48Months"],
            [60, "adhesion60Months"],
          ].map(
            ([months, field]) =>
              accessory[field] !== undefined && (
                <div key={field}>
                  <dt>Adesão {months} meses</dt>
                  <dd>{priceFormatter.format(accessory[field] / 100)}</dd>
                </div>
              ),
          )}
        </dl>

        <section className="accessory-composition" aria-labelledby="accessory-composition-title">
          <div className="accessory-section-heading">
            <div>
              <p className="accessory-eyebrow">Lista de materiais</p>
              <h2 id="accessory-composition-title">Composição</h2>
            </div>
            {/* <span>{accessory.items.length} {accessory.items.length === 1 ? "item" : "itens"}</span> */}
          </div>
          <div className="accessory-composition-table-wrapper">
            <table className="accessory-composition-table">
              <thead>
                <tr>
                  <th scope="col">Código</th>
                  <th scope="col">Item</th>
                  <th scope="col">Quantidade</th>
                  <th scope="col">Unidade</th>
                  {accessory.items.some(({ item }) => item.price !== undefined) && <th scope="col">Total</th>}
                </tr>
              </thead>
              <tbody>
                {accessory.items.map((entry) => (
                  <tr key={entry._id ?? entry.id}>
                    <td>
                      <span className="accessory-item-code">{entry.item.code}</span>
                    </td>
                    <th scope="row">
                      <Link
                        className="accessory-item-link"
                        to={`/itens/${encodeURIComponent(entry.item.code)}`}
                        state={{ itemId: entry.item._id, itemCode: entry.item.code }}
                        target="_blank"
                        rel="noopener noreferrer">
                        {entry.item.name}
                      </Link>
                    </th>
                    <td>{entry.amount}</td>
                    <td>{entry.unit}</td>
                    {accessory.items.some(({ item }) => item.price !== undefined) && (
                      <td>{entry.item.price !== undefined ? priceFormatter.format((entry.amount * entry.item.price) / 100) : "—"}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {accessory.price !== undefined && (
            <div className="accessory-composition-total">
              <span>Preço total</span>
              <strong>{priceFormatter.format(accessory.price / 100)}</strong>
            </div>
          )}
        </section>

        <footer className="accessory-audit">
          Criado por <strong>{accessory.createdBy?.name || "N/A"}</strong> em {formatAuditDate(accessory.createdAt)}
          <span aria-hidden="true"> — </span>
          <span className="accessory-audit-divider">Atualizado por </span>
          <strong>{accessory.updatedBy?.name || "N/A"}</strong> em {formatAuditDate(accessory.updatedAt)}
        </footer>
      </article>

      {can(ACCESS.write) && (
        <>
          <dialog
            className="accessory-edit-dialog"
            ref={editDialogRef}
            aria-labelledby="accessory-edit-title"
            onCancel={(event) => {
              if (isSaving) event.preventDefault();
            }}>
            <form onSubmit={handleEditSubmit} aria-labelledby="accessory-edit-title">
              <header className="accessory-edit-header">
                <div>
                  <p className="accessory-eyebrow">Edição de acessório</p>
                  <h1 id="accessory-edit-title">Editar {accessory.name}</h1>
                </div>
                <button type="button" className="accessory-dialog-close" onClick={closeEditDialog} disabled={isSaving} aria-label="Cancelar edição">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="m6 6 12 12M18 6 6 18" />
                  </svg>
                </button>
              </header>

              <div className="accessory-edit-fields">
                <div className="accessory-form-field">
                  <label htmlFor="accessory-name">Nome</label>
                  <input id="accessory-name" name="name" type="text" value={editForm.name} onChange={handleEditChange} required autoFocus />
                </div>
                <div className="accessory-form-field">
                  <label htmlFor="accessory-code">Código</label>
                  <input
                    id="accessory-code"
                    name="code"
                    type="text"
                    value={editForm.code}
                    onChange={handleEditChange}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck="false"
                    required
                  />
                </div>
                <div className="accessory-form-field accessory-form-field-wide">
                  <label htmlFor="accessory-description">Descrição</label>
                  <textarea id="accessory-description" name="desc" value={editForm.desc} onChange={handleEditChange} rows={4} required />
                </div>
                <div className="accessory-form-field accessory-form-field-wide">
                  <label htmlFor="accessory-observation">Observação</label>
                  <textarea
                    id="accessory-observation"
                    name="observation"
                    value={editForm.observation}
                    onChange={handleEditChange}
                    rows={3}
                  />
                </div>

                <fieldset className="accessory-form-section accessory-form-field-wide">
                  <legend>Valores comerciais</legend>
                  <div className="accessory-commercial-grid">
                    <div className="accessory-form-field">
                      <label htmlFor="accessory-risk-factor">Fator de risco (%)</label>
                      <div className="accessory-value-input">
                        <input
                          id="accessory-risk-factor"
                          name="riskFactor"
                          type="text"
                          inputMode="decimal"
                          value={editForm.riskFactor}
                          onChange={handleEditChange}
                          required
                        />
                        <span aria-hidden="true">%</span>
                      </div>
                    </div>

                    <div className="accessory-form-field">
                      <label htmlFor="accessory-installation-cost">Custo de instalação (R$)</label>
                      <div className="accessory-value-input">
                        <span aria-hidden="true">R$</span>
                        <input
                          id="accessory-installation-cost"
                          name="installationCost"
                          type="text"
                          inputMode="decimal"
                          value={editForm.installationCost}
                          onChange={handleEditChange}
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
                      <div className="accessory-form-field" key={field}>
                        <label htmlFor={`accessory-adhesion-${months}`}>Adesão {months} meses (R$)</label>
                        <div className="accessory-value-input">
                          <span aria-hidden="true">R$</span>
                          <input
                            id={`accessory-adhesion-${months}`}
                            name={field}
                            type="text"
                            inputMode="decimal"
                            value={editForm[field]}
                            onChange={handleEditChange}
                            required
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="accessory-form-section accessory-form-field-wide">
                  <legend>Banner</legend>
                  <div className="accessory-banner-field">
                    <label className="accessory-banner-upload" htmlFor="accessory-edit-banner">
                      <input
                        ref={bannerInputRef}
                        id="accessory-edit-banner"
                        name="banner"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleBannerChange}
                      />
                      <span>{bannerPreview ? "Trocar imagem" : "Selecionar imagem"}</span>
                    </label>
                    <small>JPEG, PNG ou WebP. Tamanho máximo: 10 MB.</small>
                    {bannerPreview && (
                      <div className="accessory-banner-preview">
                        <img src={bannerPreview} width="500" height="150" alt="Prévia do banner do acessório" />
                        <button
                          type="button"
                          className="accessory-banner-remove"
                          onClick={() => {
                            setBannerFile(null);
                            setBannerPreview("");
                            setRemoveBanner(true);
                            if (bannerInputRef.current) bannerInputRef.current.value = "";
                          }}>
                          Remover
                        </button>
                      </div>
                    )}
                  </div>
                </fieldset>

                <fieldset className="accessory-form-section accessory-form-field-wide">
                  <legend>Composição</legend>
                  {itemsStatus === "loading" && <p className="accessory-items-message">Carregando itens...</p>}
                  {itemsStatus === "error" && (
                    <div className="accessory-items-message accessory-error" role="alert">
                      <span>Não foi possível carregar os itens.</span>
                      <button type="button" className="accessory-button accessory-button-secondary" onClick={() => {
                        setItemsStatus("idle");
                        loadAvailableItems();
                      }}>
                        Tentar novamente
                      </button>
                    </div>
                  )}
                  {(itemsStatus === "idle" || itemsStatus === "ready") &&
                    availableItems.length > 0 &&
                    editForm.items.map((row, index) => (
                      <div className="accessory-item-row" key={row.id}>
                        <div className="accessory-form-field">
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
                        <div className="accessory-form-field">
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
                        <div className="accessory-form-field">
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
                          className="accessory-item-remove"
                          onClick={() => removeItemRow(row.id)}
                          disabled={editForm.items.length === 1}
                          aria-label={`Remover item ${index + 1}`}>
                          ×
                        </button>
                      </div>
                    ))}
                  <button
                    type="button"
                    className="accessory-add-item"
                    onClick={addItemRow}
                    disabled={itemsStatus !== "ready" || availableItems.length === 0}>
                    + Adicionar item
                  </button>
                </fieldset>
              </div>

              {editError && (
                <p className="accessory-edit-error" role="alert">
                  {editError}
                </p>
              )}

              <div className="accessory-edit-actions">
                <button type="button" className="accessory-button accessory-button-secondary" onClick={closeEditDialog} disabled={isSaving}>
                  Cancelar
                </button>
                <button type="submit" className="accessory-button accessory-button-primary" disabled={isSaving || itemsStatus !== "ready"}>
                  {isSaving ? "Salvando..." : "Salvar alterações"}
                </button>
              </div>
            </form>
          </dialog>

          <dialog
            className="accessory-delete-dialog"
            ref={deleteDialogRef}
            aria-labelledby="accessory-delete-title"
            aria-describedby="accessory-delete-description"
            onCancel={(event) => {
              if (isDeleting) event.preventDefault();
            }}>
            <div className="accessory-delete-content">
              <span className="accessory-delete-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" />
                </svg>
              </span>
              <div>
                <p className="accessory-eyebrow">Ação permanente</p>
                <h1 id="accessory-delete-title">Excluir acessório?</h1>
                <p id="accessory-delete-description">
                  O acessório <strong>{accessory.name}</strong> será excluído permanentemente. Esta ação não pode ser desfeita.
                </p>
              </div>
            </div>
            {deleteError && (
              <div className="accessory-delete-error" role="alert">
                <p>{deleteError}</p>
                {deleteDependents.length > 0 && (
                  <ul>
                    {deleteDependents.map((dependent) => (
                      <li key={`${dependent.type}-${dependent.id}`}>
                        {dependent.name} ({dependent.type})
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="accessory-delete-actions">
              <button type="button" className="accessory-button accessory-button-danger" onClick={handleDelete} disabled={isDeleting}>
                {isDeleting ? "Excluindo..." : "Excluir acessório"}
              </button>
              <button type="button" className="accessory-button accessory-button-secondary" onClick={closeDeleteDialog} disabled={isDeleting} autoFocus>
                Cancelar
              </button>
            </div>
          </dialog>
        </>
      )}

      {saveMessage && <Toast message={saveMessage} duration={4000} type="success" onClose={() => setSaveMessage("")} />}
    </main>
  );
};

export default Accessory;
