import { useId } from "react";
import "./SearchInput.css";

const SearchInput = ({ value, onChange, label = "Pesquisar", placeholder = "Pesquisar...", name = "search", disabled = false }) => {
  const inputId = useId();

  return (
    <search className="search-input">
      <label className="search-input-label" htmlFor={inputId}>
        {label}
      </label>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m16 16 4 4" />
      </svg>
      <input
        id={inputId}
        type="search"
        name={name}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck="false"
        enterKeyHint="search"
        disabled={disabled}
      />
    </search>
  );
};

export default SearchInput;
