import { NavLink } from "react-router-dom";
import whiteLogo from "../assets/logo-branca.png";
import { ACCESS } from "../config/permissions";
import { useAuth } from "../contexts/authContext";
import "./Sidebar.css";

const MAIN_NAV_ITEMS = [
  {
    to: "/",
    label: "Início",
    icon: (
      <svg
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  strokeWidth="1.8"
  strokeLinecap="round"
  strokeLinejoin="round"
  width="20"
  height="20"
  aria-hidden="true"
>
  <path d="m3 10 9-7 9 7" />
  <path d="M5 9v11h14V9" />
  <path d="M9 20v-7h6v7" />
</svg>
    ),
  },
  {
    to: "/combos",
    label: "Combos",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="20" height="20" aria-hidden="true">
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    ),
  },
  {
    to: "/bom-familias",
    label: "B.O.M das Famílias",
    access: ACCESS.bom,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="20" height="20" aria-hidden="true">
        <rect x="3" y="4" width="6" height="5" rx="1" />
        <rect x="15" y="4" width="6" height="5" rx="1" />
        <rect x="15" y="15" width="6" height="5" rx="1" />
        <path d="M9 6.5h6M12 6.5v11h3" />
      </svg>
    ),
  },
  {
    to: "/acessorios",
    label: "Acessórios",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="20" height="20" aria-hidden="true">
        <rect x="3" y="6" width="18" height="10" rx="2" />
        <circle cx="12" cy="11" r="2.8" />
        <path d="M9.5 16 8 20M14.5 16 16 20M6.5 20h11" />
      </svg>
    ),
  },
  {
    to: "/dispositivos",
    label: "Dispositivos",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="20" height="20" aria-hidden="true">
        <rect x="6" y="7" width="15" height="10" rx="2" />
        <path d="M6 8.5H3.5a1 1 0 0 0-1 1v1a1 1 0 0 0 1 1H6" />
      </svg>
    ),
  },
  {
    to: "/chips",
    label: "Chips",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="20" height="20" aria-hidden="true">
        <path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
        <rect x="8.5" y="10" width="7" height="7" rx="1" />
        <path d="M12 10v7M8.5 13.5h7" />
      </svg>
    ),
  },
  {
    to: "/itens",
    label: "Itens",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="20" height="20" aria-hidden="true">
        <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" />
        <path d="M4 7.5 12 12l8-4.5M12 12v9" />
      </svg>
    ),
  },
];

const SECONDARY_NAV_ITEMS = [
  {
    to: "/usuarios",
    label: "Usuários",
    access: ACCESS.adminOnly,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="20" height="20" aria-hidden="true">
        <circle cx="9" cy="8" r="3.5" />
        <path d="M3 19.5c0-3 2.7-5 6-5s6 2 6 5" />
        <circle cx="17" cy="9" r="2.5" />
        <path d="M17.5 14.5c2 .4 3.5 1.8 3.5 4" />
      </svg>
    ),
  },
];

const Sidebar = () => {
  const { can, logout } = useAuth();

  const visibleMainItems = MAIN_NAV_ITEMS.filter((item) => can(item.access));
  const visibleSecondaryItems = SECONDARY_NAV_ITEMS.filter((item) => can(item.access));

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <NavLink to="/" className="sidebar-logo-link" aria-label="Quatenus MyChoice - Início">
          <img src={whiteLogo} alt="Quatenus MyChoice" className="sidebar-logo-img" />
        </NavLink>
      </div>

      <nav className="sidebar-nav" aria-label="Principal">
        <ul className="sidebar-nav-list">
          {visibleMainItems.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} className="sidebar-link">
                <span className="sidebar-icon">{item.icon}</span>
                <span className="sidebar-label">{item.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>

        {visibleSecondaryItems.length > 0 && (
          <>
            <hr className="sidebar-divider" aria-hidden="true" />

            <ul className="sidebar-nav-list">
              {visibleSecondaryItems.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} className="sidebar-link">
                    <span className="sidebar-icon">{item.icon}</span>
                    <span className="sidebar-label">{item.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </>
        )}
      </nav>

      <div className="sidebar-footer">
        <button type="button" className="sidebar-logout-btn" onClick={logout}>
          <span className="sidebar-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="20" height="20" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
          </span>
          <span className="sidebar-label">Logout</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
