import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Toast from "../../components/Toast";
import SearchInput from "../../components/SearchInput";
import { ACCESS } from "../../config/permissions";
import { useAuth } from "../../contexts/authContext";
import api from "../../services/api";
import { matchesSearch } from "../../utils/search";
import "./FamiliesBom.css";
import "./FamilyBom.css";

const MATERIAL_UNITS = [
  { value: "un", label: "Unidade" },
  { value: "cm", label: "Centímetro" },
  { value: "m", label: "Metro" },
  { value: "kit", label: "Kit" },
  { value: "sv", label: "Serviço" },
];
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const createItemRow = (id) => ({ id, item: "", itemLabel: "", amount: "1", unit: "un" });
const createAccessoryRow = (id) => ({ id, accessory: "", accessoryLabel: "", amount: "1" });
const createInitialForm = () => ({
  name: "",
  code: "",
  desc: "",
  observation: "",
  device: "",
  deviceLabel: "",
  altDevice: "",
  altDeviceLabel: "",
  chip: "",
  riskFactor: "",
  adhesion12Months: "0,00",
  adhesion24Months: "0,00",
  adhesion36Months: "0,00",
  adhesion48Months: "0,00",
  adhesion60Months: "0,00",
  installationCost: "",
  items: [createItemRow(0)],
  accessories: [],
});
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

const uniqueOptions = (items) => {
  const options = new Map();

  items.filter(Boolean).forEach((item) => {
    if (item._id && !options.has(item._id)) options.set(item._id, item);
  });

  return [...options.values()].sort((first, second) => first.name.localeCompare(second.name, "pt-BR"));
};

const FilterGroup = ({ legend, options, selectedIds, onSelect, onSelectAll }) => {
  const groupId = useId();

  return (
    <fieldset className="families-bom-filter-group">
      <legend>{legend}</legend>
      <label className="families-bom-filter-option" htmlFor={`${groupId}-all`}>
        <input id={`${groupId}-all`} type="checkbox" checked={selectedIds.size === 0} onChange={onSelectAll} />
        <span>Todos</span>
      </label>
      {options.map((option, index) => {
        const inputId = `${groupId}-${index}`;

        return (
          <label className="families-bom-filter-option" htmlFor={inputId} key={option._id}>
            <input id={inputId} type="checkbox" checked={selectedIds.has(option._id)} onChange={() => onSelect(option._id)} />
            <span>{option.name}</span>
          </label>
        );
      })}
    </fieldset>
  );
};

const FamiliesBom = () => {
  const { can } = useAuth();
  const [familiesBom, setFamiliesBom] = useState([]);
  const [status, setStatus] = useState("loading");
  const [searchTerm, setSearchTerm] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  const [toastMessage, setToastMessage] = useState(location.state?.toast ?? "");
  const [selectedDeviceIds, setSelectedDeviceIds] = useState(() => new Set());
  const [selectedChipIds, setSelectedChipIds] = useState(() => new Set());
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterPanelId = useId();
  const filterTitleId = useId();
  const createDialogRef = useRef(null);
  const activationGuideInputRef = useRef(null);
  const altActivationGuideInputRef = useRef(null);
  const rowIdRef = useRef(1);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createForm, setCreateForm] = useState(createInitialForm);
  const [optionsStatus, setOptionsStatus] = useState("idle");
  const [availableItems, setAvailableItems] = useState([]);
  const [availableAccessories, setAvailableAccessories] = useState([]);
  const [availableDevices, setAvailableDevices] = useState([]);
  const [availableChips, setAvailableChips] = useState([]);
  const [activationGuideFile, setActivationGuideFile] = useState(null);
  const [altActivationGuideFile, setAltActivationGuideFile] = useState(null);
  const [activationGuidePreview, setActivationGuidePreview] = useState("");
  const [altActivationGuidePreview, setAltActivationGuidePreview] = useState("");
  const deviceOptions = useMemo(() => uniqueOptions(familiesBom.flatMap((familyBom) => [familyBom.device, familyBom.altDevice])), [familiesBom]);
  const chipOptions = useMemo(() => uniqueOptions(familiesBom.map((familyBom) => familyBom.chip)), [familiesBom]);
  const activeFiltersCount = selectedDeviceIds.size + selectedChipIds.size;
  const filteredFamiliesBom = useMemo(
    () =>
      familiesBom.filter((familyBom) => {
        const matchesText = matchesSearch(familyBom, searchTerm, ["code", "name"]);
        const matchesDevice = selectedDeviceIds.size === 0 || selectedDeviceIds.has(familyBom.device?._id) || selectedDeviceIds.has(familyBom.altDevice?._id);
        const matchesChip = selectedChipIds.size === 0 || selectedChipIds.has(familyBom.chip?._id);

        return matchesText && matchesDevice && matchesChip;
      }),
    [familiesBom, searchTerm, selectedDeviceIds, selectedChipIds],
  );

  const toggleSelection = (setter, id) => {
    setter((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const clearFilters = () => {
    setSelectedDeviceIds(new Set());
    setSelectedChipIds(new Set());
  };

  useEffect(() => {
    let cancelled = false;

    api
      .get("/family-bom")
      .then(({ data }) => {
        if (!data.success || !Array.isArray(data.result)) {
          throw new Error("Resposta inválida ao carregar B.O.Ms das Famílias");
        }

        if (!cancelled) {
          setFamiliesBom(data.result);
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

  const openCreateDialog = () => {
    setCreateError("");
    createDialogRef.current?.showModal();
    loadOptions();
  };

  const updateCreateField = (event) => {
    const { name, value } = event.target;
    setCreateForm((current) => ({ ...current, [name]: value }));
    setCreateError("");
  };

  const selectDeviceOption = (field, value) => {
    const labelField = field === "device" ? "deviceLabel" : "altDeviceLabel";
    const option = availableDevices.find((device) => `${device.code} — ${device.name}` === value);
    setCreateForm((current) => ({ ...current, [field]: option?._id ?? "", [labelField]: value }));
    setCreateError("");
  };

  const selectRowOption = (type, id, value, options) => {
    const idField = type === "items" ? "item" : "accessory";
    const labelField = type === "items" ? "itemLabel" : "accessoryLabel";
    const option = options.find((entry) => `${entry.code} — ${entry.name}` === value);
    setCreateForm((current) => ({
      ...current,
      [type]: current[type].map((row) =>
        row.id === id ? { ...row, [idField]: option?._id ?? "", [labelField]: value } : row,
      ),
    }));
    setCreateError("");
  };

  const updateRow = (type, id, field, value) => {
    setCreateForm((current) => ({
      ...current,
      [type]: current[type].map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    }));
    setCreateError("");
  };

  const addRow = (type) => {
    const row = type === "items" ? createItemRow(rowIdRef.current++) : createAccessoryRow(rowIdRef.current++);
    setCreateForm((current) => ({ ...current, [type]: [...current[type], row] }));
  };

  const removeRow = (type, id) => {
    setCreateForm((current) => ({
      ...current,
      [type]:
        type === "items" && current[type].length === 1
          ? current[type]
          : current[type].filter((row) => row.id !== id),
    }));
  };

  const selectGuide = (event, fileSetter, previewSetter) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      event.target.value = "";
      setCreateError("Selecione uma imagem JPEG, PNG ou WebP.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      event.target.value = "";
      setCreateError("A imagem deve ter no máximo 10 MB.");
      return;
    }
    fileSetter(file);
    previewSetter(URL.createObjectURL(file));
    setCreateError("");
  };

  const resetCreateForm = () => {
    rowIdRef.current = 1;
    setCreateForm(createInitialForm());
    setActivationGuideFile(null);
    setAltActivationGuideFile(null);
    setActivationGuidePreview("");
    setAltActivationGuidePreview("");
    if (activationGuideInputRef.current) activationGuideInputRef.current.value = "";
    if (altActivationGuideInputRef.current) altActivationGuideInputRef.current.value = "";
    setCreateError("");
  };

  const handleCreateSubmit = async (event) => {
    event.preventDefault();
    const riskFactor = parseRiskFactor(createForm.riskFactor);
    const prices = [
      createForm.adhesion12Months,
      createForm.adhesion24Months,
      createForm.adhesion36Months,
      createForm.adhesion48Months,
      createForm.adhesion60Months,
      createForm.installationCost,
    ].map(parsePriceInCents);
    const invalidItem = createForm.items.find(
      (row) => !row.item || !Number.isFinite(Number(row.amount)) || Number(row.amount) <= 0,
    );
    const invalidAccessory = createForm.accessories.find(
      (row) => !row.accessory || !Number.isFinite(Number(row.amount)) || Number(row.amount) <= 0,
    );

    if (!createForm.device) {
      setCreateError("Selecione um dispositivo válido da lista.");
      return;
    }
    if (createForm.altDeviceLabel.trim() && !createForm.altDevice) {
      setCreateError("Selecione um dispositivo alternativo válido ou deixe o campo vazio.");
      return;
    }
    if (riskFactor === null || prices.some((value) => value === null)) {
      setCreateError("Informe valores válidos, com no máximo duas casas decimais.");
      return;
    }
    if (invalidItem || invalidAccessory) {
      setCreateError("Selecione cada item ou acessório e informe uma quantidade maior que zero.");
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
      formData.append("device", createForm.device);
      formData.append("altDevice", createForm.altDevice || "null");
      formData.append("chip", createForm.chip || "null");
      formData.append("riskFactor", riskFactor);
      ["adhesion12Months", "adhesion24Months", "adhesion36Months", "adhesion48Months", "adhesion60Months", "installationCost"].forEach(
        (field, index) => formData.append(field, prices[index]),
      );
      formData.append(
        "items",
        JSON.stringify(createForm.items.map(({ item, amount, unit }) => ({ item, amount: Number(amount), unit }))),
      );
      formData.append(
        "accessories",
        JSON.stringify(createForm.accessories.map(({ accessory, amount }) => ({ accessory, amount: Number(amount) }))),
      );
      if (activationGuideFile) formData.append("activationGuide", activationGuideFile);
      if (altActivationGuideFile) formData.append("altActivationGuide", altActivationGuideFile);

      const { data } = await api.post("/family-bom", formData);
      if (!data.success || !data.result) {
        throw new Error(data.message || "Não foi possível criar o B.O.M da Família");
      }

      const { data: listData } = await api.get("/family-bom");
      if (!listData.success || !Array.isArray(listData.result)) {
        throw new Error("Não foi possível atualizar a lista de B.O.Ms das Famílias");
      }

      setFamiliesBom(listData.result);
      setToastMessage(`B.O.M "${data.result.name}" criado com sucesso.`);
      resetCreateForm();
      createDialogRef.current?.close();
    } catch (error) {
      setCreateError(error.response?.data?.message || error.message || "Não foi possível criar o B.O.M da Família.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <main className="families-bom-page">
      <header className="families-bom-header">
        <div>
          <h1>B.O.M das Famílias</h1>
          <p>Todos os B.O.Ms das Famílias</p>
        </div>
        {can(ACCESS.write) && (
          <button type="button" className="families-bom-create-button" onClick={openCreateDialog}>
            Criar B.O.M
          </button>
        )}
      </header>

      <div className="families-bom-toolbar">
        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          label="Pesquisar B.O.Ms das Famílias por código ou nome"
          placeholder="Pesquise por código ou nome..."
          name="family-bom-search"
          disabled={status !== "ready"}
        />
        <button
          className="families-bom-filter-button"
          type="button"
          popovertarget={filterPanelId}
          aria-controls={filterPanelId}
          aria-expanded={isFilterOpen}
          disabled={status !== "ready"}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          Filtros
          <span className="families-bom-filter-count" aria-hidden={activeFiltersCount === 0} data-visible={activeFiltersCount > 0}>
            {activeFiltersCount || 0}
          </span>
        </button>
        <div
          className="families-bom-filter-panel"
          id={filterPanelId}
          popover="auto"
          aria-labelledby={filterTitleId}
          onToggle={(event) => setIsFilterOpen(event.newState === "open")}>
          <header className="families-bom-filter-header">
            <h2 id={filterTitleId}>Filtrar B.O.Ms</h2>
            <button
              type="button"
              className="families-bom-filter-clear"
              onClick={clearFilters}
              disabled={activeFiltersCount === 0}
              aria-hidden={activeFiltersCount === 0}
              tabIndex={activeFiltersCount === 0 ? -1 : undefined}>
              Limpar
            </button>
          </header>

          <div className="families-bom-filter-content">
            <FilterGroup
              legend="Dispositivos (alternativo também)"
              options={deviceOptions}
              selectedIds={selectedDeviceIds}
              onSelect={(id) => toggleSelection(setSelectedDeviceIds, id)}
              onSelectAll={() => setSelectedDeviceIds(new Set())}
            />
            <FilterGroup
              legend="Chips"
              options={chipOptions}
              selectedIds={selectedChipIds}
              onSelect={(id) => toggleSelection(setSelectedChipIds, id)}
              onSelectAll={() => setSelectedChipIds(new Set())}
            />
          </div>

          <footer className="families-bom-filter-footer">
            <button type="button" className="families-bom-filter-done" popovertarget={filterPanelId} popovertargetaction="hide">
              Concluir
            </button>
          </footer>
        </div>
      </div>

      {status === "loading" && <p className="families-bom-message">Carregando B.O.Ms das Famílias...</p>}
      {status === "error" && (
        <p className="families-bom-message families-bom-error" role="alert">
          Não foi possível carregar os B.O.Ms das Famílias.
        </p>
      )}
      {status === "ready" &&
        (filteredFamiliesBom.length === 0 ? (
          <p className="families-bom-empty">
            {searchTerm.trim() || activeFiltersCount > 0
              ? "Nenhum B.O.M da Família corresponde à pesquisa ou aos filtros."
              : "Nenhum B.O.M da Família encontrado."}
          </p>
        ) : (
          <ul className="families-bom-grid" role="list" aria-label="Lista de B.O.Ms das Famílias">
            {filteredFamiliesBom.map((familyBom) => (
              <li className="families-bom-list-item" key={familyBom._id}>
                <article className="families-bom-card">
                  <header className="families-bom-card-header">
                    <span className="families-bom-code">{familyBom.code}</span>
                    <h2>{familyBom.name}</h2>
                  </header>
                  <p className="families-bom-card-description">{familyBom.desc}</p>
                  <footer className="families-bom-card-footer">
                    <Link
                      className="families-bom-details"
                      to={`/bom-familias/${encodeURIComponent(familyBom.code)}`}
                      state={{ familyBomId: familyBom._id, familyBomCode: familyBom.code }}
                      aria-label={`Ver detalhes de ${familyBom.name}`}>
                      Ver detalhes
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
            ))}
          </ul>
        ))}

      {can(ACCESS.write) && (
        <dialog
          className="family-bom-edit-dialog"
          ref={createDialogRef}
          aria-labelledby="family-bom-create-title"
          onCancel={(event) => {
            if (isCreating) event.preventDefault();
          }}>
          <form onSubmit={handleCreateSubmit} aria-labelledby="family-bom-create-title">
            <header className="family-bom-dialog-header">
              <div>
                <p className="family-bom-eyebrow">Novo cadastro</p>
                <h1 id="family-bom-create-title">Criar B.O.M da Família</h1>
              </div>
              <button
                type="button"
                className="family-bom-dialog-close"
                onClick={() => {
                  if (!isCreating) createDialogRef.current?.close();
                }}
                disabled={isCreating}
                aria-label="Cancelar criação">
                ×
              </button>
            </header>

            <div className="family-bom-edit-fields">
              <fieldset className="family-bom-form-section family-bom-field-wide">
                <legend>Dados da família</legend>
                <div className="family-bom-form-grid">
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-create-name">Nome</label>
                    <input id="family-bom-create-name" name="name" value={createForm.name} onChange={updateCreateField} required autoFocus />
                  </div>
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-create-code">Código</label>
                    <input id="family-bom-create-code" name="code" value={createForm.code} onChange={updateCreateField} required />
                  </div>
                  <div className="family-bom-form-field family-bom-field-wide">
                    <label htmlFor="family-bom-create-description">Descrição</label>
                    <textarea id="family-bom-create-description" name="desc" value={createForm.desc} onChange={updateCreateField} rows={4} required />
                  </div>
                  <div className="family-bom-form-field family-bom-field-wide">
                    <label htmlFor="family-bom-create-observation">Observação</label>
                    <textarea id="family-bom-create-observation" name="observation" value={createForm.observation} onChange={updateCreateField} rows={3} />
                  </div>
                </div>
              </fieldset>

              <fieldset className="family-bom-form-section family-bom-field-wide">
                <legend>Valores comerciais</legend>
                <div className="family-bom-form-grid">
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-create-risk">Fator de risco (%)</label>
                    <input id="family-bom-create-risk" name="riskFactor" inputMode="decimal" value={createForm.riskFactor} onChange={updateCreateField} required />
                  </div>
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-create-installation">Custo de instalação (R$)</label>
                    <input id="family-bom-create-installation" name="installationCost" inputMode="decimal" value={createForm.installationCost} onChange={updateCreateField} required />
                  </div>
                  {[12, 24, 36, 48, 60].map((months) => (
                    <div className="family-bom-form-field" key={months}>
                      <label htmlFor={`family-bom-create-adhesion-${months}`}>Adesão {months} meses (R$)</label>
                      <input
                        id={`family-bom-create-adhesion-${months}`}
                        name={`adhesion${months}Months`}
                        inputMode="decimal"
                        value={createForm[`adhesion${months}Months`]}
                        onChange={updateCreateField}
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
                    <label htmlFor="family-bom-create-activation-guide">Guia de ativação principal</label>
                    <input
                      ref={activationGuideInputRef}
                      id="family-bom-create-activation-guide"
                      className="family-bom-guide-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => selectGuide(event, setActivationGuideFile, setActivationGuidePreview)}
                    />
                    <label className="family-bom-guide-upload" htmlFor="family-bom-create-activation-guide">
                      {activationGuidePreview ? "Trocar imagem" : "Selecionar imagem"}
                    </label>
                    <small>JPEG, PNG ou WebP. Tamanho máximo: 10 MB.</small>
                    {activationGuidePreview && (
                      <figure className="family-bom-guide-edit-preview">
                        <img src={activationGuidePreview} alt="Prévia do guia de ativação principal" />
                        <figcaption>
                          <span>{activationGuideFile?.name}</span>
                          <button
                            type="button"
                            className="family-bom-guide-remove"
                            onClick={() => {
                              setActivationGuideFile(null);
                              setActivationGuidePreview("");
                              if (activationGuideInputRef.current) activationGuideInputRef.current.value = "";
                            }}>
                            Remover imagem
                          </button>
                        </figcaption>
                      </figure>
                    )}
                  </div>
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-create-alt-activation-guide">Guia do dispositivo alternativo</label>
                    <input
                      ref={altActivationGuideInputRef}
                      id="family-bom-create-alt-activation-guide"
                      className="family-bom-guide-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => selectGuide(event, setAltActivationGuideFile, setAltActivationGuidePreview)}
                    />
                    <label className="family-bom-guide-upload" htmlFor="family-bom-create-alt-activation-guide">
                      {altActivationGuidePreview ? "Trocar imagem" : "Selecionar imagem"}
                    </label>
                    <small>JPEG, PNG ou WebP. Tamanho máximo: 10 MB.</small>
                    {altActivationGuidePreview && (
                      <figure className="family-bom-guide-edit-preview">
                        <img src={altActivationGuidePreview} alt="Prévia do guia de ativação alternativo" />
                        <figcaption>
                          <span>{altActivationGuideFile?.name}</span>
                          <button
                            type="button"
                            className="family-bom-guide-remove"
                            onClick={() => {
                              setAltActivationGuideFile(null);
                              setAltActivationGuidePreview("");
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
                    <label htmlFor="family-bom-create-device">Dispositivo</label>
                    <input
                      id="family-bom-create-device"
                      type="search"
                      list="family-bom-create-device-options"
                      value={createForm.deviceLabel}
                      onChange={(event) => selectDeviceOption("device", event.target.value)}
                      onClick={(event) => event.currentTarget.showPicker?.()}
                      placeholder="Pesquisar por código ou nome"
                      autoComplete="off"
                      required
                    />
                    <datalist id="family-bom-create-device-options">
                      {availableDevices.map((device) => <option value={`${device.code} — ${device.name}`} key={device._id} />)}
                    </datalist>
                  </div>
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-create-alt-device">Dispositivo alternativo</label>
                    <input
                      id="family-bom-create-alt-device"
                      type="search"
                      list="family-bom-create-alt-device-options"
                      value={createForm.altDeviceLabel}
                      onChange={(event) => selectDeviceOption("altDevice", event.target.value)}
                      onClick={(event) => event.currentTarget.showPicker?.()}
                      placeholder="Pesquisar por código ou nome"
                      autoComplete="off"
                    />
                    <datalist id="family-bom-create-alt-device-options">
                      {availableDevices.map((device) => <option value={`${device.code} — ${device.name}`} key={device._id} />)}
                    </datalist>
                  </div>
                  <div className="family-bom-form-field">
                    <label htmlFor="family-bom-create-chip">Chip</label>
                    <select id="family-bom-create-chip" name="chip" value={createForm.chip} onChange={updateCreateField}>
                      <option value="">Nenhum</option>
                      {availableChips.map((chip) => <option value={chip._id} key={chip._id}>{chip.code} — {chip.name}</option>)}
                    </select>
                  </div>
                </div>
              </fieldset>

              <fieldset className="family-bom-form-section family-bom-field-wide">
                <legend>Acessórios</legend>
                {optionsStatus === "error" && <p className="family-bom-form-error" role="alert">Não foi possível carregar as opções.</p>}
                {createForm.accessories.map((row, index) => (
                  <div className="family-bom-edit-row family-bom-accessory-row" key={row.id}>
                    <div className="family-bom-form-field family-bom-row-main">
                      <label htmlFor={`family-bom-create-accessory-${row.id}`}>Acessório {index + 1}</label>
                      <input
                        id={`family-bom-create-accessory-${row.id}`}
                        list={`family-bom-create-accessory-options-${row.id}`}
                        value={row.accessoryLabel}
                        onChange={(event) => selectRowOption("accessories", row.id, event.target.value, availableAccessories)}
                        placeholder="Pesquisar por código ou nome"
                        required
                      />
                      <datalist id={`family-bom-create-accessory-options-${row.id}`}>
                        {availableAccessories.map((accessory) => <option value={`${accessory.code} — ${accessory.name}`} key={accessory._id} />)}
                      </datalist>
                    </div>
                    <div className="family-bom-form-field">
                      <label htmlFor={`family-bom-create-accessory-amount-${row.id}`}>Quantidade</label>
                      <input id={`family-bom-create-accessory-amount-${row.id}`} type="number" min="1" step="1" value={row.amount} onChange={(event) => updateRow("accessories", row.id, "amount", event.target.value)} required />
                    </div>
                    <button type="button" className="family-bom-row-remove" onClick={() => removeRow("accessories", row.id)} aria-label={`Remover acessório ${index + 1}`}>×</button>
                  </div>
                ))}
                <button type="button" className="family-bom-add-row" onClick={() => addRow("accessories")} disabled={optionsStatus !== "ready"}>+ Adicionar acessório</button>
              </fieldset>

              <fieldset className="family-bom-form-section family-bom-field-wide">
                <legend>Materiais diretos</legend>
                {createForm.items.map((row, index) => (
                  <div className="family-bom-edit-row" key={row.id}>
                    <div className="family-bom-form-field family-bom-row-main">
                      <label htmlFor={`family-bom-create-item-${row.id}`}>Item {index + 1}</label>
                      <input
                        id={`family-bom-create-item-${row.id}`}
                        list={`family-bom-create-item-options-${row.id}`}
                        value={row.itemLabel}
                        onChange={(event) => selectRowOption("items", row.id, event.target.value, availableItems)}
                        placeholder="Pesquisar por código ou nome"
                        required
                      />
                      <datalist id={`family-bom-create-item-options-${row.id}`}>
                        {availableItems.map((item) => <option value={`${item.code} — ${item.name}`} key={item._id} />)}
                      </datalist>
                    </div>
                    <div className="family-bom-form-field">
                      <label htmlFor={`family-bom-create-item-amount-${row.id}`}>Quantidade</label>
                      <input id={`family-bom-create-item-amount-${row.id}`} type="number" min="0" step="any" value={row.amount} onChange={(event) => updateRow("items", row.id, "amount", event.target.value)} required />
                    </div>
                    <div className="family-bom-form-field">
                      <label htmlFor={`family-bom-create-item-unit-${row.id}`}>Unidade</label>
                      <select id={`family-bom-create-item-unit-${row.id}`} value={row.unit} onChange={(event) => updateRow("items", row.id, "unit", event.target.value)} required>
                        {MATERIAL_UNITS.map((unit) => <option value={unit.value} key={unit.value}>{unit.label}</option>)}
                      </select>
                    </div>
                    <button type="button" className="family-bom-row-remove" onClick={() => removeRow("items", row.id)} disabled={createForm.items.length === 1} aria-label={`Remover item ${index + 1}`}>×</button>
                  </div>
                ))}
                <button type="button" className="family-bom-add-row" onClick={() => addRow("items")} disabled={optionsStatus !== "ready"}>+ Adicionar item</button>
              </fieldset>
            </div>

            {createError && <p className="family-bom-edit-error" role="alert">{createError}</p>}
            <div className="family-bom-dialog-actions">
              <button type="button" className="family-bom-button family-bom-button-secondary" onClick={() => { if (!isCreating) createDialogRef.current?.close(); }} disabled={isCreating}>Cancelar</button>
              <button type="submit" className="family-bom-button family-bom-button-primary" disabled={isCreating || optionsStatus !== "ready"}>{isCreating ? "Criando..." : "Criar B.O.M"}</button>
            </div>
          </form>
        </dialog>
      )}
      {toastMessage && <Toast message={toastMessage} duration={4000} type="success" onClose={() => setToastMessage("")} />}
    </main>
  );
};

export default FamiliesBom;
