import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import DocumentDebugDialog from "../../components/DocumentDebugDialog";
import Toast from "../../components/Toast";
import { ACCESS } from "../../config/permissions";
import { useAuth } from "../../contexts/authContext";
import api from "../../services/api";
import NoImage from "../../assets/noimageavailable.webp";
import "./Device.css";

const auditDateFormatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" });
const auditTimeFormatter = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short" });
const priceFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const DEVICE_UNITS = [
  { value: "un", label: "Unidade" },
  { value: "cm", label: "Centímetro" },
  { value: "m", label: "Metro" },
  { value: "kit", label: "Kit" },
  { value: "sv", label: "Serviço" },
];
const DEVICE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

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

const Device = () => {
  const { code } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = useAuth();
  const editDialogRef = useRef(null);
  const deleteDialogRef = useRef(null);
  const bannerInputRef = useRef(null);
  const itemRowIdRef = useRef(1);
  const [device, setDevice] = useState(null);
  const [status, setStatus] = useState("loading");
  const [notFound, setNotFound] = useState(false);
  const [availableItems, setAvailableItems] = useState([]);
  const [itemsStatus, setItemsStatus] = useState("idle");
  const [editForm, setEditForm] = useState({ name: "", code: "", desc: "", observation: "", items: [] });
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

    const loadDevice = async () => {
      setDevice(null);
      setNotFound(false);
      setStatus("loading");

      try {
        let deviceId = location.state?.deviceId && location.state.deviceCode === code ? location.state.deviceId : null;

        if (!deviceId) {
          const { data: listData } = await api.get("/device");
          if (!listData.success || !Array.isArray(listData.result)) throw new Error("Resposta inválida ao localizar dispositivo");
          deviceId = listData.result.find((entry) => entry.code === code)?._id;
        }

        if (!deviceId) {
          if (!cancelled) {
            setNotFound(true);
            setStatus("error");
          }
          return;
        }

        const { data } = await api.get(`/device/${deviceId}`);
        if (!data.success || !data.result) throw new Error("Resposta inválida ao carregar dispositivo");

        if (!cancelled) {
          setDevice(data.result);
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

    loadDevice();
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
    itemRowIdRef.current = device.items.length;
    setEditForm({
      name: device.name,
      code: device.code,
      desc: device.desc,
      observation: device.observation ?? "",
      items: device.items.map((row, index) => createItemRow(index, row)),
    });
    setBannerFile(null);
    setBannerPreview(device.banner || "");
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
    if (file && !DEVICE_IMAGE_TYPES.includes(file.type)) {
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
    setBannerPreview(file ? URL.createObjectURL(file) : device.banner || "");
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
      formData.append(
        "items",
        JSON.stringify(editForm.items.map(({ item, amount, unit }) => ({ item, amount: Number(amount), unit }))),
      );
      if (bannerFile) formData.append("banner", bannerFile);
      if (!bannerFile && removeBanner) formData.append("banner", "null");

      const { data } = await api.patch(`/device/${device._id}`, formData);
      if (!data.success) throw new Error(data.message || "Não foi possível editar o dispositivo");

      const { data: refreshedData } = await api.get(`/device/${device._id}`);
      if (!refreshedData.success || !refreshedData.result) throw new Error("Não foi possível recarregar o dispositivo editado");

      const refreshedDevice = refreshedData.result;
      setDevice(refreshedDevice);
      // document.title = `${refreshedDevice.name} | Quatenus MyChoice`;
      setSaveMessage("Dispositivo atualizado com sucesso.");
      editDialogRef.current?.close();

      if (refreshedDevice.code !== code) {
        navigate(`/dispositivos/${encodeURIComponent(refreshedDevice.code)}`, {
          replace: true,
          state: { deviceId: refreshedDevice._id, deviceCode: refreshedDevice.code },
        });
      }
    } catch (error) {
      setEditError(error.response?.data?.message || error.message || "Não foi possível editar o dispositivo.");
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
      const { data } = await api.delete(`/device/${device._id}`);
      if (!data.success) throw new Error(data.message || "Não foi possível excluir o dispositivo");
      deleteDialogRef.current?.close();
      navigate("/dispositivos", { replace: true, state: { toast: `Dispositivo "${device.name}" excluído com sucesso.` } });
    } catch (error) {
      const response = error.response?.data;
      setDeleteDependents(Array.isArray(response?.result) ? response.result : []);
      setDeleteError(response?.message || error.message || "Não foi possível excluir o dispositivo.");
    } finally {
      setIsDeleting(false);
    }
  };

  if (status === "loading") {
    return (
      <main className="device-page">
        <p className="device-message">Carregando dispositivo...</p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="device-page">
        <div className="device-message device-error" role="alert">
          <h1>{notFound ? "Dispositivo não encontrado" : "Não foi possível carregar o dispositivo"}</h1>
          <p>{notFound ? `Não existe um dispositivo com o código ${code}.` : "Tente novamente em alguns instantes."}</p>
          <Link className="device-back-link" to="/dispositivos">
            Voltar para dispositivos
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="device-page">
      <nav className="device-breadcrumb" aria-label="Navegação estrutural">
        <Link className="device-back-link" to="/dispositivos">
          Dispositivos
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{device.name}</span>
      </nav>

      <article className="device-detail-card">
        <div className="device-hero">
          <img
            className="device-hero-banner"
            src={device.banner?.replace("/t/", "/t/w_1000,h_300,c_scale,q_auto,f_auto/") || NoImage}
            width="1000"
            height="300"
            alt={device.banner ? `Banner do dispositivo ${device.name}` : `Imagem indisponível para ${device.name}`}
          />
        </div>

        <header className="device-header">
          <div>
            <p className="device-eyebrow">Detalhes do dispositivo</p>
            <h1>{device.name}</h1>
          </div>
          <div className="device-header-actions">
            <span className="device-code">{device.code}</span>
            <DocumentDebugDialog data={device} title={`Dispositivo (${device.code})`} />
            {can(ACCESS.write) && (
              <>
                <button type="button" className="device-edit-button" onClick={openEditDialog}>
                  Editar dispositivo
                </button>
                <button type="button" className="device-delete-button" onClick={openDeleteDialog}>
                  Excluir
                </button>
              </>
            )}
          </div>
        </header>

        <dl className="device-details">
          <div className="device-details-wide">
            <dt>Descrição</dt>
            <dd>{device.desc || "N/A"}</dd>
          </div>
          <div className="device-details-wide">
            <dt>Observação</dt>
            <dd>{device.observation || "N/A"}</dd>
          </div>
        </dl>

        <section className="device-composition" aria-labelledby="device-composition-title">
          <div className="device-section-heading">
            <div>
              <p className="device-eyebrow">Lista de materiais</p>
              <h2 id="device-composition-title">Composição</h2>
            </div>
            {/* <span>{device.items.length} {device.items.length === 1 ? "item" : "itens"}</span> */}
          </div>
          <div className="device-composition-table-wrapper">
            <table className="device-composition-table">
              <thead>
                <tr>
                  <th scope="col">Código</th>
                  <th scope="col">Item</th>
                  <th scope="col">Quantidade</th>
                  <th scope="col">Unidade</th>
                  {device.items.some(({ item }) => item.price !== undefined) && <th scope="col">Total</th>}
                </tr>
              </thead>
              <tbody>
                {device.items.map((entry) => (
                  <tr key={entry._id ?? entry.id}>
                    <td>
                      <span className="device-item-code">{entry.item.code}</span>
                    </td>
                    <th scope="row">
                      <Link
                        className="device-item-link"
                        to={`/itens/${encodeURIComponent(entry.item.code)}`}
                        state={{ itemId: entry.item._id, itemCode: entry.item.code }}
                        target="_blank"
                        rel="noopener noreferrer">
                        {entry.item.name}
                      </Link>
                    </th>
                    <td>{entry.amount}</td>
                    <td>{entry.unit}</td>
                    {device.items.some(({ item }) => item.price !== undefined) && (
                      <td>{entry.item.price !== undefined ? priceFormatter.format((entry.amount * entry.item.price) / 100) : "—"}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {device.price !== undefined && (
            <div className="device-composition-total">
              <span>Preço total</span>
              <strong>{priceFormatter.format(device.price / 100)}</strong>
            </div>
          )}
        </section>

        <footer className="device-audit">
          Criado por <strong>{device.createdBy?.name || "N/A"}</strong> em {formatAuditDate(device.createdAt)}
          <span aria-hidden="true"> — </span>
          <span className="device-audit-divider">Atualizado por </span>
          <strong>{device.updatedBy?.name || "N/A"}</strong> em {formatAuditDate(device.updatedAt)}
        </footer>
      </article>

      {can(ACCESS.write) && (
        <>
          <dialog
            className="device-edit-dialog"
            ref={editDialogRef}
            aria-labelledby="device-edit-title"
            onCancel={(event) => {
              if (isSaving) event.preventDefault();
            }}>
            <form onSubmit={handleEditSubmit} aria-labelledby="device-edit-title">
              <header className="device-edit-header">
                <div>
                  <p className="device-eyebrow">Edição de dispositivo</p>
                  <h1 id="device-edit-title">Editar {device.name}</h1>
                </div>
                <button type="button" className="device-dialog-close" onClick={closeEditDialog} disabled={isSaving} aria-label="Cancelar edição">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="m6 6 12 12M18 6 6 18" />
                  </svg>
                </button>
              </header>

              <div className="device-edit-fields">
                <div className="device-form-field">
                  <label htmlFor="device-name">Nome</label>
                  <input id="device-name" name="name" type="text" value={editForm.name} onChange={handleEditChange} required autoFocus />
                </div>
                <div className="device-form-field">
                  <label htmlFor="device-code">Código</label>
                  <input
                    id="device-code"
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
                <div className="device-form-field device-form-field-wide">
                  <label htmlFor="device-description">Descrição</label>
                  <textarea id="device-description" name="desc" value={editForm.desc} onChange={handleEditChange} rows={4} required />
                </div>
                <div className="device-form-field device-form-field-wide">
                  <label htmlFor="device-observation">Observação</label>
                  <textarea
                    id="device-observation"
                    name="observation"
                    value={editForm.observation}
                    onChange={handleEditChange}
                    rows={3}
                  />
                </div>

                <fieldset className="device-form-section device-form-field-wide">
                  <legend>Banner</legend>
                  <div className="device-banner-field">
                    <label className="device-banner-upload" htmlFor="device-edit-banner">
                      <input
                        ref={bannerInputRef}
                        id="device-edit-banner"
                        name="banner"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleBannerChange}
                      />
                      <span>{bannerPreview ? "Trocar imagem" : "Selecionar imagem"}</span>
                    </label>
                    <small>JPEG, PNG ou WebP. Tamanho máximo: 10 MB.</small>
                    {bannerPreview && (
                      <div className="device-banner-preview">
                        <img src={bannerPreview} width="500" height="150" alt="Prévia do banner do dispositivo" />
                        <button
                          type="button"
                          className="device-banner-remove"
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

                <fieldset className="device-form-section device-form-field-wide">
                  <legend>Composição</legend>
                  {itemsStatus === "loading" && <p className="device-items-message">Carregando itens...</p>}
                  {itemsStatus === "error" && (
                    <div className="device-items-message device-error" role="alert">
                      <span>Não foi possível carregar os itens.</span>
                      <button type="button" className="device-button device-button-secondary" onClick={() => {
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
                      <div className="device-item-row" key={row.id}>
                        <div className="device-form-field">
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
                        <div className="device-form-field">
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
                        <div className="device-form-field">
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
                          className="device-item-remove"
                          onClick={() => removeItemRow(row.id)}
                          disabled={editForm.items.length === 1}
                          aria-label={`Remover item ${index + 1}`}>
                          ×
                        </button>
                      </div>
                    ))}
                  <button
                    type="button"
                    className="device-add-item"
                    onClick={addItemRow}
                    disabled={itemsStatus !== "ready" || availableItems.length === 0}>
                    + Adicionar item
                  </button>
                </fieldset>
              </div>

              {editError && (
                <p className="device-edit-error" role="alert">
                  {editError}
                </p>
              )}

              <div className="device-edit-actions">
                <button type="button" className="device-button device-button-secondary" onClick={closeEditDialog} disabled={isSaving}>
                  Cancelar
                </button>
                <button type="submit" className="device-button device-button-primary" disabled={isSaving || itemsStatus !== "ready"}>
                  {isSaving ? "Salvando..." : "Salvar alterações"}
                </button>
              </div>
            </form>
          </dialog>

          <dialog
            className="device-delete-dialog"
            ref={deleteDialogRef}
            aria-labelledby="device-delete-title"
            aria-describedby="device-delete-description"
            onCancel={(event) => {
              if (isDeleting) event.preventDefault();
            }}>
            <div className="device-delete-content">
              <span className="device-delete-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" />
                </svg>
              </span>
              <div>
                <p className="device-eyebrow">Ação permanente</p>
                <h1 id="device-delete-title">Excluir dispositivo?</h1>
                <p id="device-delete-description">
                  O dispositivo <strong>{device.name}</strong> será excluído permanentemente. Esta ação não pode ser desfeita.
                </p>
              </div>
            </div>
            {deleteError && (
              <div className="device-delete-error" role="alert">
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
            <div className="device-delete-actions">
              <button type="button" className="device-button device-button-danger" onClick={handleDelete} disabled={isDeleting}>
                {isDeleting ? "Excluindo..." : "Excluir dispositivo"}
              </button>
              <button type="button" className="device-button device-button-secondary" onClick={closeDeleteDialog} disabled={isDeleting} autoFocus>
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

export default Device;
