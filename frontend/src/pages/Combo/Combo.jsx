import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import NoImage from "../../assets/noimageavailable.webp";
import DocumentDebugDialog from "../../components/DocumentDebugDialog";
import Toast from "../../components/Toast";
import { ACCESS } from "../../config/permissions";
import { useAuth } from "../../contexts/authContext";
import api from "../../services/api";
import "./Combo.css";

const auditDateFormatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" });
const auditTimeFormatter = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short" });
const MONTHS = [12, 24, 36, 48, 60];
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const IMAGE_FIELDS = ["banner", "canva", "additionalInfo"];
const priceFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const formatAuditDate = (value) => {
  if (!value) return "data não informada";
  const date = new Date(value);
  return `${auditDateFormatter.format(date)} às ${auditTimeFormatter.format(date)}`;
};
const formatPrice = (value) => (value === undefined || value === null ? "R$ N/A" : priceFormatter.format(value / 100));
const formatDecimalForInput = (value) =>
  Number(value ?? 0)
    .toFixed(2)
    .replace(".", ",");
const parsePriceInCents = (value) => {
  const normalizedValue = value.trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(normalizedValue)) return null;

  const parsedValue = Number(normalizedValue.replace(",", "."));
  return Number.isFinite(parsedValue) ? Math.round(parsedValue * 100) : null;
};
const createLinkRow = (id, link = {}) => ({
  id,
  label: link.label ?? "",
  url: link.url ?? "",
});
const createAccessoryRow = (id, accessory = {}) => ({
  id,
  accessory: accessory._id ?? "",
  label: accessory._id ? `${accessory.code} — ${accessory.name}` : "",
});
const createProductRow = (id, product = {}, accessories = []) => ({
  id,
  closure: formatDecimalForInput((product.closure ?? 0) / 100),
  activationGuide: product.activationGuide ?? "",
  accessories,
});

const ItemRow = ({ origin, entry, multiplier = 1 }) => (
  <tr>
    <td className="combo-material-origin" data-label="Origem">
      {origin}
    </td>
    <td data-label="Código">
      <span className="combo-material-code">{entry.item?.code || "N/A"}</span>
    </td>
    <th scope="row" data-label="Material">
      {entry.item?.name || "Item sem nome"}
    </th>
    <td data-label="Quantidade">{Number((entry.amount ?? 0) * multiplier).toLocaleString("pt-BR")}</td>
    <td data-label="Unidade">{entry.unit || "un"}</td>
  </tr>
);

const AccessoryMaterials = ({ accessory, amount = 1, origin }) => (
  <>
    <tr className="combo-material-group">
      <th scope="rowgroup" colSpan={5}>
        <span>{origin}</span>
        <strong>
          {accessory.name} · {accessory.code}
        </strong>
        {amount !== 1 && <small>{amount} acessórios necessários</small>}
      </th>
    </tr>
    {accessory.items?.map((entry) => (
      <ItemRow origin={accessory.name} entry={entry} multiplier={amount} key={entry._id || entry.item?._id || entry.id} />
    ))}
  </>
);

const DeviceMaterials = ({ device, label }) => (
  <section className="combo-device-materials" aria-label={`${label}: ${device.name}`}>
    <header>
      <span>{label}</span>
      <strong>{device.name}</strong>
      <small>{device.code}</small>
    </header>
    <ul>
      {device.items?.map((entry) => (
        <li key={entry._id || entry.item?._id || entry.id}>
          <span>
            <strong>{entry.item?.name || "Item sem nome"}</strong>
            <small>{entry.item?.code || "N/A"}</small>
          </span>
          <span>
            {Number(entry.amount ?? 0).toLocaleString("pt-BR")} {entry.unit || "un"}
          </span>
        </li>
      ))}
    </ul>
  </section>
);

const MonthSelect = ({ label, value, onChange, className = "" }) => {
  const selectId = useId();

  return (
    <label className={`combo-month-select ${className}`.trim()} htmlFor={selectId}>
      <span>{label}</span>
      <select id={selectId} aria-label={label} value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {MONTHS.map((months) => (
          <option value={months} key={months}>
            {months} meses
          </option>
        ))}
      </select>
    </label>
  );
};

const Combo = () => {
  const { code } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = useAuth();
  const editDialogRef = useRef(null);
  const deleteDialogRef = useRef(null);
  const materialsDialogRef = useRef(null);
  const rowIdRef = useRef(1);
  const fileInputRefs = useRef({});
  const imagePreviewsRef = useRef({});
  const [combo, setCombo] = useState(null);
  const [status, setStatus] = useState("loading");
  const [notFound, setNotFound] = useState(false);
  const [withAdhesionMonths, setWithAdhesionMonths] = useState(12);
  const [withoutAdhesionMonths, setWithoutAdhesionMonths] = useState(12);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [expandedProductIds, setExpandedProductIds] = useState([]);
  const [optionsStatus, setOptionsStatus] = useState("idle");
  const [availableFamilies, setAvailableFamilies] = useState([]);
  const [availableAccessories, setAvailableAccessories] = useState([]);
  const [editForm, setEditForm] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editError, setEditError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [imageFiles, setImageFiles] = useState({});
  const [imagePreviews, setImagePreviews] = useState({});
  const [removedImages, setRemovedImages] = useState({});

  useEffect(() => {
    let cancelled = false;

    const loadCombo = async () => {
      setCombo(null);
      setExpandedProductIds([]);
      setNotFound(false);
      setStatus("loading");

      try {
        let comboId = location.state?.comboId && location.state.comboCode === code ? location.state.comboId : null;

        if (!comboId) {
          const { data: listData } = await api.get("/combo");
          if (!listData.success || !Array.isArray(listData.result)) {
            throw new Error("Resposta inválida ao localizar combo");
          }

          comboId = listData.result.find((entry) => entry.baseFamily?.code === code)?._id;
        }

        if (!comboId) {
          if (!cancelled) {
            setNotFound(true);
            setStatus("error");
          }
          return;
        }

        const { data } = await api.get(`/combo/${comboId}`);
        if (!data.success || !data.result) throw new Error("Resposta inválida ao carregar combo");

        if (!cancelled) {
          setCombo(data.result);
          setStatus("ready");
        }
      } catch (error) {
        if (!cancelled) {
          setNotFound(error.response?.status === 404);
          setStatus("error");
        }
      }
    };

    loadCombo();
    return () => {
      cancelled = true;
    };
  }, [code, location.state]);

  useEffect(() => {
    if (selectedProduct && !materialsDialogRef.current?.open) materialsDialogRef.current?.showModal();
  }, [selectedProduct]);

  useEffect(() => {
    if (editForm && !editDialogRef.current?.open) editDialogRef.current?.showModal();
  }, [editForm]);

  useEffect(() => {
    imagePreviewsRef.current = imagePreviews;
  }, [imagePreviews]);

  useEffect(
    () => () => {
      Object.values(imagePreviewsRef.current).forEach((preview) => {
        if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
      });
    },
    [],
  );

  const loadOptions = async () => {
    if (optionsStatus === "loading" || optionsStatus === "ready") return;
    setOptionsStatus("loading");

    try {
      const [familiesResponse, accessoriesResponse] = await Promise.all([api.get("/family-bom"), api.get("/accessory")]);
      if (
        !familiesResponse.data.success ||
        !Array.isArray(familiesResponse.data.result) ||
        !accessoriesResponse.data.success ||
        !Array.isArray(accessoriesResponse.data.result)
      ) {
        throw new Error("Resposta inválida ao carregar opções");
      }

      setAvailableFamilies(familiesResponse.data.result);
      setAvailableAccessories(accessoriesResponse.data.result);
      setOptionsStatus("ready");
    } catch {
      setOptionsStatus("error");
    }
  };

  const clearBlobPreviews = (previews) => {
    Object.values(previews).forEach((preview) => {
      if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    });
  };

  const openEditDialog = () => {
    rowIdRef.current = 1;
    clearBlobPreviews(imagePreviewsRef.current);
    setEditForm({
      baseFamily: combo.baseFamily?._id ?? "",
      baseFamilyLabel: combo.baseFamily ? `${combo.baseFamily.code} — ${combo.baseFamily.name}` : "",
      usefulLinks: (combo.usefulLinks ?? []).map((link) => createLinkRow(rowIdRef.current++, link)),
      products: combo.products.map((product) =>
        createProductRow(
          rowIdRef.current++,
          product,
          product.accessories.map((accessory) => createAccessoryRow(rowIdRef.current++, accessory)),
        ),
      ),
    });
    setImageFiles({});
    setImagePreviews(Object.fromEntries(IMAGE_FIELDS.map((field) => [field, combo[field] || ""])));
    setRemovedImages({});
    setEditError("");
    IMAGE_FIELDS.forEach((field) => {
      if (fileInputRefs.current[field]) fileInputRefs.current[field].value = "";
    });
    loadOptions();
  };

  const selectFamily = (value) => {
    const family = availableFamilies.find((entry) => `${entry.code} — ${entry.name}` === value);
    setEditForm((current) => ({
      ...current,
      baseFamily: family?._id ?? "",
      baseFamilyLabel: value,
    }));
    setEditError("");
  };

  const addUsefulLink = () => {
    setEditForm((current) => ({
      ...current,
      usefulLinks: [...current.usefulLinks, createLinkRow(rowIdRef.current++)],
    }));
    setEditError("");
  };

  const updateUsefulLink = (id, field, value) => {
    setEditForm((current) => ({
      ...current,
      usefulLinks: current.usefulLinks.map((link) => (link.id === id ? { ...link, [field]: value } : link)),
    }));
    setEditError("");
  };

  const removeUsefulLink = (id) => {
    setEditForm((current) => ({
      ...current,
      usefulLinks: current.usefulLinks.filter((link) => link.id !== id),
    }));
    setEditError("");
  };

  const addProduct = () => {
    setEditForm((current) => ({
      ...current,
      products: [...current.products, createProductRow(rowIdRef.current++)],
    }));
    setEditError("");
  };

  const updateProduct = (id, field, value) => {
    setEditForm((current) => ({
      ...current,
      products: current.products.map((product) => (product.id === id ? { ...product, [field]: value } : product)),
    }));
    setEditError("");
  };

  const removeProduct = (id) => {
    setEditForm((current) => ({
      ...current,
      products: current.products.length > 1 ? current.products.filter((product) => product.id !== id) : current.products,
    }));
    setEditError("");
  };

  const addProductAccessory = (productId) => {
    setEditForm((current) => ({
      ...current,
      products: current.products.map((product) =>
        product.id === productId
          ? { ...product, accessories: [...product.accessories, createAccessoryRow(rowIdRef.current++)] }
          : product,
      ),
    }));
    setEditError("");
  };

  const selectProductAccessory = (productId, rowId, value) => {
    const accessory = availableAccessories.find((entry) => `${entry.code} — ${entry.name}` === value);
    setEditForm((current) => ({
      ...current,
      products: current.products.map((product) =>
        product.id === productId
          ? {
              ...product,
              accessories: product.accessories.map((row) =>
                row.id === rowId ? { ...row, accessory: accessory?._id ?? "", label: value } : row,
              ),
            }
          : product,
      ),
    }));
    setEditError("");
  };

  const removeProductAccessory = (productId, rowId) => {
    setEditForm((current) => ({
      ...current,
      products: current.products.map((product) =>
        product.id === productId
          ? { ...product, accessories: product.accessories.filter((row) => row.id !== rowId) }
          : product,
      ),
    }));
    setEditError("");
  };

  const getProductPreview = (product) => {
    const familyName = availableFamilies.find((family) => family._id === editForm.baseFamily)?.name ?? combo.baseFamily?.name;
    const accessoryNames = product.accessories
      .map(
        (row) =>
          availableAccessories.find((accessory) => accessory._id === row.accessory)?.name ??
          row.label.split(" — ")[1],
      )
      .filter(Boolean);
    return [familyName, ...accessoryNames].filter(Boolean).join(" ");
  };

  const selectImage = (field, event) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;

    if (!IMAGE_TYPES.includes(file.type)) {
      event.target.value = "";
      setEditError("Selecione uma imagem JPEG, PNG ou WebP.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      event.target.value = "";
      setEditError("A imagem deve ter no máximo 10 MB.");
      return;
    }
    if (imagePreviews[field]?.startsWith("blob:")) URL.revokeObjectURL(imagePreviews[field]);
    setImageFiles((current) => ({ ...current, [field]: file }));
    setImagePreviews((current) => ({ ...current, [field]: URL.createObjectURL(file) }));
    setRemovedImages((current) => ({ ...current, [field]: false }));
    setEditError("");
  };

  const removeImage = (field) => {
    if (imagePreviews[field]?.startsWith("blob:")) URL.revokeObjectURL(imagePreviews[field]);
    setImageFiles((current) => ({ ...current, [field]: null }));
    setImagePreviews((current) => ({ ...current, [field]: "" }));
    setRemovedImages((current) => ({ ...current, [field]: true }));
    if (fileInputRefs.current[field]) fileInputRefs.current[field].value = "";
    setEditError("");
  };

  const closeEditDialog = () => {
    if (!isSaving) editDialogRef.current?.close();
  };

  const handleEditSubmit = async (event) => {
    event.preventDefault();

    if (!editForm.baseFamily) {
      setEditError("Selecione uma família base válida da lista.");
      return;
    }
    if (editForm.products.length === 0) {
      setEditError("Adicione pelo menos um produto ao combo.");
      return;
    }

    const invalidAccessory = editForm.products.some((product) =>
      product.accessories.some((row) => !row.accessory),
    );
    if (invalidAccessory) {
      setEditError("Selecione cada acessório de uma opção válida ou remova a linha.");
      return;
    }

    const duplicateAccessory = editForm.products.some((product) => {
      const ids = product.accessories.map((row) => row.accessory);
      return new Set(ids).size !== ids.length;
    });
    if (duplicateAccessory) {
      setEditError("Remova acessórios duplicados dentro de um mesmo produto.");
      return;
    }

    const parsedProducts = editForm.products.map((product) => ({
      ...product,
      parsedClosure: parsePriceInCents(product.closure),
    }));
    if (parsedProducts.some((product) => product.parsedClosure === null)) {
      setEditError("Informe valores de fecho válidos, com no máximo duas casas decimais.");
      return;
    }

    setIsSaving(true);
    setEditError("");

    try {
      const formData = new FormData();
      formData.append("baseFamily", editForm.baseFamily);
      formData.append(
        "usefulLinks",
        JSON.stringify(
          editForm.usefulLinks.map(({ label, url }) => ({
            label: label.trim(),
            url: url.trim(),
          })),
        ),
      );
      formData.append(
        "products",
        JSON.stringify(
          parsedProducts.map((product) => ({
            accessories: product.accessories.map((row) => row.accessory),
            closure: product.parsedClosure,
            activationGuide: product.activationGuide.trim() || null,
          })),
        ),
      );
      IMAGE_FIELDS.forEach((field) => {
        if (imageFiles[field]) formData.append(field, imageFiles[field]);
        else if (removedImages[field]) formData.append(field, "null");
      });

      const { data } = await api.patch(`/combo/${combo._id}`, formData);
      if (!data.success || !data.result) throw new Error(data.message || "Não foi possível editar o combo");

      const { data: refreshedData } = await api.get(`/combo/${combo._id}`);
      if (!refreshedData.success || !refreshedData.result) throw new Error("Não foi possível recarregar o combo");

      const refreshedCombo = refreshedData.result;
      setCombo(refreshedCombo);
      setSaveMessage("Combo atualizado com sucesso.");
      editDialogRef.current?.close();
      setEditForm(null);

      if (refreshedCombo.baseFamily?.code !== code) {
        navigate(`/combos/${encodeURIComponent(refreshedCombo.baseFamily.code)}`, {
          replace: true,
          state: { comboId: refreshedCombo._id, comboCode: refreshedCombo.baseFamily.code },
        });
      }
    } catch (error) {
      setEditError(error.response?.data?.message || error.message || "Não foi possível editar o combo.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setDeleteError("");

    try {
      const { data } = await api.delete(`/combo/${combo._id}`);
      if (!data.success) throw new Error(data.message || "Não foi possível excluir o combo");
      navigate("/combos", { replace: true, state: { toast: `Combo "${combo.baseFamily.name}" excluído com sucesso.` } });
    } catch (error) {
      setDeleteError(error.response?.data?.message || error.message || "Não foi possível excluir o combo.");
    } finally {
      setIsDeleting(false);
    }
  };

  const openMaterialsDialog = (product, event) => {
    event.currentTarget.closest("[popover]")?.hidePopover();
    setSelectedProduct(product);
  };

  const toggleProductAccordion = (productId) => {
    setExpandedProductIds((current) =>
      current.includes(productId) ? current.filter((id) => id !== productId) : [...current, productId],
    );
  };

  if (status === "loading") {
    return (
      <main className="combo-page">
        <p className="combo-message">Carregando combo...</p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="combo-page">
        <div className="combo-message combo-error" role="alert">
          <h1>{notFound ? "Combo não encontrado" : "Não foi possível carregar o combo"}</h1>
          <p>{notFound ? `Não existe um combo com o código ${code}.` : "Tente novamente em alguns instantes."}</p>
          <Link className="combo-back-link" to="/combos">
            Voltar para combos
          </Link>
        </div>
      </main>
    );
  }

  const family = combo.baseFamily;

  return (
    <main className="combo-page">
      <nav className="combo-breadcrumb" aria-label="Navegação estrutural">
        <Link className="combo-back-link" to="/combos">
          Combos
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{family.name}</span>
      </nav>

      <article className="combo-detail-card">
        <div className="combo-hero">
          <img
            className="combo-hero-banner"
            src={combo.banner?.replace("/t/", "/t/w_1200,h_360,c_scale,q_auto,f_auto/") || NoImage}
            width="1200"
            height="360"
            alt={combo.banner ? `Banner do combo ${family.name}` : `Banner indisponível para ${family.name}`}
          />
        </div>

        <header className="combo-header">
          <div>
            <p className="combo-eyebrow">Combo</p>
            <h1>{family.name}</h1>
          </div>
          <div className="combo-header-actions">
            <span className="combo-code">{family.code}</span>
            <DocumentDebugDialog data={combo} title={`Combo (${family.code})`} />
            {can(ACCESS.write) && (
              <>
                <button type="button" className="combo-edit-button" onClick={openEditDialog}>
                  Editar combo
                </button>
                <button
                  type="button"
                  className="combo-delete-button"
                  onClick={() => {
                    setDeleteError("");
                    deleteDialogRef.current?.showModal();
                  }}>
                  Excluir
                </button>
              </>
            )}
          </div>
        </header>

        <div className="combo-summary">
          <section aria-labelledby="combo-description-title">
            <h2 id="combo-description-title">Descrição</h2>
            <p>{family.desc || "N/A"}</p>
          </section>

          {family.observation && (
            <section className="combo-observation" aria-labelledby="combo-observation-title">
              <h2 id="combo-observation-title">Observação</h2>
              <p>{family.observation}</p>
            </section>
          )}
        </div>

        {combo.usefulLinks?.length > 0 && (
          <section className="combo-links-section" aria-labelledby="combo-links-title">
            <h2 id="combo-links-title">Links úteis</h2>
            <ul>
              {combo.usefulLinks.map((link) => (
                <li key={`${link.label}-${link.url}`}>
                  <a href={link.url} target="_blank" rel="noopener noreferrer">
                    {link.label}
                    <span className="combo-external-icon" aria-hidden="true">
                      ↗
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {combo.canva && (
          <section className="combo-canva-section" aria-labelledby="combo-canva-title">
            <div className="combo-section-heading">
              <div>
                {/* <p className="combo-eyebrow">Material de apresentação</p> */}
                <h2 id="combo-canva-title">Canva</h2>
              </div>
            </div>
            <figure className="combo-canva">
              <img src={combo.canva} alt={`Apresentação comercial do combo ${family.name}`} />
            </figure>
          </section>
        )}

        <section className="combo-equipment-section" aria-labelledby="combo-equipment-title">
          <div className="combo-section-heading">
            <div>
              {/* <p className="combo-eyebrow">Equipamentos incluídos</p> */}
              <h2 id="combo-equipment-title">Equipamento</h2>
            </div>
          </div>

          <div className="combo-equipment-grid">
            <Link
              className="combo-equipment-card combo-equipment-card-with-thumbnail"
              to={`/dispositivos/${encodeURIComponent(family.device?.code)}`}
              state={{ deviceId: family.device?._id, deviceCode: family.device?.code }}
              target="_blank"
              rel="noopener noreferrer">
              <img
                className="combo-equipment-thumbnail"
                src={family.device?.banner?.replace("/t/", "/t/w_160,h_120,c_scale,q_auto,f_auto/") || NoImage}
                width="160"
                height="120"
                loading="lazy"
                alt=""
              />
              <span className="combo-equipment-content">
                <span className="combo-equipment-label">Dispositivo padrão</span>
                <strong>{family.device?.name || "N/A"}</strong>
                {family.device?.code && <span className="combo-equipment-code">{family.device.code}</span>}
              </span>
            </Link>

            {family.altDevice && (
              <Link
                className="combo-equipment-card combo-equipment-card-with-thumbnail combo-equipment-alternative"
                to={`/dispositivos/${encodeURIComponent(family.altDevice.code)}`}
                state={{ deviceId: family.altDevice._id, deviceCode: family.altDevice.code }}
                target="_blank"
                rel="noopener noreferrer">
                <img
                  className="combo-equipment-thumbnail"
                  src={family.altDevice.banner?.replace("/t/", "/t/w_160,h_120,c_scale,q_auto,f_auto/") || NoImage}
                  width="160"
                  height="120"
                  loading="lazy"
                  alt=""
                />
                <span className="combo-equipment-content">
                  <span className="combo-equipment-label">Dispositivo alternativo</span>
                  <strong>{family.altDevice.name}</strong>
                  {family.altDevice.code && <span className="combo-equipment-code">{family.altDevice.code}</span>}
                </span>
              </Link>
            )}

            {family.chip && (
              <Link
                className="combo-equipment-card"
                to={`/chips/${encodeURIComponent(family.chip.code)}`}
                state={{ chipId: family.chip._id, chipCode: family.chip.code }}
                target="_blank"
                rel="noopener noreferrer">
                <span className="combo-equipment-content">
                  <span className="combo-equipment-label">Chip</span>
                  <strong>{family.chip.name}</strong>
                  {family.chip.code && <span className="combo-equipment-code">{family.chip.code}</span>}
                </span>
              </Link>
            )}
          </div>
        </section>

        {family.accessories?.length > 0 && (
          <section className="combo-accessories-section" aria-labelledby="combo-accessories-title">
            <div className="combo-section-heading">
              <div>
                {/* <p className="combo-eyebrow">Acessórios da família base</p> */}
                <h2 id="combo-accessories-title">Acessórios base</h2>
              </div>
            </div>

            <div className="combo-equipment-grid">
              {family.accessories.map((entry) => {
                const accessory = entry.accessory;

                return (
                  <Link
                    className="combo-equipment-card combo-equipment-card-with-thumbnail"
                    key={entry._id || accessory._id}
                    to={`/acessorios/${encodeURIComponent(accessory.code)}`}
                    state={{ accessoryId: accessory._id, accessoryCode: accessory.code }}
                    target="_blank"
                    rel="noopener noreferrer">
                    <img
                      className="combo-equipment-thumbnail"
                      src={accessory.banner?.replace("/t/", "/t/w_160,h_120,c_scale,q_auto,f_auto/") || NoImage}
                      width="160"
                      height="120"
                      loading="lazy"
                      alt=""
                    />
                    <span className="combo-equipment-content">
                      <span className="combo-equipment-label">Quantidade: {entry.amount}</span>
                      <strong>{accessory.name}</strong>
                      {accessory.code && <span className="combo-equipment-code">{accessory.code}</span>}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        <section className="combo-products-section" aria-labelledby="combo-products-title">
          <div className="combo-section-heading">
            <div>
              {/* <p className="combo-eyebrow">Condições comerciais</p> */}
              <h2 id="combo-products-title">Produtos</h2>
            </div>
          </div>

          <div className="combo-mobile-months" aria-label="Prazos dos produtos">
            <MonthSelect label="Com adesão" value={withAdhesionMonths} onChange={setWithAdhesionMonths} />
            <MonthSelect label="Sem adesão" value={withoutAdhesionMonths} onChange={setWithoutAdhesionMonths} />
          </div>

          <div className="combo-products-wrapper" role="region" aria-labelledby="combo-products-title" tabIndex={0}>
            <table className="combo-products-table">
              <caption className="combo-visually-hidden">Preços e condições dos produtos do combo {family.name}</caption>
              <thead>
                <tr>
                  <th scope="col">Produto</th>
                  <th scope="col">Adesão</th>
                  <th scope="col">Com adesão</th>
                  <th scope="col">Sem adesão</th>
                  {/* <th scope="col">
                    <MonthSelect label="Com adesão" value={withAdhesionMonths} onChange={setWithAdhesionMonths} className="combo-table-month-select" />
                  </th>
                  <th scope="col">
                    <MonthSelect label="Sem adesão" value={withoutAdhesionMonths} onChange={setWithoutAdhesionMonths} className="combo-table-month-select" />
                  </th> */}
                  <th scope="col">Fecho</th>
                  <th scope="col">
                    <span className="combo-visually-hidden">Ações</span>
                  </th>
                </tr>
                <tr>
                  <th scope="col"></th>
                  <th scope="col"></th>
                  <th scope="col">
                    <MonthSelect label="Com adesão" value={withAdhesionMonths} onChange={setWithAdhesionMonths} className="combo-table-month-select" />
                  </th>
                  <th scope="col">
                    <MonthSelect label="Sem adesão" value={withoutAdhesionMonths} onChange={setWithoutAdhesionMonths} className="combo-table-month-select" />
                  </th>
                  <th scope="col"></th>
                  <th scope="col"></th>
                </tr>
              </thead>
              {combo.products.map((product) => {
                const productId = product._id || product.id;
                const accessories = product.accessories ?? [];
                const hasAccessories = accessories.length > 0;
                const isExpanded = hasAccessories && expandedProductIds.includes(productId);
                const accessoriesPanelId = `product-accessories-${productId}`;

                return (
                  <tbody
                    key={productId}
                    className={isExpanded ? "combo-product-group is-expanded" : "combo-product-group"}>
                    <tr className="combo-product-row">
                      <th scope="row" className={hasAccessories ? "combo-product-cell-expandable" : undefined}>
                        {hasAccessories ? (
                          <button
                            type="button"
                            className="combo-product-toggle"
                            aria-expanded={isExpanded}
                            aria-controls={accessoriesPanelId}
                            onClick={() => toggleProductAccordion(productId)}>
                            <svg
                              className="combo-product-chevron"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.25"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true">
                              <path d="m6 9 6 6 6-6" />
                            </svg>
                            <span className="combo-product-heading">
                              <span className="combo-product-code">{product.code}</span>
                              <strong>{product.name}</strong>
                            </span>
                          </button>
                        ) : (
                          <span className="combo-product-heading">
                            <span className="combo-product-code">{product.code}</span>
                            <strong>{product.name}</strong>
                          </span>
                        )}
                      </th>
                      <td data-label="Adesão" className="combo-price">
                        {formatPrice(product.adhesion)}
                      </td>
                      <td data-label={`Com adesão — ${withAdhesionMonths} meses`} className="combo-price">
                        {formatPrice(product[`adhesion${withAdhesionMonths}months`])}
                      </td>
                      <td data-label={`Sem adesão — ${withoutAdhesionMonths} meses`} className="combo-price">
                        {formatPrice(product[`noAdhesion${withoutAdhesionMonths}months`])}
                      </td>
                      <td data-label="Fecho" className="combo-price">
                        {formatPrice(product.closure)}
                      </td>
                      <td className="combo-product-actions">
                        <button
                          type="button"
                          className="combo-product-menu-trigger"
                          popoverTarget={`product-actions-${productId}`}
                          aria-label={`Abrir opções de ${product.name}`}>
                          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <circle cx="12" cy="5" r="1.75" />
                            <circle cx="12" cy="12" r="1.75" />
                            <circle cx="12" cy="19" r="1.75" />
                          </svg>
                        </button>
                        <div className="combo-product-menu" id={`product-actions-${productId}`} popover="auto">
                          <button type="button" onClick={(event) => openMaterialsDialog(product, event)}>
                            O que enviar
                          </button>
                          {product.activationGuide && (
                            <a
                              href={product.activationGuide}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(event) => event.currentTarget.closest("[popover]")?.hidePopover()}>
                              Guia de ativação
                              <span className="combo-external-icon" aria-hidden="true">
                                ↗
                              </span>
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                    {hasAccessories && (
                      <tr id={accessoriesPanelId} className="combo-product-accessories-row">
                        <td colSpan={6} className="combo-product-accessories-cell">
                          <div className="combo-product-accessories-collapse" inert={!isExpanded}>
                            <div className="combo-product-accessories-inner">
                              <div className="combo-product-accessories-content">
                                <ul className="combo-product-accessories-list">
                                  {accessories.map((accessory) => (
                                    <li className="combo-product-accessory-card" key={accessory._id || accessory.id}>
                                      <div className="combo-product-accessory-header">
                                        <div className="combo-product-accessory-identity">
                                          <span className="combo-equipment-code">{accessory.code}</span>
                                          <h3>{accessory.name}</h3>
                                        </div>
                                        <Link
                                          className="combo-product-accessory-link"
                                          to={`/acessorios/${encodeURIComponent(accessory.code)}`}
                                          state={{ accessoryId: accessory._id, accessoryCode: accessory.code }}
                                          target="_blank"
                                          rel="noopener noreferrer">
                                          Ver acessório
                                          <span className="combo-visually-hidden"> {accessory.name}</span>
                                          <span className="combo-external-icon" aria-hidden="true">
                                            ↗
                                          </span>
                                        </Link>
                                      </div>

                                      <div className="combo-product-accessory-body">
                                        <div className="combo-product-accessory-section">
                                          <span className="combo-product-accessory-label">Descrição</span>
                                          <p>{accessory.desc || "N/A"}</p>
                                        </div>

                                        {accessory.observation?.trim() && (
                                          <div className="combo-observation combo-product-accessory-observation">
                                            <span className="combo-product-accessory-label">Observação</span>
                                            <p>{accessory.observation}</p>
                                          </div>
                                        )}
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                );
              })}
            </table>
          </div>
        </section>

        {combo.additionalInfo && (
          <section className="combo-additional-section" aria-labelledby="combo-additional-title">
            <div className="combo-section-heading">
              <div>
                {/* <p className="combo-eyebrow">Referência complementar</p> */}
                <h2 id="combo-additional-title">Informações adicionais</h2>
              </div>
            </div>
            <figure className="combo-additional-info">
              <img src={combo.additionalInfo} alt={`Informações adicionais do combo ${family.name}`} />
            </figure>
          </section>
        )}
        <footer className="combo-audit">
          Criado por <strong>{combo.createdBy?.name || "N/A"}</strong> em {formatAuditDate(combo.createdAt)}
          <span aria-hidden="true"> — </span>
          <span className="combo-audit-divider">Atualizado por </span>
          <strong>{combo.updatedBy?.name || "N/A"}</strong> em {formatAuditDate(combo.updatedAt)}
        </footer>
      </article>

      {can(ACCESS.write) && editForm && (
        <dialog
          className="combo-edit-dialog"
          ref={editDialogRef}
          aria-labelledby="combo-edit-title"
          onCancel={(event) => {
            if (isSaving) event.preventDefault();
          }}>
          <form onSubmit={handleEditSubmit} aria-labelledby="combo-edit-title">
            <header className="combo-edit-header">
              <div>
                <p className="combo-eyebrow">Edição de combo</p>
                <h1 id="combo-edit-title">Editar {combo.baseFamily.name}</h1>
              </div>
              <button
                type="button"
                className="combo-edit-close"
                onClick={closeEditDialog}
                disabled={isSaving}
                aria-label="Cancelar edição">
                ×
              </button>
            </header>

            <div className="combo-edit-fields">
              {optionsStatus === "loading" && <p className="combo-edit-loading">Carregando opções...</p>}
              {optionsStatus === "error" && (
                <p className="combo-edit-error combo-edit-options-error" role="alert">
                  Não foi possível carregar famílias e acessórios.
                </p>
              )}

              <fieldset className="combo-edit-section">
                <legend>Família base</legend>
                <div className="combo-form-field">
                  <label htmlFor="combo-edit-family">Família</label>
                  <input
                    id="combo-edit-family"
                    name="baseFamily"
                    type="search"
                    list="combo-edit-family-options"
                    value={editForm.baseFamilyLabel}
                    onChange={(event) => selectFamily(event.target.value)}
                    onClick={(event) => event.currentTarget.showPicker?.()}
                    placeholder="Pesquisar por código ou nome"
                    autoComplete="off"
                    required
                    autoFocus
                  />
                  <datalist id="combo-edit-family-options">
                    {availableFamilies.map((familyOption) => (
                      <option value={`${familyOption.code} — ${familyOption.name}`} key={familyOption._id} />
                    ))}
                  </datalist>
                </div>
              </fieldset>

              <fieldset className="combo-edit-section">
                <legend>Links úteis</legend>
                <div className="combo-edit-rows">
                  {editForm.usefulLinks.map((link, index) => (
                    <div className="combo-edit-link-row" key={link.id}>
                      <div className="combo-form-field">
                        <label htmlFor={`combo-edit-link-label-${link.id}`}>Rótulo {index + 1}</label>
                        <input
                          id={`combo-edit-link-label-${link.id}`}
                          name={`linkLabel${link.id}`}
                          value={link.label}
                          onChange={(event) => updateUsefulLink(link.id, "label", event.target.value)}
                          required
                        />
                      </div>
                      <div className="combo-form-field">
                        <label htmlFor={`combo-edit-link-url-${link.id}`}>URL {index + 1}</label>
                        <input
                          id={`combo-edit-link-url-${link.id}`}
                          name={`linkUrl${link.id}`}
                          type="url"
                          value={link.url}
                          onChange={(event) => updateUsefulLink(link.id, "url", event.target.value)}
                          placeholder="https://..."
                          required
                        />
                      </div>
                      <button
                        type="button"
                        className="combo-edit-row-remove"
                        onClick={() => removeUsefulLink(link.id)}
                        aria-label={`Remover link ${index + 1}`}>
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" className="combo-edit-add-row" onClick={addUsefulLink}>
                  + Adicionar link
                </button>
              </fieldset>

              <fieldset className="combo-edit-section">
                <legend>Produtos</legend>
                <div className="combo-edit-product-list">
                  {editForm.products.map((product, productIndex) => (
                    <section className="combo-edit-product-card" key={product.id} aria-labelledby={`combo-edit-product-title-${product.id}`}>
                      <header>
                        <div>
                          <p className="combo-eyebrow">Produto {productIndex + 1}</p>
                          <h2 id={`combo-edit-product-title-${product.id}`}>{getProductPreview(product) || "Selecione a família e os acessórios"}</h2>
                        </div>
                        <button
                          type="button"
                          className="combo-edit-row-remove"
                          onClick={() => removeProduct(product.id)}
                          disabled={editForm.products.length === 1}
                          aria-label={`Remover produto ${productIndex + 1}`}>
                          ×
                        </button>
                      </header>

                      <div className="combo-form-field">
                        <label htmlFor={`combo-edit-closure-${product.id}`}>Fecho (R$)</label>
                        <input
                          id={`combo-edit-closure-${product.id}`}
                          name={`closure${product.id}`}
                          inputMode="decimal"
                          value={product.closure}
                          onChange={(event) => updateProduct(product.id, "closure", event.target.value)}
                          placeholder="0,00"
                          required
                        />
                      </div>

                      <div className="combo-form-field">
                        <label htmlFor={`combo-edit-guide-${product.id}`}>Guia de ativação</label>
                        <input
                          id={`combo-edit-guide-${product.id}`}
                          name={`activationGuide${product.id}`}
                          type="url"
                          value={product.activationGuide}
                          onChange={(event) => updateProduct(product.id, "activationGuide", event.target.value)}
                          placeholder="https://..."
                          autoComplete="url"
                        />
                      </div>

                      <div className="combo-edit-product-accessories">
                        <h3>Acessórios do produto</h3>
                        {product.accessories.map((row, accessoryIndex) => (
                          <div className="combo-edit-accessory-row" key={row.id}>
                            <div className="combo-form-field">
                              <label htmlFor={`combo-edit-accessory-${row.id}`}>Acessório {accessoryIndex + 1}</label>
                              <input
                                id={`combo-edit-accessory-${row.id}`}
                                name={`accessory${row.id}`}
                                type="search"
                                list={`combo-edit-accessory-options-${row.id}`}
                                value={row.label}
                                onChange={(event) => selectProductAccessory(product.id, row.id, event.target.value)}
                                onClick={(event) => event.currentTarget.showPicker?.()}
                                placeholder="Pesquisar por código ou nome"
                                autoComplete="off"
                                required
                              />
                              <datalist id={`combo-edit-accessory-options-${row.id}`}>
                                {availableAccessories.map((accessory) => (
                                  <option value={`${accessory.code} — ${accessory.name}`} key={accessory._id} />
                                ))}
                              </datalist>
                            </div>
                            <button
                              type="button"
                              className="combo-edit-row-remove"
                              onClick={() => removeProductAccessory(product.id, row.id)}
                              aria-label={`Remover acessório ${accessoryIndex + 1} do produto ${productIndex + 1}`}>
                              ×
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          className="combo-edit-add-row"
                          onClick={() => addProductAccessory(product.id)}
                          disabled={optionsStatus !== "ready"}>
                          + Adicionar acessório
                        </button>
                      </div>
                    </section>
                  ))}
                </div>
                <button type="button" className="combo-edit-add-row" onClick={addProduct}>
                  + Adicionar produto
                </button>
              </fieldset>

              <fieldset className="combo-edit-section">
                <legend>Imagens</legend>
                <div className="combo-edit-images">
                  {[
                    ["banner", "Banner"],
                    ["canva", "Canva"],
                    ["additionalInfo", "Informações adicionais"],
                  ].map(([field, label]) => (
                    <div className="combo-edit-image-field" key={field}>
                      <label htmlFor={`combo-edit-${field}`}>{label}</label>
                      <input
                        ref={(element) => {
                          fileInputRefs.current[field] = element;
                        }}
                        className="combo-edit-image-input"
                        id={`combo-edit-${field}`}
                        name={field}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => selectImage(field, event)}
                      />
                      <label className="combo-edit-image-upload" htmlFor={`combo-edit-${field}`}>
                        {imagePreviews[field] ? "Trocar imagem" : "Selecionar imagem"}
                      </label>
                      <small>JPEG, PNG ou WebP. Máximo: 10 MB.</small>
                      {imagePreviews[field] && (
                        <figure className="combo-edit-image-preview">
                          <img src={imagePreviews[field]} alt={`Prévia de ${label}`} />
                          <figcaption>
                            <span>{imageFiles[field]?.name || "Imagem atual"}</span>
                            <button type="button" onClick={() => removeImage(field)}>
                              Remover
                            </button>
                          </figcaption>
                        </figure>
                      )}
                    </div>
                  ))}
                </div>
              </fieldset>
            </div>

            {editError && (
              <p className="combo-edit-error" role="alert">
                {editError}
              </p>
            )}
            <div className="combo-edit-actions">
              <button type="button" className="combo-edit-button-secondary" onClick={closeEditDialog} disabled={isSaving}>
                Cancelar
              </button>
              <button type="submit" className="combo-edit-button-primary" disabled={isSaving}>
                {isSaving ? "Salvando..." : "Salvar alterações"}
              </button>
            </div>
          </form>
        </dialog>
      )}

      {can(ACCESS.write) && (
        <dialog
          className="combo-delete-dialog"
          ref={deleteDialogRef}
          aria-labelledby="combo-delete-title"
          aria-describedby="combo-delete-description"
          onCancel={(event) => {
            if (isDeleting) event.preventDefault();
          }}>
          <div className="combo-delete-content">
            <div>
              <p className="combo-eyebrow">Ação permanente</p>
              <h1 id="combo-delete-title">Excluir combo?</h1>
              <p id="combo-delete-description">
                O combo <strong>{family.name}</strong> será excluído permanentemente. Esta ação não pode ser desfeita.
              </p>
            </div>
          </div>
          {deleteError && (
            <p className="combo-delete-error" role="alert">
              {deleteError}
            </p>
          )}
          <div className="combo-edit-actions">
            <button type="button" className="combo-edit-button-danger" onClick={handleDelete} disabled={isDeleting}>
              {isDeleting ? "Excluindo..." : "Excluir combo"}
            </button>
            <button
              type="button"
              className="combo-edit-button-secondary"
              onClick={() => deleteDialogRef.current?.close()}
              disabled={isDeleting}
              autoFocus>
              Cancelar
            </button>
          </div>
        </dialog>
      )}

      <dialog className="combo-materials-dialog" ref={materialsDialogRef} aria-labelledby="combo-materials-title" onClose={() => setSelectedProduct(null)}>
        {selectedProduct && (
          <>
            <header className="combo-materials-header">
              <div>
                <h1 id="combo-materials-title">O que enviar: {selectedProduct.name}</h1>
                <span className="combo-materials-product-code">{selectedProduct.code}</span>
              </div>
              <form method="dialog">
                <button type="submit" className="combo-materials-close" aria-label="Fechar materiais" autoFocus>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="m6 6 12 12M18 6 6 18" />
                  </svg>
                </button>
              </form>
            </header>

            <div className="combo-materials-table-wrapper" role="region" aria-labelledby="combo-materials-title" tabIndex={0}>
              <table className="combo-materials-table">
                <caption className="combo-visually-hidden">Materiais necessários para {selectedProduct.name}</caption>
                <thead>
                  <tr>
                    <th scope="col">Origem</th>
                    <th scope="col">Código</th>
                    <th scope="col">Item</th>
                    <th scope="col">Quantidade</th>
                    <th scope="col">Unidade</th>
                  </tr>
                </thead>
                <tbody>
                  {family.items?.length > 0 && (
                    <>
                      <tr className="combo-material-group">
                        <th scope="rowgroup" colSpan={5}>
                          <span>Família</span>
                          <strong>{family.name} · {family.code}</strong>
                        </th>
                      </tr>
                      {family.items.map((entry) => (
                        <ItemRow origin="Família" entry={entry} key={entry._id || entry.item?._id || entry.id} />
                      ))}
                    </>
                  )}

                  {family.accessories?.map((entry) => (
                    <AccessoryMaterials
                      accessory={entry.accessory}
                      amount={entry.amount}
                      origin="Acessório da família"
                      key={entry._id || entry.accessory?._id || entry.id}
                    />
                  ))}

                  <tr className="combo-material-group">
                    <th scope="rowgroup" colSpan={5}>
                      <span>Dispositivo</span>
                      <strong>Itens do equipamento</strong>
                    </th>
                  </tr>
                  <tr className="combo-device-choice-row">
                    <td colSpan={5}>
                      <div className="combo-device-choice">
                        {family.device && <DeviceMaterials device={family.device} label="Dispositivo padrão" />}
                        {family.altDevice && (
                          <>
                            <span className="combo-device-or">Ou</span>
                            <DeviceMaterials device={family.altDevice} label="Dispositivo alternativo" />
                          </>
                        )}
                      </div>
                    </td>
                  </tr>

                  {family.chip && (
                    <>
                      <tr className="combo-material-group">
                        <th scope="rowgroup" colSpan={5}>
                          <span>Chip</span>
                        </th>
                      </tr>
                      <tr>
                        <td className="combo-material-origin" data-label="Origem">
                          Chip
                        </td>
                        <td data-label="Código">
                          <span className="combo-material-code">{family.chip.code}</span>
                        </td>
                        <th scope="row" data-label="Material">
                          {family.chip.name}
                        </th>
                        <td data-label="Quantidade">1</td>
                        <td data-label="Unidade">un</td>
                      </tr>
                    </>
                  )}

                  {selectedProduct.accessories?.map((accessory) => (
                    <AccessoryMaterials accessory={accessory} origin="Acessório do produto" key={accessory._id || accessory.id} />
                  ))}
                </tbody>
              </table>
            </div>

            <footer className="combo-materials-footer">
              <form method="dialog">
                <button type="submit" className="combo-materials-done">
                  Fechar
                </button>
              </form>
            </footer>
          </>
        )}
      </dialog>
      {saveMessage && <Toast message={saveMessage} duration={4000} type="success" onClose={() => setSaveMessage("")} />}
    </main>
  );
};

export default Combo;
