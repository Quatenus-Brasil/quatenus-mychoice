import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import SearchInput from "../../components/SearchInput";
import Toast from "../../components/Toast";
import UserForm from "../../components/UserForm";
import { EMPTY_USER_FORM, USER_SECTORS } from "../../config/users";
import api from "../../services/api";
import { matchesSearch } from "../../utils/search";
import "./Users.css";

const Users = () => {
  const createDialogRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState("loading");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sectorFilter, setSectorFilter] = useState("all");
  const [accessFilter, setAccessFilter] = useState("all");
  const [dialogVersion, setDialogVersion] = useState(0);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [toastMessage, setToastMessage] = useState(location.state?.toast ?? "");
  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      const matchesText = matchesSearch(user, searchTerm, ["name", "email", "sector"]);
      const matchesStatus = statusFilter === "all" || user.active === (statusFilter === "active");
      const matchesSector = sectorFilter === "all" || user.sector === sectorFilter;
      const matchesAccess =
        accessFilter === "all" ||
        (accessFilter === "admin" && user.admin) ||
        (accessFilter === "manager" && user.manager) ||
        (accessFilter === "standard" && !user.admin && !user.manager);

      return matchesText && matchesStatus && matchesSector && matchesAccess;
    });
  }, [accessFilter, searchTerm, sectorFilter, statusFilter, users]);

  useEffect(() => {
    let cancelled = false;

    api
      .get("/user")
      .then(({ data }) => {
        if (!data.success || !Array.isArray(data.result)) {
          throw new Error("Resposta inválida ao carregar usuários");
        }
        if (!cancelled) {
          setUsers(data.result);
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

  const openCreateDialog = () => {
    setCreateError("");
    setDialogVersion((current) => current + 1);
    createDialogRef.current?.showModal();
  };

  const closeCreateDialog = () => {
    if (!isCreating) createDialogRef.current?.close();
  };

  const createUser = async (payload) => {
    setIsCreating(true);
    setCreateError("");

    try {
      const { data } = await api.post("/user/create", payload);

      if (!data.success || !data.result) {
        throw new Error(data.message || "Não foi possível criar o usuário");
      }

      setUsers((current) => [...current, data.result]);
      setToastMessage(`Usuário "${data.result.name}" criado com sucesso.`);
      createDialogRef.current?.close();
    } catch (error) {
      setCreateError(error.response?.data?.message || error.message || "Não foi possível criar o usuário.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <main className="users-page">
      <header className="users-header">
        <div>
          <h1>Usuários</h1>
          <p>Gerencie o acesso dos usuários à plataforma.</p>
        </div>
        <button type="button" className="users-button users-button-primary users-create-button" onClick={openCreateDialog}>
          Criar usuário
        </button>
      </header>

      <div className="users-toolbar">
        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          label="Pesquisar usuários por nome, e-mail ou setor"
          placeholder="Pesquise por nome, e-mail ou setor..."
          name="user-search"
          disabled={status !== "ready"}
        />
        <div className="users-filters" aria-label="Filtros de usuários">
          <label className="users-filter" htmlFor="users-status-filter">
            <span>Status</span>
            <select id="users-status-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} disabled={status !== "ready"}>
              <option value="all">Todos</option>
              <option value="active">Ativo</option>
              <option value="inactive">Inativo</option>
            </select>
          </label>

          <label className="users-filter" htmlFor="users-sector-filter">
            <span>Setor</span>
            <select id="users-sector-filter" value={sectorFilter} onChange={(event) => setSectorFilter(event.target.value)} disabled={status !== "ready"}>
              <option value="all">Todos</option>
              {USER_SECTORS.map((sector) => (
                <option key={sector} value={sector}>
                  {sector}
                </option>
              ))}
            </select>
          </label>

          <label className="users-filter" htmlFor="users-access-filter">
            <span>Acesso</span>
            <select id="users-access-filter" value={accessFilter} onChange={(event) => setAccessFilter(event.target.value)} disabled={status !== "ready"}>
              <option value="all">Todos</option>
              <option value="admin">Administrador</option>
              <option value="manager">Gestão</option>
              <option value="standard">Padrão</option>
            </select>
          </label>
        </div>
      </div>

      {status === "loading" && <p className="users-message">Carregando usuários...</p>}
      {status === "error" && (
        <div className="users-message users-error" role="alert">
          <p>Não foi possível carregar os usuários.</p>
        </div>
      )}
      {status === "ready" && (
        <div className="users-table-wrapper" role="region" aria-labelledby="users-table-caption" tabIndex={0}>
          <table className="users-table">
            <caption id="users-table-caption">Lista de usuários cadastrados</caption>
            <thead>
              <tr>
                <th scope="col">Usuário</th>
                <th scope="col">Status</th>
                <th scope="col">Setor</th>
                <th scope="col">Acessos</th>
                <th scope="col">
                  <span className="users-visually-hidden">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.length === 0 ? (
                <tr className="users-empty-row">
                  <td className="users-empty" colSpan={5}>
                    {searchTerm.trim() || statusFilter !== "all" || sectorFilter !== "all" || accessFilter !== "all"
                      ? "Nenhum usuário corresponde aos filtros."
                      : "Nenhum usuário encontrado."}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => (
                  <tr key={user._id}>
                    <th scope="row" className="users-identity">
                      <span>{user.name}</span>
                      <small>{user.email}</small>
                    </th>
                    <td data-label="Status">{user.active ? "Ativo" : "Inativo"}</td>
                    <td data-label="Setor">{user.sector}</td>
                    <td data-label="Acessos">{[user.admin && "Administrador", user.manager && "Gestão"].filter(Boolean).join(", ") || "Padrão"}</td>
                    <td className="users-actions">
                      <Link className="users-details" to={`/usuarios/${encodeURIComponent(user._id)}`} aria-label={`Ver mais sobre ${user.name}`}>
                        Ver mais
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <dialog
        className="users-dialog"
        ref={createDialogRef}
        aria-labelledby="users-create-title"
        onCancel={(event) => {
          if (isCreating) event.preventDefault();
        }}>
        <header className="users-dialog-header">
          <div>
            <p className="users-eyebrow">Novo cadastro</p>
            <h2 id="users-create-title">Criar usuário</h2>
          </div>
          <button type="button" className="users-dialog-close" onClick={closeCreateDialog} disabled={isCreating} aria-label="Cancelar criação">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        <UserForm
          key={dialogVersion}
          initialValues={EMPTY_USER_FORM}
          mode="create"
          isSubmitting={isCreating}
          errorMessage={createError}
          onCancel={closeCreateDialog}
          onSubmit={createUser}
        />
      </dialog>

      {toastMessage && <Toast message={toastMessage} duration={4000} type="success" onClose={() => setToastMessage("")} />}
    </main>
  );
};

export default Users;
