import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Toast from "../../components/Toast";
import SearchInput from "../../components/SearchInput";
import { ACCESS } from "../../config/permissions";
import { useAuth } from "../../contexts/authContext";
import api from "../../services/api";
import { matchesSearch } from "../../utils/search";
import NoImage from "../../assets/noimageavailable.webp";
import "./Combos.css";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const IMAGE_FIELDS = ["banner", "canva", "additionalInfo"];
const createLinkRow = (id) => ({ id, label: "", url: "" });
const createAccessoryRow = (id) => ({ id, accessory: "", label: "" });
const createProductRow = (id) => ({ id, closure: "", activationGuide: "", accessories: [] });
const createInitialForm = () => ({
  baseFamily: "",
  baseFamilyLabel: "",
  usefulLinks: [],
  products: [createProductRow(0)],
});
const parsePriceInCents = (value) => {
  const normalizedValue = value.trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(normalizedValue)) return null;

  const parsedValue = Number(normalizedValue.replace(",", "."));
  return Number.isFinite(parsedValue) ? Math.round(parsedValue * 100) : null;
};

const uniqueOptions = (items) => {
  const options = new Map();

  items.filter(Boolean).forEach((item) => {
    if (item._id && !options.has(item._id)) options.set(item._id, item);
  });

  return [...options.values()].sort((first, second) => first.name.localeCompare(second.name, "pt-BR"));
};

const getBaseAccessories = (combo) =>
  combo.baseFamily?.accessories?.map((entry) => entry.accessory).filter(Boolean) ?? [];

const getProductAccessories = (combo) => combo.products?.flatMap((product) => product.accessories ?? []) ?? [];

const getComboAccessories = (combo) => [...getBaseAccessories(combo), ...getProductAccessories(combo)];

const getProductNames = (combo) =>
  combo.products?.map((product) =>
    [combo.baseFamily?.name, ...(product.accessories ?? []).map((accessory) => accessory.name)].filter(Boolean).join(" "),
  ) ?? [];

const FilterGroup = ({ legend, options, selectedIds, onSelect, onSelectAll }) => {
  const groupId = useId();

  return (
    <fieldset className="combos-filter-group">
      <legend>{legend}</legend>
      <label className="combos-filter-option" htmlFor={`${groupId}-all`}>
        <input id={`${groupId}-all`} type="checkbox" checked={selectedIds.size === 0} onChange={onSelectAll} />
        <span>Todos</span>
      </label>
      {options.map((option, index) => {
        const inputId = `${groupId}-${index}`;

        return (
          <label className="combos-filter-option" htmlFor={inputId} key={option._id}>
            <input id={inputId} type="checkbox" checked={selectedIds.has(option._id)} onChange={() => onSelect(option._id)} />
            <span>{option.name}</span>
          </label>
        );
      })}
    </fieldset>
  );
};

const Combos = () => {
  const { can } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [combos, setCombos] = useState([]);
  const [status, setStatus] = useState("loading");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedAccessoryIds, setSelectedAccessoryIds] = useState(() => new Set());
  const [selectedChipIds, setSelectedChipIds] = useState(() => new Set());
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterPanelId = useId();
  const filterTitleId = useId();
  const createDialogRef = useRef(null);
  const rowIdRef = useRef(1);
  const fileInputRefs = useRef({});
  const imagePreviewsRef = useRef({});
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [toastMessage, setToastMessage] = useState(location.state?.toast ?? "");
  const [optionsStatus, setOptionsStatus] = useState("idle");
  const [availableFamilies, setAvailableFamilies] = useState([]);
  const [availableAccessories, setAvailableAccessories] = useState([]);
  const [createForm, setCreateForm] = useState(createInitialForm);
  const [imageFiles, setImageFiles] = useState({});
  const [imagePreviews, setImagePreviews] = useState({});
  const accessoryOptions = useMemo(() => uniqueOptions(combos.flatMap(getComboAccessories)), [combos]);
  const chipOptions = useMemo(() => uniqueOptions(combos.map((combo) => combo.baseFamily?.chip)), [combos]);
  const activeFiltersCount = selectedAccessoryIds.size + selectedChipIds.size;
  const filteredCombos = useMemo(
    () =>
      combos.filter((combo) => {
        const matchesText = matchesSearch(
          {
            code: combo.baseFamily?.code,
            names: [combo.baseFamily?.name, ...getProductNames(combo)].filter(Boolean).join(" "),
          },
          searchTerm,
          ["code", "names"],
        );
        const comboAccessoryIds = new Set(getComboAccessories(combo).map((accessory) => accessory._id));
        const matchesAccessories =
          selectedAccessoryIds.size === 0 ||
          [...selectedAccessoryIds].some((accessoryId) => comboAccessoryIds.has(accessoryId));
        const matchesChips = selectedChipIds.size === 0 || selectedChipIds.has(combo.baseFamily?.chip?._id);

        return matchesText && matchesAccessories && matchesChips;
      }),
    [combos, searchTerm, selectedAccessoryIds, selectedChipIds],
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

  useEffect(() => {
    if (!location.state?.toast) return;
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    imagePreviewsRef.current = imagePreviews;
  }, [imagePreviews]);

  useEffect(
    () => () => {
      Object.values(imagePreviewsRef.current).forEach((preview) => {
        if (preview) URL.revokeObjectURL(preview);
      });
    },
    [],
  );

  const loadOptions = async () => {
    if (optionsStatus === "loading" || optionsStatus === "ready") return;

    setOptionsStatus("loading");

    try {
      const [familiesResponse, accessoriesResponse] = await Promise.all([api.get("/family-bom"), api.get("/accessory")]);
      const responses = [familiesResponse, accessoriesResponse];
      if (responses.some(({ data }) => !data.success || !Array.isArray(data.result))) {
        throw new Error("Resposta inválida ao carregar opções");
      }

      setAvailableFamilies(familiesResponse.data.result);
      setAvailableAccessories(accessoriesResponse.data.result);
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

  const closeCreateDialog = () => {
    if (!isCreating) createDialogRef.current?.close();
  };

  const clearCreateError = () => setCreateError("");

  const selectFamily = (value) => {
    const family = availableFamilies.find((entry) => `${entry.code} — ${entry.name}` === value);
    setCreateForm((current) => ({
      ...current,
      baseFamily: family?._id ?? "",
      baseFamilyLabel: value,
    }));
    clearCreateError();
  };

  const addUsefulLink = () => {
    setCreateForm((current) => ({
      ...current,
      usefulLinks: [...current.usefulLinks, createLinkRow(rowIdRef.current++)],
    }));
    clearCreateError();
  };

  const updateUsefulLink = (id, field, value) => {
    setCreateForm((current) => ({
      ...current,
      usefulLinks: current.usefulLinks.map((link) => (link.id === id ? { ...link, [field]: value } : link)),
    }));
    clearCreateError();
  };

  const removeUsefulLink = (id) => {
    setCreateForm((current) => ({
      ...current,
      usefulLinks: current.usefulLinks.filter((link) => link.id !== id),
    }));
    clearCreateError();
  };

  const addProduct = () => {
    setCreateForm((current) => ({
      ...current,
      products: [...current.products, createProductRow(rowIdRef.current++)],
    }));
    clearCreateError();
  };

  const updateProduct = (id, field, value) => {
    setCreateForm((current) => ({
      ...current,
      products: current.products.map((product) => (product.id === id ? { ...product, [field]: value } : product)),
    }));
    clearCreateError();
  };

  const removeProduct = (id) => {
    setCreateForm((current) => ({
      ...current,
      products:
        current.products.length > 1
          ? current.products.filter((product) => product.id !== id)
          : current.products,
    }));
    clearCreateError();
  };

  const addProductAccessory = (productId) => {
    setCreateForm((current) => ({
      ...current,
      products: current.products.map((product) =>
        product.id === productId
          ? { ...product, accessories: [...product.accessories, createAccessoryRow(rowIdRef.current++)] }
          : product,
      ),
    }));
    clearCreateError();
  };

  const selectProductAccessory = (productId, rowId, value) => {
    const accessory = availableAccessories.find((entry) => `${entry.code} — ${entry.name}` === value);
    setCreateForm((current) => ({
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
    clearCreateError();
  };

  const removeProductAccessory = (productId, rowId) => {
    setCreateForm((current) => ({
      ...current,
      products: current.products.map((product) =>
        product.id === productId
          ? { ...product, accessories: product.accessories.filter((row) => row.id !== rowId) }
          : product,
      ),
    }));
    clearCreateError();
  };

  const getProductPreview = (product) => {
    const familyName = availableFamilies.find((family) => family._id === createForm.baseFamily)?.name;
    const accessoryNames = product.accessories
      .map((row) => availableAccessories.find((accessory) => accessory._id === row.accessory)?.name)
      .filter(Boolean);
    return [familyName, ...accessoryNames].filter(Boolean).join(" ");
  };

  const selectImage = (field, event) => {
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

    if (imagePreviews[field]) URL.revokeObjectURL(imagePreviews[field]);
    setImageFiles((current) => ({ ...current, [field]: file }));
    setImagePreviews((current) => ({ ...current, [field]: URL.createObjectURL(file) }));
    clearCreateError();
  };

  const removeImage = (field) => {
    if (imagePreviews[field]) URL.revokeObjectURL(imagePreviews[field]);
    setImageFiles((current) => ({ ...current, [field]: null }));
    setImagePreviews((current) => ({ ...current, [field]: "" }));
    if (fileInputRefs.current[field]) fileInputRefs.current[field].value = "";
    clearCreateError();
  };

  const resetCreateForm = () => {
    rowIdRef.current = 1;
    Object.values(imagePreviews).forEach((preview) => {
      if (preview) URL.revokeObjectURL(preview);
    });
    setCreateForm(createInitialForm());
    setImageFiles({});
    setImagePreviews({});
    IMAGE_FIELDS.forEach((field) => {
      if (fileInputRefs.current[field]) fileInputRefs.current[field].value = "";
    });
    setCreateError("");
  };

  const handleCreateSubmit = async (event) => {
    event.preventDefault();

    if (!createForm.baseFamily) {
      setCreateError("Selecione uma família base válida da lista.");
      return;
    }

    const invalidAccessory = createForm.products.some((product) =>
      product.accessories.some((row) => !row.accessory),
    );
    if (invalidAccessory) {
      setCreateError("Selecione cada acessório de uma opção válida ou remova a linha.");
      return;
    }

    const duplicateAccessory = createForm.products.some((product) => {
      const ids = product.accessories.map((row) => row.accessory);
      return new Set(ids).size !== ids.length;
    });
    if (duplicateAccessory) {
      setCreateError("Remova acessórios duplicados dentro de um mesmo produto.");
      return;
    }

    const parsedProducts = createForm.products.map((product) => ({
      ...product,
      parsedClosure: parsePriceInCents(product.closure),
    }));
    if (parsedProducts.some((product) => product.parsedClosure === null)) {
      setCreateError("Informe valores de fecho válidos, com no máximo duas casas decimais.");
      return;
    }

    setIsCreating(true);
    setCreateError("");

    try {
      const formData = new FormData();
      formData.append("baseFamily", createForm.baseFamily);
      formData.append(
        "usefulLinks",
        JSON.stringify(
          createForm.usefulLinks.map(({ label, url }) => ({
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
      });

      const { data } = await api.post("/combo", formData);
      if (!data.success || !data.result) {
        throw new Error(data.message || "Não foi possível criar o combo");
      }

      const { data: listData } = await api.get("/combo");
      if (!listData.success || !Array.isArray(listData.result)) {
        throw new Error("Não foi possível atualizar a lista de combos");
      }

      setCombos(listData.result);
      setToastMessage(`Combo "${data.result.baseFamily?.name || availableFamilies.find((family) => family._id === createForm.baseFamily)?.name}" criado com sucesso.`);
      resetCreateForm();
      createDialogRef.current?.close();
    } catch (error) {
      setCreateError(error.response?.data?.message || error.message || "Não foi possível criar o combo.");
    } finally {
      setIsCreating(false);
    }
  };

  const toggleSelection = (setter, id) => {
    setter((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const clearFilters = () => {
    setSelectedAccessoryIds(new Set());
    setSelectedChipIds(new Set());
  };

  return (
    <main className="combos-page">
      <header className="combos-header">
        <div>
          <h1>Combos</h1>
          <p>Todos os combos</p>
        </div>
        {can(ACCESS.write) && (
          <button type="button" className="combos-create-button" onClick={openCreateDialog}>
            Criar combo
          </button>
        )}
      </header>

      <div className="combos-toolbar">
        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          label="Pesquisar combos por código, combo ou produto"
          placeholder="Pesquise por código, combo ou produto..."
          name="combo-search"
          disabled={status !== "ready"}
        />
        <button
          className="combos-filter-button"
          type="button"
          popoverTarget={filterPanelId}
          aria-controls={filterPanelId}
          aria-expanded={isFilterOpen}
          disabled={status !== "ready"}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          Filtros
          <span className="combos-filter-count" aria-hidden={activeFiltersCount === 0} data-visible={activeFiltersCount > 0}>
            {activeFiltersCount || 0}
          </span>
        </button>
        <div
          className="combos-filter-panel"
          id={filterPanelId}
          popover="auto"
          aria-labelledby={filterTitleId}
          onToggle={(event) => setIsFilterOpen(event.newState === "open")}>
          <header className="combos-filter-header">
            <h2 id={filterTitleId}>Filtrar combos</h2>
            <button
              type="button"
              className="combos-filter-clear"
              onClick={clearFilters}
              disabled={activeFiltersCount === 0}
              aria-hidden={activeFiltersCount === 0}
              tabIndex={activeFiltersCount === 0 ? -1 : undefined}>
              Limpar
            </button>
          </header>
          <div className="combos-filter-content">
            <FilterGroup
              legend="Acessórios"
              options={accessoryOptions}
              selectedIds={selectedAccessoryIds}
              onSelect={(id) => toggleSelection(setSelectedAccessoryIds, id)}
              onSelectAll={() => setSelectedAccessoryIds(new Set())}
            />
            <FilterGroup
              legend="Chips"
              options={chipOptions}
              selectedIds={selectedChipIds}
              onSelect={(id) => toggleSelection(setSelectedChipIds, id)}
              onSelectAll={() => setSelectedChipIds(new Set())}
            />
          </div>
          <footer className="combos-filter-footer">
            <button type="button" className="combos-filter-done" popoverTarget={filterPanelId} popoverTargetAction="hide">
              Concluir
            </button>
          </footer>
        </div>
      </div>

      {status === "loading" && <p className="combos-message">Carregando combos...</p>}
      {status === "error" && (
        <p className="combos-message combos-error" role="alert">
          Não foi possível carregar os combos.
        </p>
      )}
      {status === "ready" &&
        (filteredCombos.length === 0 ? (
          <p className="combos-empty">
            {searchTerm.trim() || activeFiltersCount > 0
              ? "Nenhum combo corresponde à pesquisa ou aos filtros."
              : "Nenhum combo encontrado."}
          </p>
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
      {can(ACCESS.write) && (
        <dialog
          className="combos-create-dialog"
          ref={createDialogRef}
          aria-labelledby="combos-create-title"
          onCancel={(event) => {
            if (isCreating) event.preventDefault();
          }}>
          <form onSubmit={handleCreateSubmit} aria-labelledby="combos-create-title">
            <header className="combos-dialog-header">
              <div>
                <p className="combos-eyebrow">Novo cadastro</p>
                <h1 id="combos-create-title">Criar combo</h1>
              </div>
              <button
                type="button"
                className="combos-dialog-close"
                onClick={closeCreateDialog}
                disabled={isCreating}
                aria-label="Cancelar criação">
                ×
              </button>
            </header>

            <div className="combos-create-fields">
              {optionsStatus === "loading" && <p className="combos-create-loading">Carregando opções...</p>}
              {optionsStatus === "error" && (
                <p className="combos-create-error" role="alert">
                  Não foi possível carregar famílias e acessórios.
                </p>
              )}

              <fieldset className="combos-form-section">
                <legend>Família base</legend>
                <div className="combos-form-field">
                  <label htmlFor="combo-create-family">Família</label>
                  <input
                    id="combo-create-family"
                    type="search"
                    list="combo-create-family-options"
                    value={createForm.baseFamilyLabel}
                    onChange={(event) => selectFamily(event.target.value)}
                    onClick={(event) => event.currentTarget.showPicker?.()}
                    placeholder="Pesquisar por código ou nome"
                    autoComplete="off"
                    required
                    autoFocus
                    disabled={optionsStatus !== "ready"}
                  />
                  <datalist id="combo-create-family-options">
                    {availableFamilies.map((family) => (
                      <option value={`${family.code} — ${family.name}`} key={family._id} />
                    ))}
                  </datalist>
                </div>
              </fieldset>

              <fieldset className="combos-form-section">
                <legend>Links úteis</legend>
                <div className="combos-create-rows">
                  {createForm.usefulLinks.map((link, index) => (
                    <div className="combos-link-row" key={link.id}>
                      <div className="combos-form-field">
                        <label htmlFor={`combo-create-link-label-${link.id}`}>Rótulo {index + 1}</label>
                        <input
                          id={`combo-create-link-label-${link.id}`}
                          value={link.label}
                          onChange={(event) => updateUsefulLink(link.id, "label", event.target.value)}
                          required
                        />
                      </div>
                      <div className="combos-form-field">
                        <label htmlFor={`combo-create-link-url-${link.id}`}>URL {index + 1}</label>
                        <input
                          id={`combo-create-link-url-${link.id}`}
                          type="url"
                          value={link.url}
                          onChange={(event) => updateUsefulLink(link.id, "url", event.target.value)}
                          placeholder="https://..."
                          required
                        />
                      </div>
                      <button
                        type="button"
                        className="combos-row-remove"
                        onClick={() => removeUsefulLink(link.id)}
                        aria-label={`Remover link ${index + 1}`}>
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" className="combos-add-row" onClick={addUsefulLink}>
                  + Adicionar link
                </button>
              </fieldset>

              <fieldset className="combos-form-section">
                <legend>Produtos</legend>
                <div className="combos-product-list">
                  {createForm.products.map((product, productIndex) => (
                    <section className="combos-product-create-card" key={product.id} aria-labelledby={`combo-product-title-${product.id}`}>
                      <header>
                        <div>
                          <p className="combos-eyebrow">Produto {productIndex + 1}</p>
                          <h2 id={`combo-product-title-${product.id}`}>{getProductPreview(product) || "Selecione a família e os acessórios"}</h2>
                        </div>
                        <button
                          type="button"
                          className="combos-row-remove"
                          onClick={() => removeProduct(product.id)}
                          disabled={createForm.products.length === 1}
                          aria-label={`Remover produto ${productIndex + 1}`}>
                          ×
                        </button>
                      </header>

                      <div className="combos-form-field">
                        <label htmlFor={`combo-create-closure-${product.id}`}>Fecho (R$)</label>
                        <input
                          id={`combo-create-closure-${product.id}`}
                          inputMode="decimal"
                          value={product.closure}
                          onChange={(event) => updateProduct(product.id, "closure", event.target.value)}
                          placeholder="0,00"
                          required
                        />
                      </div>

                      <div className="combos-form-field">
                        <label htmlFor={`combo-create-guide-${product.id}`}>Guia de ativação</label>
                        <input
                          id={`combo-create-guide-${product.id}`}
                          type="url"
                          value={product.activationGuide}
                          onChange={(event) => updateProduct(product.id, "activationGuide", event.target.value)}
                          placeholder="https://..."
                          autoComplete="url"
                        />
                      </div>

                      <div className="combos-product-accessories">
                        <h3>Acessórios do produto</h3>
                        {product.accessories.map((row, accessoryIndex) => (
                          <div className="combos-accessory-row" key={row.id}>
                            <div className="combos-form-field">
                              <label htmlFor={`combo-create-accessory-${row.id}`}>Acessório {accessoryIndex + 1}</label>
                              <input
                                id={`combo-create-accessory-${row.id}`}
                                type="search"
                                list={`combo-create-accessory-options-${row.id}`}
                                value={row.label}
                                onChange={(event) => selectProductAccessory(product.id, row.id, event.target.value)}
                                onClick={(event) => event.currentTarget.showPicker?.()}
                                placeholder="Pesquisar por código ou nome"
                                autoComplete="off"
                                required
                              />
                              <datalist id={`combo-create-accessory-options-${row.id}`}>
                                {availableAccessories.map((accessory) => (
                                  <option value={`${accessory.code} — ${accessory.name}`} key={accessory._id} />
                                ))}
                              </datalist>
                            </div>
                            <button
                              type="button"
                              className="combos-row-remove"
                              onClick={() => removeProductAccessory(product.id, row.id)}
                              aria-label={`Remover acessório ${accessoryIndex + 1} do produto ${productIndex + 1}`}>
                              ×
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          className="combos-add-row"
                          onClick={() => addProductAccessory(product.id)}
                          disabled={optionsStatus !== "ready"}>
                          + Adicionar acessório
                        </button>
                      </div>
                    </section>
                  ))}
                </div>
                <button type="button" className="combos-add-row" onClick={addProduct}>
                  + Adicionar produto
                </button>
              </fieldset>

              <fieldset className="combos-form-section">
                <legend>Imagens</legend>
                <div className="combos-images-grid">
                  {[
                    ["banner", "Banner"],
                    ["canva", "Canva"],
                    ["additionalInfo", "Informações adicionais"],
                  ].map(([field, label]) => (
                    <div className="combos-image-field" key={field}>
                      <label htmlFor={`combo-create-${field}`}>{label}</label>
                      <input
                        ref={(element) => {
                          fileInputRefs.current[field] = element;
                        }}
                        className="combos-image-input"
                        id={`combo-create-${field}`}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => selectImage(field, event)}
                      />
                      <label className="combos-image-upload" htmlFor={`combo-create-${field}`}>
                        {imageFiles[field] ? "Trocar imagem" : "Selecionar imagem"}
                      </label>
                      <small>JPEG, PNG ou WebP. Máximo: 10 MB.</small>
                      {imagePreviews[field] && (
                        <figure className="combos-image-preview">
                          <img src={imagePreviews[field]} alt={`Prévia de ${label}`} />
                          <figcaption>
                            <span>{imageFiles[field]?.name}</span>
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

            {createError && <p className="combos-create-error" role="alert">{createError}</p>}
            <div className="combos-dialog-actions">
              <button
                type="button"
                className="combos-button combos-button-secondary"
                onClick={closeCreateDialog}
                disabled={isCreating}>
                Cancelar
              </button>
              <button
                type="submit"
                className="combos-button combos-button-primary"
                disabled={isCreating || optionsStatus !== "ready"}>
                {isCreating ? "Criando..." : "Criar combo"}
              </button>
            </div>
          </form>
        </dialog>
      )}
      {toastMessage && <Toast message={toastMessage} duration={4000} type="success" onClose={() => setToastMessage("")} />}
    </main>
  );
};

export default Combos;
