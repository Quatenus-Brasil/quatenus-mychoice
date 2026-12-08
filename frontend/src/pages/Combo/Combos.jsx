import { useEffect, useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SearchInput from "../../components/SearchInput";
import api from "../../services/api";
import { matchesSearch } from "../../utils/search";
import NoImage from "../../assets/noimageavailable.webp";
import "./Combos.css";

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
  const [combos, setCombos] = useState([]);
  const [status, setStatus] = useState("loading");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedAccessoryIds, setSelectedAccessoryIds] = useState(() => new Set());
  const [selectedChipIds, setSelectedChipIds] = useState(() => new Set());
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterPanelId = useId();
  const filterTitleId = useId();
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
          popovertarget={filterPanelId}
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
            <button type="button" className="combos-filter-done" popovertarget={filterPanelId} popovertargetaction="hide">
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
    </main>
  );
};

export default Combos;
