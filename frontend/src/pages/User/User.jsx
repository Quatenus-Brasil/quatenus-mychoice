import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Toast from "../../components/Toast";
import UserForm from "../../components/UserForm";
import { useAuth } from "../../contexts/authContext";
import api from "../../services/api";
import "./Users.css";
import "./User.css";

const UserContent = ({ id }) => {
  const { user: authenticatedUser, reload } = useAuth();
  const editDialogRef = useRef(null);
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");
  const [notFound, setNotFound] = useState(false);
  const [dialogVersion, setDialogVersion] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const [toastMessage, setToastMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    api
      .get(`/user/${id}`)
      .then(({ data }) => {
        if (!data.success || !data.result) {
          throw new Error("Resposta inválida ao carregar usuário");
        }
        if (!cancelled) {
          setUser(data.result);
          setStatus("ready");
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setNotFound(error.response?.status === 404);
          setStatus("error");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const isOwnUser = authenticatedUser?._id === user?._id;

  const openEditDialog = () => {
    setEditError("");
    setDialogVersion((current) => current + 1);
    editDialogRef.current?.showModal();
  };

  const closeEditDialog = () => {
    if (!isSaving) editDialogRef.current?.close();
  };

  const updateUser = async (payload) => {
    setIsSaving(true);
    setEditError("");

    try {
      const { data } = await api.patch(`/user/edit/${id}`, payload);

      if (!data.success || !data.result) {
        throw new Error(data.message || "Não foi possível atualizar o usuário");
      }

      setUser(data.result);
      editDialogRef.current?.close();
      setToastMessage("Usuário atualizado com sucesso.");

      if (isOwnUser && (data.result.admin !== authenticatedUser?.admin || data.result.manager !== authenticatedUser?.manager)) {
        reload();
      }
    } catch (error) {
      setEditError(error.response?.data?.message || error.message || "Não foi possível atualizar o usuário.");
    } finally {
      setIsSaving(false);
    }
  };

  if (status === "loading") {
    return (
      <main className="user-page">
        <p className="user-message">Carregando usuário...</p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="user-page">
        <div className="user-message user-error" role="alert">
          <h1>{notFound ? "Usuário não encontrado" : "Não foi possível carregar o usuário"}</h1>
          <p>{notFound ? "O usuário solicitado não existe." : "Tente novamente em alguns instantes."}</p>
          <Link className="user-back-link" to="/usuarios">
            Voltar para usuários
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="user-page">
      <nav className="user-breadcrumb" aria-label="Navegação estrutural">
        <Link className="user-back-link" to="/usuarios">
          Usuários
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{user.name}</span>
      </nav>

      <article className="user-card">
        <header className="user-card-header">
          <div>
            <p className="users-eyebrow">Detalhes do usuário</p>
            <h1>{user.name}</h1>
            {isOwnUser && <p className="user-own-account">Esta é a sua conta.</p>}
          </div>
          <button type="button" className="users-button users-button-primary user-edit-button" onClick={openEditDialog}>
            Editar usuário
          </button>
        </header>

        <dl className="user-details">
          <div>
            <dt>E-mail</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Setor</dt>
            <dd>{user.sector}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{user.active ? "Ativo" : "Inativo"}</dd>
          </div>
          <div>
            <dt>Acessos</dt>
            <dd>{[user.admin && "Administrador", user.manager && "Gestão"].filter(Boolean).join(", ") || "Padrão"}</dd>
          </div>
        </dl>
      </article>

      <dialog
        className="users-dialog"
        ref={editDialogRef}
        aria-labelledby="user-edit-title"
        onCancel={(event) => {
          if (isSaving) event.preventDefault();
        }}>
        <header className="users-dialog-header">
          <div>
            <p className="users-eyebrow">Edição de usuário</p>
            <h2 id="user-edit-title">Editar {user.name}</h2>
          </div>
          <button type="button" className="users-dialog-close" onClick={closeEditDialog} disabled={isSaving} aria-label="Cancelar edição">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        <UserForm
          key={dialogVersion}
          initialValues={user}
          mode="edit"
          isSubmitting={isSaving}
          errorMessage={editError}
          isOwnUser={isOwnUser}
          onCancel={closeEditDialog}
          onSubmit={updateUser}
        />
      </dialog>

      {toastMessage && <Toast message={toastMessage} duration={4000} type="success" onClose={() => setToastMessage("")} />}
    </main>
  );
};

const User = () => {
  const { id } = useParams();
  return <UserContent key={id} id={id} />;
};

export default User;
