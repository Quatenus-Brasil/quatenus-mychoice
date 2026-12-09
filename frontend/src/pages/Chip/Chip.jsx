import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import DocumentDebugDialog from "../../components/DocumentDebugDialog";
import Toast from "../../components/Toast";
import { ACCESS } from "../../config/permissions";
import { useAuth } from "../../contexts/authContext";
import api from "../../services/api";
import "./Chip.css";

const auditDateFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
});

const auditTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeStyle: "short",
});

const priceFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const formatAuditDate = (value) => {
  if (!value) return "data não informada";

  const date = new Date(value);
  return `${auditDateFormatter.format(date)} às ${auditTimeFormatter.format(date)}`;
};

const formatPriceForInput = (price) => (price / 100).toFixed(2).replace(".", ",");

const parsePriceInCents = (price) => {
  const normalizedPrice = price.trim();

  if (!/^\d+(?:[.,]\d{1,2})?$/.test(normalizedPrice)) {
    return null;
  }

  const value = Number(normalizedPrice.replace(",", "."));
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
};

const Chip = () => {
  const { code } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = useAuth();
  const editDialogRef = useRef(null);
  const deleteDialogRef = useRef(null);
  const [chip, setChip] = useState(null);
  const [status, setStatus] = useState("loading");
  const [notFound, setNotFound] = useState(false);
  const [editForm, setEditForm] = useState({
    name: "",
    code: "",
    desc: "",
    price: "",
  });
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleteDependents, setDeleteDependents] = useState([]);

  useEffect(() => {
    let cancelled = false;

    const loadChip = async () => {
      setChip(null);
      setNotFound(false);
      setStatus("loading");

      try {
        let chipId = null;

        if (location.state?.chipId && location.state.chipCode === code) {
          chipId = location.state.chipId;
        } else {
          const { data: listData } = await api.get("/chip");

          if (!listData.success || !Array.isArray(listData.result)) {
            throw new Error("Resposta inválida ao localizar chip");
          }

          chipId = listData.result.find((entry) => entry.code === code)?._id;

          if (!chipId) {
            if (!cancelled) {
              setNotFound(true);
              setStatus("error");
            }
            return;
          }
        }

        const { data } = await api.get(`/chip/${chipId}`);

        if (!data.success || !data.result) {
          throw new Error("Resposta inválida ao carregar chip");
        }

        if (!cancelled) {
          setChip(data.result);
          setStatus("ready");
          // document.title = `${data.result.name} | Quatenus MyChoice`;
        }
      } catch (error) {
        if (!cancelled) {
          setNotFound(error.response?.status === 404);
          setStatus("error");
        }
      }
    };

    loadChip();

    return () => {
      cancelled = true;
    };
  }, [code, location.state]);

  const openEditDialog = () => {
    setEditForm({
      name: chip.name,
      code: chip.code,
      desc: chip.desc,
      price: formatPriceForInput(chip.price),
    });
    setEditError("");
    setSaveMessage("");
    editDialogRef.current?.showModal();
  };

  const closeEditDialog = () => {
    if (isSaving) return;
    editDialogRef.current?.close();
  };

  const handleEditChange = (event) => {
    const { name, value } = event.target;
    setEditForm((current) => ({ ...current, [name]: value }));
    setEditError("");
  };

  const handleEditSubmit = async (event) => {
    event.preventDefault();

    const price = parsePriceInCents(editForm.price);

    if (price === null) {
      setEditError("Informe um preço válido com no máximo duas casas decimais.");
      return;
    }

    setIsSaving(true);
    setEditError("");

    try {
      const { data } = await api.patch(`/chip/${chip._id}`, {
        name: editForm.name.trim(),
        code: editForm.code.trim(),
        desc: editForm.desc.trim(),
        price,
      });

      if (!data.success) {
        throw new Error(data.message || "Não foi possível editar o chip");
      }

      const { data: refreshedData } = await api.get(`/chip/${chip._id}`);

      if (!refreshedData.success || !refreshedData.result) {
        throw new Error("Não foi possível recarregar o chip editado");
      }

      const refreshedChip = refreshedData.result;
      setChip(refreshedChip);
      // document.title = `${refreshedChip.name} | Quatenus MyChoice`;
      setSaveMessage("Chip atualizado com sucesso.");
      editDialogRef.current?.close();

      if (refreshedChip.code !== code) {
        navigate(`/chips/${encodeURIComponent(refreshedChip.code)}`, {
          replace: true,
          state: { chipId: refreshedChip._id, chipCode: refreshedChip.code },
        });
      }
    } catch (error) {
      setEditError(error.response?.data?.message || error.message || "Não foi possível editar o chip.");
    } finally {
      setIsSaving(false);
    }
  };

  const openDeleteDialog = () => {
    setDeleteError("");
    setDeleteDependents([]);
    deleteDialogRef.current?.showModal();
  };

  const closeDeleteDialog = () => {
    if (!isDeleting) deleteDialogRef.current?.close();
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setDeleteError("");
    setDeleteDependents([]);

    try {
      const { data } = await api.delete(`/chip/${chip._id}`);

      if (!data.success) {
        throw new Error(data.message || "Não foi possível excluir o chip");
      }

      deleteDialogRef.current?.close();
      navigate("/chips", {
        replace: true,
        state: { toast: `Chip "${chip.name}" excluído com sucesso.` },
      });
    } catch (error) {
      const response = error.response?.data;
      setDeleteDependents(Array.isArray(response?.result) ? response.result : []);
      setDeleteError(
        response?.message || error.message || "Não foi possível excluir o chip.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  if (status === "loading") {
    return (
      <main className="chip-page">
        <p className="chip-message">Carregando chip...</p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="chip-page">
        <div className="chip-message chip-error" role="alert">
          <h1>{notFound ? "Chip não encontrado" : "Não foi possível carregar o chip"}</h1>
          <p>{notFound ? `Não existe um chip com o código ${code}.` : "Tente novamente em alguns instantes."}</p>
          <Link className="chip-back-link" to="/chips">
            Voltar para chips
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="chip-page">
      <nav className="chip-breadcrumb" aria-label="Navegação estrutural">
        <Link className="chip-back-link" to="/chips">
          Chips
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{chip.name}</span>
      </nav>

      <article className="chip-card">
        <header className="chip-header">
          <div>
            <p className="chip-eyebrow">Detalhes do chip</p>
            <h1>{chip.name}</h1>
          </div>
          <div className="chip-header-actions">
            <span className="chip-code">{chip.code}</span>
            <DocumentDebugDialog data={chip} title={`Chip (${chip.code})`} />
            {can(ACCESS.write) && (
              <>
                <button type="button" className="chip-edit-button" onClick={openEditDialog}>
                  Editar chip
                </button>
                <button type="button" className="chip-delete-button" onClick={openDeleteDialog}>
                  Excluir
                </button>
              </>
            )}
          </div>
        </header>

        <dl className="chip-details">
          <div>
            <dt>Descrição</dt>
            <dd>{chip.desc || "N/A"}</dd>
          </div>

          {chip.price !== undefined && (
            <div>
              <dt>Preço</dt>
              <dd>{priceFormatter.format(chip.price / 100)}</dd>
            </div>
          )}
        </dl>

        <footer className="chip-audit">
          Criado por <strong>{chip.createdBy?.name || "N/A"}</strong> em {formatAuditDate(chip.createdAt)}
          <span aria-hidden="true"> — </span>
          <span className="chip-audit-divider">Atualizado por </span>
          <strong>{chip.updatedBy?.name || "N/A"}</strong> em {formatAuditDate(chip.updatedAt)}
        </footer>
      </article>

      {can(ACCESS.write) && (
        <>
          <dialog
            className="chip-edit-dialog"
            ref={editDialogRef}
            aria-labelledby="chip-edit-title"
            onCancel={(event) => {
              if (isSaving) event.preventDefault();
            }}>
            <form onSubmit={handleEditSubmit} aria-labelledby="chip-edit-title">
              <header className="chip-edit-header">
                <div>
                  <p className="chip-eyebrow">Edição de chip</p>
                  <h1 id="chip-edit-title">Editar {chip.name}</h1>
                </div>
                <button type="button" className="chip-dialog-close" onClick={closeEditDialog} disabled={isSaving} aria-label="Cancelar edição">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="m6 6 12 12M18 6 6 18" />
                  </svg>
                </button>
              </header>

              <div className="chip-edit-fields">
                <div className="chip-form-field">
                  <label htmlFor="chip-name">Nome</label>
                  <input id="chip-name" name="name" type="text" value={editForm.name} onChange={handleEditChange} required autoFocus />
                </div>

                <div className="chip-form-field">
                  <label htmlFor="chip-code">Código</label>
                  <input
                    id="chip-code"
                    name="code"
                    type="text"
                    value={editForm.code}
                    onChange={handleEditChange}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck="false"
                    required
                  />
                </div>

                <div className="chip-form-field chip-form-field-wide">
                  <label htmlFor="chip-description">Descrição</label>
                  <textarea id="chip-description" name="desc" value={editForm.desc} onChange={handleEditChange} rows={4} required />
                </div>

                <div className="chip-form-field chip-form-field-wide">
                  <label htmlFor="chip-price">Preço</label>
                  <div className="chip-price-input">
                    <span aria-hidden="true">R$</span>
                    <input
                      id="chip-price"
                      name="price"
                      type="text"
                      inputMode="decimal"
                      placeholder="100,00"
                      value={editForm.price}
                      onChange={handleEditChange}
                      aria-describedby="chip-price-help"
                      required
                    />
                  </div>
                </div>
              </div>

              {editError && (
                <p className="chip-edit-error" role="alert">
                  {editError}
                </p>
              )}

              <div className="chip-edit-actions">
                <button type="button" className="chip-button chip-button-secondary" onClick={closeEditDialog} disabled={isSaving}>
                  Cancelar
                </button>
                <button type="submit" className="chip-button chip-button-primary" disabled={isSaving}>
                  {isSaving ? "Salvando..." : "Salvar alterações"}
                </button>
              </div>
            </form>
          </dialog>

          <dialog
            className="chip-delete-dialog"
            ref={deleteDialogRef}
            aria-labelledby="chip-delete-title"
            aria-describedby="chip-delete-description"
            onCancel={(event) => {
              if (isDeleting) event.preventDefault();
            }}>
            <div className="chip-delete-content">
              <span className="chip-delete-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" />
                </svg>
              </span>
              <div>
                <p className="chip-eyebrow">Ação permanente</p>
                <h1 id="chip-delete-title">Excluir chip?</h1>
                <p id="chip-delete-description">
                  O chip <strong>{chip.name}</strong> será excluído permanentemente. Esta ação não pode ser desfeita.
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="chip-delete-error" role="alert">
                <p>{deleteError}</p>
                {deleteDependents.length > 0 && (
                  <ul>
                    {deleteDependents.map((dependent) => (
                      <li key={`${dependent.type}-${dependent.id}`}>
                        {dependent.name} ({dependent.type})
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="chip-delete-actions">
              <button type="button" className="chip-button chip-button-danger" onClick={handleDelete} disabled={isDeleting}>
                {isDeleting ? "Excluindo..." : "Excluir chip"}
              </button>
              <button type="button" className="chip-button chip-button-secondary" onClick={closeDeleteDialog} disabled={isDeleting} autoFocus>
                Cancelar
              </button>
            </div>
          </dialog>
        </>
      )}

      {saveMessage && <Toast message={saveMessage} duration={4000} type="success" onClose={() => setSaveMessage("")} />}
    </main>
  );
};

export default Chip;
