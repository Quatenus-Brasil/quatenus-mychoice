import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import DocumentDebugDialog from "../../components/DocumentDebugDialog";
import Toast from "../../components/Toast";
import { ACCESS } from "../../config/permissions";
import { useAuth } from "../../contexts/authContext";
import api from "../../services/api";
import "./Item.css";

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

const Item = () => {
  const { code } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = useAuth();
  const editDialogRef = useRef(null);
  const deleteDialogRef = useRef(null);
  const [item, setItem] = useState(null);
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

    const loadItem = async () => {
      setItem(null);
      setNotFound(false);
      setStatus("loading");

      try {
        let itemId = null;

        if (location.state?.itemId && location.state.itemCode === code) {
          itemId = location.state.itemId;
        } else {
          const { data: listData } = await api.get("/item");

          if (!listData.success || !Array.isArray(listData.result)) {
            throw new Error("Resposta inválida ao localizar item");
          }

          itemId = listData.result.find((entry) => entry.code === code)?._id;

          if (!itemId) {
            if (!cancelled) {
              setNotFound(true);
              setStatus("error");
            }
            return;
          }
        }

        const { data } = await api.get(`/item/${itemId}`);

        if (!data.success || !data.result) {
          throw new Error("Resposta inválida ao carregar item");
        }

        if (!cancelled) {
          setItem(data.result);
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

    loadItem();

    return () => {
      cancelled = true;
    };
  }, [code, location.state]);

  const openEditDialog = () => {
    setEditForm({
      name: item.name,
      code: item.code,
      desc: item.desc,
      price: formatPriceForInput(item.price),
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
      const { data } = await api.patch(`/item/${item._id}`, {
        name: editForm.name.trim(),
        code: editForm.code.trim(),
        desc: editForm.desc.trim(),
        price,
      });

      if (!data.success) {
        throw new Error(data.message || "Não foi possível editar o item");
      }

      const { data: refreshedData } = await api.get(`/item/${item._id}`);

      if (!refreshedData.success || !refreshedData.result) {
        throw new Error("Não foi possível recarregar o item editado");
      }

      const refreshedItem = refreshedData.result;
      setItem(refreshedItem);
      // document.title = `${refreshedItem.name} | Quatenus MyChoice`;
      setSaveMessage("Item atualizado com sucesso.");
      editDialogRef.current?.close();

      if (refreshedItem.code !== code) {
        navigate(`/itens/${encodeURIComponent(refreshedItem.code)}`, {
          replace: true,
          state: { itemId: refreshedItem._id, itemCode: refreshedItem.code },
        });
      }
    } catch (error) {
      setEditError(error.response?.data?.message || error.message || "Não foi possível editar o item.");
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
      const { data } = await api.delete(`/item/${item._id}`);

      if (!data.success) {
        throw new Error(data.message || "Não foi possível excluir o item");
      }

      deleteDialogRef.current?.close();
      navigate("/itens", {
        replace: true,
        state: { toast: `Item "${item.name}" excluído com sucesso.` },
      });
    } catch (error) {
      const response = error.response?.data;
      setDeleteDependents(Array.isArray(response?.result) ? response.result : []);
      setDeleteError(
        response?.message || error.message || "Não foi possível excluir o item.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  if (status === "loading") {
    return (
      <main className="item-page">
        <p className="item-message">Carregando item...</p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="item-page">
        <div className="item-message item-error" role="alert">
          <h1>{notFound ? "Item não encontrado" : "Não foi possível carregar o item"}</h1>
          <p>{notFound ? `Não existe um item com o código ${code}.` : "Tente novamente em alguns instantes."}</p>
          <Link className="item-back-link" to="/itens">
            Voltar para itens
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="item-page">
      <nav className="item-breadcrumb" aria-label="Navegação estrutural">
        <Link className="item-back-link" to="/itens">
          Itens
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{item.name}</span>
      </nav>

      <article className="item-card">
        <header className="item-header">
          <div>
            <p className="item-eyebrow">Detalhes do item</p>
            <h1>{item.name}</h1>
          </div>
          <div className="item-header-actions">
            <span className="item-code">{item.code}</span>
            <DocumentDebugDialog data={item} title={`Item (${item.code})`} />
            {can(ACCESS.write) && (
              <>
                <button type="button" className="item-edit-button" onClick={openEditDialog}>
                  Editar item
                </button>
                <button type="button" className="item-delete-button" onClick={openDeleteDialog}>
                  Excluir
                </button>
              </>
            )}
          </div>
        </header>

        <dl className="item-details">
          <div>
            <dt>Descrição</dt>
            <dd>{item.desc || "N/A"}</dd>
          </div>

          {item.price !== undefined && (
            <div>
              <dt>Preço</dt>
              <dd>{priceFormatter.format(item.price / 100)}</dd>
            </div>
          )}
        </dl>

        <footer className="item-audit">
          Criado por <strong>{item.createdBy?.name || "N/A"}</strong> em {formatAuditDate(item.createdAt)}
          <span aria-hidden="true"> — </span>
          <span className="item-audit-divider">Atualizado por </span>
          <strong>{item.updatedBy?.name || "N/A"}</strong> em {formatAuditDate(item.updatedAt)}
        </footer>
      </article>

      {can(ACCESS.write) && (
        <>
          <dialog
            className="item-edit-dialog"
            ref={editDialogRef}
            aria-labelledby="item-edit-title"
            onCancel={(event) => {
              if (isSaving) event.preventDefault();
            }}>
            <form onSubmit={handleEditSubmit} aria-labelledby="item-edit-title">
              <header className="item-edit-header">
                <div>
                  <p className="item-eyebrow">Edição de item</p>
                  <h1 id="item-edit-title">Editar {item.name}</h1>
                </div>
                <button type="button" className="item-dialog-close" onClick={closeEditDialog} disabled={isSaving} aria-label="Cancelar edição">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="m6 6 12 12M18 6 6 18" />
                  </svg>
                </button>
              </header>

              <div className="item-edit-fields">
                <div className="item-form-field">
                  <label htmlFor="item-name">Nome</label>
                  <input id="item-name" name="name" type="text" value={editForm.name} onChange={handleEditChange} required autoFocus />
                </div>

                <div className="item-form-field">
                  <label htmlFor="item-code">Código</label>
                  <input
                    id="item-code"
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

                <div className="item-form-field item-form-field-wide">
                  <label htmlFor="item-description">Descrição</label>
                  <textarea id="item-description" name="desc" value={editForm.desc} onChange={handleEditChange} rows={4} required />
                </div>

                <div className="item-form-field item-form-field-wide">
                  <label htmlFor="item-price">Preço</label>
                  <div className="item-price-input">
                    <span aria-hidden="true">R$</span>
                    <input
                      id="item-price"
                      name="price"
                      type="text"
                      inputMode="decimal"
                      placeholder="100,00"
                      value={editForm.price}
                      onChange={handleEditChange}
                      aria-describedby="item-price-help"
                      required
                    />
                  </div>
                </div>
              </div>

              {editError && (
                <p className="item-edit-error" role="alert">
                  {editError}
                </p>
              )}

              <div className="item-edit-actions">
                <button type="button" className="item-button item-button-secondary" onClick={closeEditDialog} disabled={isSaving}>
                  Cancelar
                </button>
                <button type="submit" className="item-button item-button-primary" disabled={isSaving}>
                  {isSaving ? "Salvando..." : "Salvar alterações"}
                </button>
              </div>
            </form>
          </dialog>

          <dialog
            className="item-delete-dialog"
            ref={deleteDialogRef}
            aria-labelledby="item-delete-title"
            aria-describedby="item-delete-description"
            onCancel={(event) => {
              if (isDeleting) event.preventDefault();
            }}>
            <div className="item-delete-content">
              <span className="item-delete-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" />
                </svg>
              </span>
              <div>
                <p className="item-eyebrow">Ação permanente</p>
                <h1 id="item-delete-title">Excluir item?</h1>
                <p id="item-delete-description">
                  O item <strong>{item.name}</strong> será excluído permanentemente. Esta ação não pode ser desfeita.
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="item-delete-error" role="alert">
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

            <div className="item-delete-actions">
              <button type="button" className="item-button item-button-danger" onClick={handleDelete} disabled={isDeleting}>
                {isDeleting ? "Excluindo..." : "Excluir item"}
              </button>
              <button type="button" className="item-button item-button-secondary" onClick={closeDeleteDialog} disabled={isDeleting} autoFocus>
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

export default Item;
