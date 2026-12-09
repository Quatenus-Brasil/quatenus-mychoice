import { useRef, useState } from "react";
import { ACCESS } from "../config/permissions";
import { useAuth } from "../contexts/authContext";
import "./DocumentDebugDialog.css";

const formatRawValue = (value) => {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (value === "") return '"" (vazio)';
  if (typeof value === "string") return value;
  return String(value);
};

const matchesFilter = (key, value, query) => {
  if (!query) return true;
  if (String(key).toLowerCase().includes(query)) return true;
  if (value === null || typeof value !== "object") {
    return formatRawValue(value).toLowerCase().includes(query);
  }
  return Object.entries(value).some(([childKey, childValue]) => matchesFilter(childKey, childValue, query));
};

const DebugField = ({ name, value, query }) => {
  const isObject = value !== null && typeof value === "object";

  if (!isObject) {
    return (
      <div className="debug-row">
        <span className="debug-key">{name}</span>
        <span className="debug-val">{formatRawValue(value)}</span>
      </div>
    );
  }

  const entries = Object.entries(value).filter(([childKey, childValue]) => matchesFilter(childKey, childValue, query));

  if (entries.length === 0) {
    return (
      <div className="debug-row">
        <span className="debug-key">{name}</span>
        <span className="debug-val">{Array.isArray(value) ? "[]" : "{}"}</span>
      </div>
    );
  }

  const label = Array.isArray(value) ? `${name} (${value.length})` : `${name} (${Object.keys(value).length})`;

  return (
    <details className="debug-group" open>
      <summary className="debug-group-title">{label}</summary>
      <div className="debug-group-body">
        {entries.map(([childKey, childValue]) => (
          <DebugField
            key={childKey}
            name={Array.isArray(value) ? `[${childKey}]` : childKey}
            value={childValue}
            query={query}
          />
        ))}
      </div>
    </details>
  );
};

const DocumentDebugDialog = ({ data, title = "Documento" }) => {
  const { can } = useAuth();
  const dialogRef = useRef(null);
  const [filter, setFilter] = useState("");
  const [showRawJson, setShowRawJson] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!can(ACCESS.adminOnly) || !data) {
    return null;
  }

  const query = filter.trim().toLowerCase();
  const entries = Object.entries(data).filter(([key, value]) => matchesFilter(key, value, query));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <button type="button" className="debug-trigger" onClick={() => dialogRef.current?.showModal()}>
        Debug
      </button>

      <dialog
        ref={dialogRef}
        className="debug-dialog"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}>
        <div className="debug-header">
          <strong>Debug: {title}</strong>
          <div className="debug-actions">
            <button type="button" onClick={() => setShowRawJson((prev) => !prev)}>
              {showRawJson ? "Ver campos" : "Ver JSON"}
            </button>
            <button type="button" onClick={handleCopy}>
              {copied ? "Copiado!" : "Copiar JSON"}
            </button>
            <button type="button" onClick={() => dialogRef.current?.close()}>
              Fechar
            </button>
          </div>
        </div>

        {!showRawJson && (
          <div className="debug-search-bar">
            <input
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filtrar campo ou valor..."
            />
          </div>
        )}

        <div className="debug-content">
          {showRawJson ? (
            <pre className="debug-json">{JSON.stringify(data, null, 2)}</pre>
          ) : entries.length === 0 ? (
            <p className="debug-empty">Nenhum campo encontrado.</p>
          ) : (
            entries.map(([key, value]) => <DebugField key={key} name={key} value={value} query={query} />)
          )}
        </div>
      </dialog>
    </>
  );
};

export default DocumentDebugDialog;
