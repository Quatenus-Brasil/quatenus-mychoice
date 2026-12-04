import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import Toast from "../../components/Toast";
import { ACCESS } from "../../config/permissions";
import { useAuth } from "../../contexts/authContext";
import api from "../../services/api";
import "./FamilyBom.css";

const auditDateFormatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" });
const auditTimeFormatter = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short" });
const priceFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const MATERIAL_UNITS = [
  { value: "un", label: "Unidade" },
  { value: "cm", label: "Centímetro" },
  { value: "m", label: "Metro" },
  { value: "kit", label: "Kit" },
  { value: "sv", label: "Serviço" },
];
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const formatAuditDate = (value) => {
  if (!value) return "data não informada";
  const date = new Date(value);
  return `${auditDateFormatter.format(date)} às ${auditTimeFormatter.format(date)}`;
};
const formatDecimalForInput = (value) =>
  Number(value ?? 0)
    .toFixed(2)
    .replace(".", ",");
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
const createItemRow = (id, row = {}) => ({
  id,
  item: row.item?._id ?? "",
  itemLabel: row.item ? `${row.item.code} — ${row.item.name}` : "",
  amount: String(row.amount ?? 1),
  unit: row.unit ?? "un",
});
const createAccessoryRow = (id, row = {}) => ({
  id,
  accessory: row.accessory?._id ?? "",
  accessoryLabel: row.accessory ? `${row.accessory.code} — ${row.accessory.name}` : "",
  amount: String(row.amount ?? 1),
});

const FamilyBom = () => {
  const { code } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = useAuth();
  const editDialogRef = useRef(null);
  const deleteDialogRef = useRef(null);
  const activationGuideInputRef = useRef(null);
  const altActivationGuideInputRef = useRef(null);
  const rowIdRef = useRef(1);
  const [familyBom, setFamilyBom] = useState(null);
  const [status, setStatus] = useState("loading");
  const [notFound, setNotFound] = useState(false);
  const [optionsStatus, setOptionsStatus] = useState("idle");
  const [availableItems, setAvailableItems] = useState([]);
  const [availableAccessories, setAvailableAccessories] = useState([]);
  const [availableDevices, setAvailableDevices] = useState([]);
  const [availableChips, setAvailableChips] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editError, setEditError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleteDependents, setDeleteDependents] = useState([]);
  const [saveMessage, setSaveMessage] = useState("");
  const [activationGuideFile, setActivationGuideFile] = useState(null);
  const [altActivationGuideFile, setAltActivationGuideFile] = useState(null);
  const [activationGuidePreview, setActivationGuidePreview] = useState("");
  const [altActivationGuidePreview, setAltActivationGuidePreview] = useState("");
  const [removeActivationGuide, setRemoveActivationGuide] = useState(false);
  const [removeAltActivationGuide, setRemoveAltActivationGuide] = useState(false);
  const [editForm, setEditForm] = useState(null);

  const loadOptions = async () => {
    if (optionsStatus === "loading" || optionsStatus === "ready") return;
    setOptionsStatus("loading");

    try {
      const [itemsResponse, accessoriesResponse, devicesResponse, chipsResponse] = await Promise.all([
        api.get("/item"),
        api.get("/accessory"),
        api.get("/device"),
        api.get("/chip"),
      ]);
      const responses = [itemsResponse, accessoriesResponse, devicesResponse, chipsResponse];
      if (responses.some(({ data }) => !data.success || !Array.isArray(data.result))) {
        throw new Error("Resposta inválida ao carregar opções");
      }

      setAvailableItems(itemsResponse.data.result);
      setAvailableAccessories(accessoriesResponse.data.result);
      setAvailableDevices(devicesResponse.data.result);
      setAvailableChips(chipsResponse.data.result);
      setOptionsStatus("ready");
    } catch {
      setOptionsStatus("error");
    }
  };

  useEffect(() => {
    let cancelled = false;

    const loadFamilyBom = async () => {
      setFamilyBom(null);
      setNotFound(false);
      setStatus("loading");

      try {
        let familyBomId = location.state?.familyBomId && location.state.familyBomCode === code ? location.state.familyBomId : null;

        if (!familyBomId) {
          const { data } = await api.get("/family-bom");
          if (!data.success || !Array.isArray(data.result)) throw new Error("Resposta inválida ao localizar B.O.M da Família");
          familyBomId = data.result.find((entry) => entry.code === code)?._id;
        }

        if (!familyBomId) {
          if (!cancelled) {
            setNotFound(true);
            setStatus("error");
          }
          return;
        }

        const { data } = await api.get(`/family-bom/${familyBomId}`);
        if (!data.success || !data.result) throw new Error("Resposta inválida ao carregar B.O.M da Família");
        if (!cancelled) {
          setFamilyBom(data.result);
          setStatus("ready");
        }
      } catch (error) {
        if (!cancelled) {
          setNotFound(error.response?.status === 404);
          setStatus("error");
        }
      }
    };

    loadFamilyBom();
    return () => {
      cancelled = true;
    };
  }, [code, location.state]);

  useEffect(() => {
    if (editForm && !editDialogRef.current?.open) editDialogRef.current?.showModal();
  }, [editForm]);

  const openEditDialog = () => {
    rowIdRef.current = Math.max(familyBom.items.length, familyBom.accessories.length, 1);
    setEditForm({
      name: familyBom.name,
      code: familyBom.code,
      desc: familyBom.desc,
      observation: familyBom.observation ?? "",
      device: familyBom.device?._id ?? "",
      deviceLabel: familyBom.device ? `${familyBom.device.code} — ${familyBom.device.name}` : "",
      altDevice: familyBom.altDevice?._id ?? "",
      altDeviceLabel: familyBom.altDevice ? `${familyBom.altDevice.code} — ${familyBom.altDevice.name}` : "",
      chip: familyBom.chip?._id ?? "",
      riskFactor: formatDecimalForInput((familyBom.riskFactor ?? 0) * 100),
      adhesion12Months: formatDecimalForInput((familyBom.adhesion12Months ?? 0) / 100),
      adhesion24Months: formatDecimalForInput((familyBom.adhesion24Months ?? 0) / 100),
      adhesion36Months: formatDecimalForInput((familyBom.adhesion36Months ?? 0) / 100),
      adhesion48Months: formatDecimalForInput((familyBom.adhesion48Months ?? 0) / 100),
      adhesion60Months: formatDecimalForInput((familyBom.adhesion60Months ?? 0) / 100),
      installationCost: formatDecimalForInput((familyBom.installationCost ?? 0) / 100),
      items: familyBom.items.map((row, index) => createItemRow(index, row)),
      accessories: familyBom.accessories.map((row, index) => createAccessoryRow(index, row)),
    });
    setActivationGuideFile(null);
    setAltActivationGuideFile(null);
    setActivationGuidePreview(familyBom.activationGuide || "");
    setAltActivationGuidePreview(familyBom.altActivationGuide || "");
    setRemoveActivationGuide(false);
    setRemoveAltActivationGuide(false);
    if (activationGuideInputRef.current) activationGuideInputRef.current.value = "";
    if (altActivationGuideInputRef.current) altActivationGuideInputRef.current.value = "";
    setEditError("");
    loadOptions();
  };

  const updateEditField = (event) => {
    const { name, value } = event.target;
    setEditForm((current) => ({ ...current, [name]: value }));
    setEditError("");
  };

  const updateRow = (type, id, field, value) => {
    setEditForm((current) => ({
      ...current,
      [type]: current[type].map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    }));
    setEditError("");
  };

  const selectRelatedOption = (type, id, value, options) => {
    const idField = type === "items" ? "item" : "accessory";
    const labelField = type === "items" ? "itemLabel" : "accessoryLabel";
    const option = options.find((entry) => `${entry.code} — ${entry.name}` === value);
    setEditForm((current) => ({
      ...current,
      [type]: current[type].map((row) => (row.id === id ? { ...row, [idField]: option?._id ?? "", [labelField]: value } : row)),
    }));
    setEditError("");
  };

  const selectDeviceOption = (field, value) => {
    const labelField = field === "device" ? "deviceLabel" : "altDeviceLabel";
    const option = availableDevices.find((device) => `${device.code} — ${device.name}` === value);

    setEditForm((current) => ({
      ...current,
      [field]: option?._id ?? "",
      [labelField]: value,
    }));
    setEditError("");
  };

  const addRow = (type) => {
    const row = type === "items" ? createItemRow(rowIdRef.current++) : createAccessoryRow(rowIdRef.current++);
    setEditForm((current) => ({ ...current, [type]: [...current[type], row] }));
  };

  const removeRow = (type, id) => {
    setEditForm((current) => ({
      ...current,
      [type]: type === "items" && current[type].length === 1 ? current[type] : current[type].filter((row) => row.id !== id),
    }));
  };

  const selectGuide = (event, fileSetter, previewSetter, removeSetter) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;

    if (file && !IMAGE_TYPES.includes(file.type)) {
      event.target.value = "";
      setEditError("Selecione uma imagem JPEG, PNG ou WebP.");
      return;
    }
    if (file && file.size > 10 * 1024 * 1024) {
      event.target.value = "";
      setEditError("A imagem deve ter no máximo 10 MB.");
      return;
    }
    fileSetter(file);
    previewSetter(file ? URL.createObjectURL(file) : "");
    removeSetter(false);
    setEditError("");
  };

  useEffect(
    () => () => {
      if (activationGuidePreview.startsWith("blob:")) URL.revokeObjectURL(activationGuidePreview);
    },
    [activationGuidePreview],
  );

  useEffect(
    () => () => {
      if (altActivationGuidePreview.startsWith("blob:")) URL.revokeObjectURL(altActivationGuidePreview);
    },
    [altActivationGuidePreview],
  );

  const handleEditSubmit = async (event) => {
    event.preventDefault();
    const riskFactor = parseRiskFactor(editForm.riskFactor);
    const prices = [
      editForm.adhesion12Months,
      editForm.adhesion24Months,
      editForm.adhesion36Months,
      editForm.adhesion48Months,
      editForm.adhesion60Months,
      editForm.installationCost,
    ].map(parsePriceInCents);
    const invalidItem = editForm.items.find((row) => !row.item || !Number.isFinite(Number(row.amount)) || Number(row.amount) <= 0);
    const invalidAccessory = editForm.accessories.find((row) => !row.accessory || !Number.isFinite(Number(row.amount)) || Number(row.amount) <= 0);

    if (!editForm.device) {
      setEditError("Selecione um dispositivo válido da lista.");
      return;
    }
    if (editForm.altDeviceLabel.trim() && !editForm.altDevice) {
      setEditError("Selecione um dispositivo alternativo válido ou deixe o campo vazio.");
      return;
    }
    if (riskFactor === null || prices.some((value) => value === null)) {
      setEditError("Informe valores válidos, com no máximo duas casas decimais.");
      return;
    }
    if (invalidItem || invalidAccessory) {
      setEditError("Selecione cada item ou acessório e informe uma quantidade maior que zero.");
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
      formData.append("device", editForm.device);
      formData.append("altDevice", editForm.altDevice || "null");
      formData.append("chip", editForm.chip || "null");
      formData.append("riskFactor", riskFactor);
      ["adhesion12Months", "adhesion24Months", "adhesion36Months", "adhesion48Months", "adhesion60Months", "installationCost"].forEach((field, index) =>
        formData.append(field, prices[index]),
      );
      formData.append("items", JSON.stringify(editForm.items.map(({ item, amount, unit }) => ({ item, amount: Number(amount), unit }))));
      formData.append("accessories", JSON.stringify(editForm.accessories.map(({ accessory, amount }) => ({ accessory, amount: Number(amount) }))));
      if (activationGuideFile) formData.append("activationGuide", activationGuideFile);
      else if (removeActivationGuide) formData.append("activationGuide", "null");
      if (altActivationGuideFile) formData.append("altActivationGuide", altActivationGuideFile);
      else if (removeAltActivationGuide) formData.append("altActivationGuide", "null");

      const { data } = await api.patch(`/family-bom/${familyBom._id}`, formData);
      if (!data.success) throw new Error(data.message || "Não foi possível editar o B.O.M da Família");
      const { data: refreshedData } = await api.get(`/family-bom/${familyBom._id}`);
      if (!refreshedData.success || !refreshedData.result) throw new Error("Não foi possível recarregar o B.O.M da Família");

      setFamilyBom(refreshedData.result);
      setSaveMessage("B.O.M da Família atualizado com sucesso.");
      editDialogRef.current?.close();
      if (refreshedData.result.code !== code) {
        navigate(`/bom-familias/${encodeURIComponent(refreshedData.result.code)}`, {
          replace: true,
          state: { familyBomId: refreshedData.result._id, familyBomCode: refreshedData.result.code },
        });
      }
    } catch (error) {
      setEditError(error.response?.data?.message || error.message || "Não foi possível editar o B.O.M da Família.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setDeleteError("");
    setDeleteDependents([]);

    try {
      const { data } = await api.delete(`/family-bom/${familyBom._id}`);
      if (!data.success) throw new Error(data.message || "Não foi possível excluir o B.O.M da Família");
      navigate("/bom-familias", { replace: true, state: { toast: `B.O.M "${familyBom.name}" excluído com sucesso.` } });
    } catch (error) {
      const response = error.response?.data;
      setDeleteDependents(Array.isArray(response?.result) ? response.result : []);
      setDeleteError(response?.message || error.message || "Não foi possível excluir o B.O.M da Família.");
    } finally {
      setIsDeleting(false);
    }
  };

  if (status === "loading") {
    return (
      <main className="family-bom-page">
        <p className="family-bom-message">Carregando B.O.M da Família...</p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="family-bom-page">
        <div className="family-bom-message family-bom-error" role="alert">
          <h1>{notFound ? "B.O.M da Família não encontrado" : "Não foi possível carregar o B.O.M da Família"}</h1>
          <p>{notFound ? `Não existe um B.O.M com o código ${code}.` : "Tente novamente em alguns instantes."}</p>
          <Link className="family-bom-back-link" to="/bom-familias">
            Voltar para B.O.Ms das Famílias
          </Link>
        </div>
      </main>
    );
  }

  const hasMaterialPrices =
    familyBom.device.price !== undefined ||
    familyBom.chip?.price !== undefined ||
    familyBom.accessories.some(({ accessory }) => accessory.price !== undefined) ||
    familyBom.items.some(({ item }) => item.price !== undefined);
  return (
    <main className="family-bom-page">
      <nav className="family-bom-breadcrumb" aria-label="Navegação estrutural">
        <Link className="family-bom-back-link" to="/bom-familias">
          B.O.Ms das Famílias
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{familyBom.name}</span>
      </nav>

      <article className="family-bom-detail-card">
        <header className="family-bom-header">
          <div>
            <p className="family-bom-eyebrow">Detalhes do B.O.M da Família</p>
            <h1>{familyBom.name}</h1>
          </div>
          <div className="family-bom-header-actions">
            <span className="family-bom-code">{familyBom.code}</span>
            {can(ACCESS.write) && (
              <>
                <button type="button" className="family-bom-edit-button" onClick={openEditDialog}>
                  Editar B.O.M
                </button>
                <button
                  type="button"
                  className="family-bom-delete-button"
                  onClick={() => {
                    setDeleteError("");
                    setDeleteDependents([]);
                    deleteDialogRef.current?.showModal();
                  }}>
                  Excluir
                </button>
              </>
            )}
          </div>
        </header>

        <dl className="family-bom-details">
          <div className="family-bom-details-wide">
            <dt>Descrição</dt>
            <dd>{familyBom.desc || "N/A"}</dd>
          </div>
          <div className="family-bom-details-wide">
            <dt>Observação</dt>
            <dd>{familyBom.observation || "N/A"}</dd>
          </div>
          {familyBom.riskFactor !== undefined && (
            <div>
              <dt>Fator de risco</dt>
              <dd>{formatDecimalForInput(familyBom.riskFactor * 100)}%</dd>
            </div>
          )}
          {familyBom.installationCost !== undefined && (
            <div>
              <dt>Custo de instalação</dt>
              <dd>{priceFormatter.format(familyBom.installationCost / 100)}</dd>
            </div>
          )}
          {[12, 24, 36, 48, 60].map(
            (months) =>
              familyBom[`adhesion${months}Months`] !== undefined && (
                <div key={months}>
                  <dt>Adesão {months} meses</dt>
                  <dd>{priceFormatter.format(familyBom[`adhesion${months}Months`] / 100)}</dd>
                </div>
              ),
          )}
        </dl>

        {(familyBom.activationGuide || familyBom.altActivationGuide) && (
          <section className="family-bom-guides" aria-labelledby="family-bom-guides-title">
            <div className="family-bom-section-heading">
              <div>
                <p className="family-bom-eyebrow">Referência de instalação</p>
                <h2 id="family-bom-guides-title">Guias de ativação</h2>
              </div>
            </div>
            <div className="family-bom-guide-grid">
              {familyBom.activationGuide && (
                <figure className="family-bom-guide">
                  <a href={familyBom.activationGuide} target="_blank" rel="noopener noreferrer">
                    <img src={familyBom.activationGuide} width="800" height="600" alt={`Guia de ativação de ${familyBom.device.name}`} loading="lazy" />
                  </a>
                  <figcaption>
                    <span>{familyBom.device.name}</span>
                    <a href={familyBom.activationGuide} target="_blank" rel="noopener noreferrer">
                      Abrir imagem completa
                    </a>
                  </figcaption>
                </figure>
              )}
              {familyBom.altDevice && familyBom.altActivationGuide && (
                <figure className="family-bom-guide">
                  <a href={familyBom.altActivationGuide} target="_blank" rel="noopener noreferrer">
                    <img src={familyBom.altActivationGuide} width="800" height="600" alt={`Guia de ativação de ${familyBom.altDevice.name}`} loading="lazy" />
                  </a>
                  <figcaption>
                    <span>{familyBom.altDevice.name} · Alternativo</span>
                    <a href={familyBom.altActivationGuide} target="_blank" rel="noopener noreferrer">
                      Abrir imagem completa
                    </a>
                  </figcaption>
                </figure>
              )}
            </div>
          </section>
        )}

        <section className="family-bom-composition" aria-labelledby="family-bom-composition-title">
          <div className="family-bom-section-heading">
            <div>
              <p className="family-bom-eyebrow">Lista de materiais</p>
              <h2 id="family-bom-composition-title">Materiais da família</h2>
            </div>
          </div>
          <div className="family-bom-table-wrapper" role="region" aria-labelledby="family-bom-composition-title" tabIndex="0">
            <table className="family-bom-composition-table">
              <thead>
                <tr>
                  <th scope="col">Código</th>
                  <th scope="col">Material</th>
                  <th scope="col">Quantidade</th>
                  <th scope="col">Unidade</th>
                  {hasMaterialPrices && <th scope="col">Preço</th>}
                </tr>
              </thead>
              <tbody>
                {familyBom.chip && (
                  <tr className="family-bom-material-row family-bom-material-chip">
                    <td>
                      <span className="family-bom-small-code">{familyBom.chip.code}</span>
                    </td>
                    <th scope="row">
                      <span className="family-bom-material-label">Chip</span>
                      <Link
                        className="family-bom-item-link"
                        to={`/chips/${encodeURIComponent(familyBom.chip.code)}`}
                        state={{ chipId: familyBom.chip._id, chipCode: familyBom.chip.code }}
                        target="_blank"
                        rel="noopener noreferrer">
                        {familyBom.chip.name}
                      </Link>
                    </th>
                    <td>1</td>
                    <td>un</td>
                    {hasMaterialPrices && <td>{familyBom.chip.price !== undefined ? priceFormatter.format(familyBom.chip.price / 100) : "—"}</td>}
                  </tr>
                )}
                <tr className="family-bom-material-row family-bom-material-device">
                  <td>
                    <span className="family-bom-small-code">{familyBom.device.code}</span>
                  </td>
                  <th scope="row">
                    <span className="family-bom-material-label">Dispositivo principal</span>
                    <Link
                      className="family-bom-item-link"
                      to={`/dispositivos/${encodeURIComponent(familyBom.device.code)}`}
                      state={{ deviceId: familyBom.device._id, deviceCode: familyBom.device.code }}
                      target="_blank"
                      rel="noopener noreferrer">
                      {familyBom.device.name}
                    </Link>
                  </th>
                  <td>1</td>
                  <td>un</td>
                  {hasMaterialPrices && <td>{familyBom.device.price !== undefined ? priceFormatter.format(familyBom.device.price / 100) : "—"}</td>}
                </tr>
                {familyBom.altDevice && (
                  <>
                    <tr className="family-bom-material-alternative">
                      <td colSpan={hasMaterialPrices ? 5 : 4}>
                        <span>Ou</span>
                      </td>
                    </tr>
                    <tr className="family-bom-material-row family-bom-material-device-alt">
                      <td>
                        <span className="family-bom-small-code">{familyBom.altDevice.code}</span>
                      </td>
                      <th scope="row">
                        <span className="family-bom-material-label">Dispositivo alternativo</span>
                        <Link
                          className="family-bom-item-link"
                          to={`/dispositivos/${encodeURIComponent(familyBom.altDevice.code)}`}
                          state={{ deviceId: familyBom.altDevice._id, deviceCode: familyBom.altDevice.code }}
                          target="_blank"
                          rel="noopener noreferrer">
                          {familyBom.altDevice.name}
                        </Link>
                      </th>
                      <td>1</td>
                      <td>un</td>
                      {hasMaterialPrices && <td>—</td>}
                    </tr>
                  </>
                )}
                {familyBom.accessories.map((entry) => (
                  <tr className="family-bom-material-row family-bom-material-accessory" key={entry._id ?? entry.id}>
                    <td>
                      <span className="family-bom-small-code">{entry.accessory.code}</span>
                    </td>
                    <th scope="row">
                      <span className="family-bom-material-label">Acessório</span>
                      <Link
                        className="family-bom-item-link"
                        to={`/acessorios/${encodeURIComponent(entry.accessory.code)}`}
                        state={{ accessoryId: entry.accessory._id, accessoryCode: entry.accessory.code }}
                        target="_blank"
                        rel="noopener noreferrer">
                        {entry.accessory.name}
                      </Link>
                    </th>
                    <td>{entry.amount}</td>
                    <td>un</td>
                    {hasMaterialPrices && (
                      <td>{entry.accessory.price !== undefined ? priceFormatter.format((entry.amount * entry.accessory.price) / 100) : "—"}</td>
                    )}
                  </tr>
                ))}
                {familyBom.items.map((entry) => (
                  <tr className="family-bom-material-row family-bom-material-item" key={entry._id ?? entry.id}>
                    <td>
                      <span className="family-bom-small-code">{entry.item.code}</span>
                    </td>
                    <th scope="row">
                      <span className="family-bom-material-label">Item da família</span>
                      <Link
                        className="family-bom-item-link"
                        to={`/itens/${encodeURIComponent(entry.item.code)}`}
                        state={{ itemId: entry.item._id, itemCode: entry.item.code }}
                        target="_blank"
                        rel="noopener noreferrer">
                        {entry.item.name}
                      </Link>
                    </th>
                    <td>{entry.amount}</td>
                    <td>{entry.unit}</td>
                    {hasMaterialPrices && <td>{entry.item.price !== undefined ? priceFormatter.format((entry.amount * entry.item.price) / 100) : "—"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {familyBom.price !== undefined && (
          <div className="family-bom-composition-total">
            <span>Preço total da família</span>
            <strong>{priceFormatter.format(familyBom.price / 100)}</strong>
          </div>
        )}

        <footer className="family-bom-audit">
          Criado por <strong>{familyBom.createdBy?.name || "N/A"}</strong> em {formatAuditDate(familyBom.createdAt)}
          <span aria-hidden="true"> — </span>
          <span>Atualizado por </span>
          <strong>{familyBom.updatedBy?.name || "N/A"}</strong> em {formatAuditDate(familyBom.updatedAt)}
        </footer>
      </article>

      {can(ACCESS.write) && editForm && (
        <dialog
          className="family-bom-edit-dialog"
          ref={editDialogRef}
          aria-labelledby="family-bom-edit-title"
          onCancel={(event) => {
            if (isSaving) event.preventDefault();
          }}>
          <form onSubmit={handleEditSubmit} aria-labelledby="family-bom-edit-title">
            <header className="family-bom-dialog-header">
              <div>
                <p className="family-bom-eyebrow">Edição de B.O.M da Família</p>
                <h1 id="family-bom-edit-title">Editar {familyBom.name}</h1>
              </div>
              <button
                type="button"
                className="family-bom-dialog-close"
                onClick={() => editDialogRef.current?.close()}
                disabled={isSaving}
                aria-label="Cancelar edição">
                ×
              </button>
            </header>

            <div className="family-bom-edit-fields">
              <fieldset className="family-bom-form-section family-bom-field-wide">
                <legend>Dados da família</legend>
                <div className="family-bom-form-grid">
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-name">Nome</label>
                    <input id="family-bom-name" name="name" value={editForm.name} onChange={updateEditField} required autoFocus />
                  </div>
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-code">Código</label>
                    <input id="family-bom-code" name="code" value={editForm.code} onChange={updateEditField} required />
                  </div>
                  <div className="family-bom-form-field family-bom-field-wide">
                    <label htmlFor="family-bom-description">Descrição</label>
                    <textarea id="family-bom-description" name="desc" value={editForm.desc} onChange={updateEditField} rows={4} required />
                  </div>
                  <div className="family-bom-form-field family-bom-field-wide">
                    <label htmlFor="family-bom-observation">Observação</label>
                    <textarea id="family-bom-observation" name="observation" value={editForm.observation} onChange={updateEditField} rows={3} />
                  </div>
                </div>
              </fieldset>

              <fieldset className="family-bom-form-section family-bom-field-wide">
                <legend>Valores comerciais</legend>
                <div className="family-bom-form-grid">
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-risk">Fator de risco (%)</label>
                    <input id="family-bom-risk" name="riskFactor" inputMode="decimal" value={editForm.riskFactor} onChange={updateEditField} required />
                  </div>
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-installation">Custo de instalação (R$)</label>
                    <input
                      id="family-bom-installation"
                      name="installationCost"
                      inputMode="decimal"
                      value={editForm.installationCost}
                      onChange={updateEditField}
                      required
                    />
                  </div>
                  {[12, 24, 36, 48, 60].map((months) => (
                    <div className="family-bom-form-field" key={months}>
                      <label htmlFor={`family-bom-adhesion-${months}`}>Adesão {months} meses (R$)</label>
                      <input
                        id={`family-bom-adhesion-${months}`}
                        name={`adhesion${months}Months`}
                        inputMode="decimal"
                        value={editForm[`adhesion${months}Months`]}
                        onChange={updateEditField}
                        required
                      />
                    </div>
                  ))}
                </div>
              </fieldset>

              <fieldset className="family-bom-form-section family-bom-field-wide">
                <legend>Guias de ativação</legend>
                <div className="family-bom-guide-fields">
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-activation-guide">Guia de ativação principal</label>
                    <input
                      ref={activationGuideInputRef}
                      id="family-bom-activation-guide"
                      className="family-bom-guide-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => selectGuide(event, setActivationGuideFile, setActivationGuidePreview, setRemoveActivationGuide)}
                    />
                    <label className="family-bom-guide-upload" htmlFor="family-bom-activation-guide">
                      {activationGuidePreview ? "Trocar imagem" : "Selecionar imagem"}
                    </label>
                    <small>JPEG, PNG ou WebP. Tamanho máximo: 10 MB.</small>
                    {activationGuidePreview && (
                      <figure className="family-bom-guide-edit-preview">
                        <img src={activationGuidePreview} alt="Prévia do guia de ativação principal" />
                        <figcaption>
                          <span>{activationGuideFile?.name || "Imagem atual"}</span>
                          <button
                            type="button"
                            className="family-bom-guide-remove"
                            onClick={() => {
                              setActivationGuideFile(null);
                              setActivationGuidePreview("");
                              setRemoveActivationGuide(true);
                              if (activationGuideInputRef.current) activationGuideInputRef.current.value = "";
                            }}>
                            Remover imagem
                          </button>
                        </figcaption>
                      </figure>
                    )}
                  </div>
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-alt-activation-guide">Guia do dispositivo alternativo</label>
                    <input
                      ref={altActivationGuideInputRef}
                      id="family-bom-alt-activation-guide"
                      className="family-bom-guide-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => selectGuide(event, setAltActivationGuideFile, setAltActivationGuidePreview, setRemoveAltActivationGuide)}
                    />
                    <label className="family-bom-guide-upload" htmlFor="family-bom-alt-activation-guide">
                      {altActivationGuidePreview ? "Trocar imagem" : "Selecionar imagem"}
                    </label>
                    <small>JPEG, PNG ou WebP. Tamanho máximo: 10 MB.</small>
                    {altActivationGuidePreview && (
                      <figure className="family-bom-guide-edit-preview">
                        <img src={altActivationGuidePreview} alt="Prévia do guia de ativação alternativo" />
                        <figcaption>
                          <span>{altActivationGuideFile?.name || "Imagem atual"}</span>
                          <button
                            type="button"
                            className="family-bom-guide-remove"
                            onClick={() => {
                              setAltActivationGuideFile(null);
                              setAltActivationGuidePreview("");
                              setRemoveAltActivationGuide(true);
                              if (altActivationGuideInputRef.current) altActivationGuideInputRef.current.value = "";
                            }}>
                            Remover imagem
                          </button>
                        </figcaption>
                      </figure>
                    )}
                  </div>
                </div>
              </fieldset>

              <fieldset className="family-bom-form-section family-bom-field-wide">
                <legend>Dispositivos e chip</legend>
                <div className="family-bom-form-grid">
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-device">Dispositivo</label>
                    <input
                      id="family-bom-device"
                      type="search"
                      list="family-bom-device-options"
                      value={editForm.deviceLabel}
                      onChange={(event) => selectDeviceOption("device", event.target.value)}
                      onClick={(event) => event.currentTarget.showPicker?.()}
                      placeholder="Pesquisar por código ou nome"
                      autoComplete="off"
                      required
                    />
                    <datalist id="family-bom-device-options">
                      {availableDevices.map((device) => (
                        <option value={`${device.code} — ${device.name}`} key={device._id} />
                      ))}
                    </datalist>
                  </div>
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-alt-device">Dispositivo alternativo</label>
                    <input
                      id="family-bom-alt-device"
                      type="search"
                      list="family-bom-alt-device-options"
                      value={editForm.altDeviceLabel}
                      onChange={(event) => selectDeviceOption("altDevice", event.target.value)}
                      onClick={(event) => event.currentTarget.showPicker?.()}
                      placeholder="Pesquisar por código ou nome"
                      autoComplete="off"
                    />
                    <datalist id="family-bom-alt-device-options">
                      {availableDevices.map((device) => (
                        <option value={`${device.code} — ${device.name}`} key={device._id} />
                      ))}
                    </datalist>
                  </div>
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-chip">Chip</label>
                    <select id="family-bom-chip" name="chip" value={editForm.chip} onChange={updateEditField}>
                      <option value="">Nenhum</option>
                      {availableChips.map((chip) => (
                        <option value={chip._id} key={chip._id}>
                          {chip.code} — {chip.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </fieldset>

              <fieldset className="family-bom-form-section family-bom-field-wide">
                <legend>Acessórios</legend>
                {optionsStatus === "error" && (
                  <p className="family-bom-form-error" role="alert">
                    Não foi possível carregar as opções.
                  </p>
                )}
                {editForm.accessories.map((row, index) => (
                  <div className="family-bom-edit-row family-bom-accessory-row" key={row.id}>
                    <div className="family-bom-form-field family-bom-row-main">
                      <label htmlFor={`family-bom-accessory-${row.id}`}>Acessório {index + 1}</label>
                      <input
                        id={`family-bom-accessory-${row.id}`}
                        list={`family-bom-accessory-options-${row.id}`}
                        value={row.accessoryLabel}
                        onChange={(event) => selectRelatedOption("accessories", row.id, event.target.value, availableAccessories)}
                        placeholder="Pesquisar por código ou nome"
                        required
                      />
                      <datalist id={`family-bom-accessory-options-${row.id}`}>
                        {availableAccessories.map((accessory) => (
                          <option value={`${accessory.code} — ${accessory.name}`} key={accessory._id} />
                        ))}
                      </datalist>
                    </div>
                    <div className="family-bom-form-field">
                      <label htmlFor={`family-bom-accessory-amount-${row.id}`}>Quantidade</label>
                      <input
                        id={`family-bom-accessory-amount-${row.id}`}
                        type="number"
                        min="0"
                        step="any"
                        value={row.amount}
                        onChange={(event) => updateRow("accessories", row.id, "amount", event.target.value)}
                        required
                      />
                    </div>
                    <button
                      type="button"
                      className="family-bom-row-remove"
                      onClick={() => removeRow("accessories", row.id)}
                      aria-label={`Remover acessório ${index + 1}`}>
                      ×
                    </button>
                  </div>
                ))}
                <button type="button" className="family-bom-add-row" onClick={() => addRow("accessories")} disabled={optionsStatus !== "ready"}>
                  + Adicionar acessório
                </button>
              </fieldset>

              <fieldset className="family-bom-form-section family-bom-field-wide">
                <legend>Materiais diretos</legend>
                {editForm.items.map((row, index) => (
                  <div className="family-bom-edit-row" key={row.id}>
                    <div className="family-bom-form-field family-bom-row-main">
                      <label htmlFor={`family-bom-item-${row.id}`}>Item {index + 1}</label>
                      <input
                        id={`family-bom-item-${row.id}`}
                        list={`family-bom-item-options-${row.id}`}
                        value={row.itemLabel}
                        onChange={(event) => selectRelatedOption("items", row.id, event.target.value, availableItems)}
                        placeholder="Pesquisar por código ou nome"
                        required
                      />
                      <datalist id={`family-bom-item-options-${row.id}`}>
                        {availableItems.map((item) => (
                          <option value={`${item.code} — ${item.name}`} key={item._id} />
                        ))}
                      </datalist>
                    </div>
                    <div className="family-bom-form-field">
                      <label htmlFor={`family-bom-item-amount-${row.id}`}>Quantidade</label>
                      <input
                        id={`family-bom-item-amount-${row.id}`}
                        type="number"
                        min="0"
                        step="any"
                        value={row.amount}
                        onChange={(event) => updateRow("items", row.id, "amount", event.target.value)}
                        required
                      />
                    </div>
                    <div className="family-bom-form-field">
                      <label htmlFor={`family-bom-item-unit-${row.id}`}>Unidade</label>
                      <select
                        id={`family-bom-item-unit-${row.id}`}
                        value={row.unit}
                        onChange={(event) => updateRow("items", row.id, "unit", event.target.value)}
                        required>
                        {MATERIAL_UNITS.map((unit) => (
                          <option value={unit.value} key={unit.value}>
                            {unit.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      className="family-bom-row-remove"
                      onClick={() => removeRow("items", row.id)}
                      disabled={editForm.items.length === 1}
                      aria-label={`Remover item ${index + 1}`}>
                      ×
                    </button>
                  </div>
                ))}
                <button type="button" className="family-bom-add-row" onClick={() => addRow("items")} disabled={optionsStatus !== "ready"}>
                  + Adicionar item
                </button>
              </fieldset>
            </div>

            {editError && (
              <p className="family-bom-edit-error" role="alert">
                {editError}
              </p>
            )}
            <div className="family-bom-dialog-actions">
              <button
                type="button"
                className="family-bom-button family-bom-button-secondary"
                onClick={() => editDialogRef.current?.close()}
                disabled={isSaving}>
                Cancelar
              </button>
              <button type="submit" className="family-bom-button family-bom-button-primary" disabled={isSaving || optionsStatus !== "ready"}>
                {isSaving ? "Salvando..." : "Salvar alterações"}
              </button>
            </div>
          </form>
        </dialog>
      )}

      {can(ACCESS.write) && (
        <dialog
          className="family-bom-delete-dialog"
          ref={deleteDialogRef}
          aria-labelledby="family-bom-delete-title"
          aria-describedby="family-bom-delete-description"
          onCancel={(event) => {
            if (isDeleting) event.preventDefault();
          }}>
          <div className="family-bom-delete-content">
            <div>
              <p className="family-bom-eyebrow">Ação permanente</p>
              <h1 id="family-bom-delete-title">Excluir B.O.M da Família?</h1>
              <p id="family-bom-delete-description">
                O B.O.M <strong>{familyBom.name}</strong> será excluído permanentemente. Esta ação não pode ser desfeita.
              </p>
            </div>
          </div>
          {deleteError && (
            <div className="family-bom-delete-error" role="alert">
              <p>{deleteError}</p>
              {deleteDependents.length > 0 && (
                <ul>
                  {deleteDependents.map((entry) => (
                    <li key={`${entry.type}-${entry.id}`}>
                      {entry.name} ({entry.type})
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="family-bom-dialog-actions">
            <button type="button" className="family-bom-button family-bom-button-danger" onClick={handleDelete} disabled={isDeleting}>
              {isDeleting ? "Excluindo..." : "Excluir B.O.M"}
            </button>
            <button
              type="button"
              className="family-bom-button family-bom-button-secondary"
              onClick={() => deleteDialogRef.current?.close()}
              disabled={isDeleting}
              autoFocus>
              Cancelar
            </button>
          </div>
        </dialog>
      )}

      {saveMessage && <Toast message={saveMessage} duration={4000} type="success" onClose={() => setSaveMessage("")} />}
    </main>
  );
};

export default FamilyBom;
