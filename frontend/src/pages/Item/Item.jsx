import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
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

const Item = () => {
  const { code } = useParams();
  const location = useLocation();
  const [item, setItem] = useState(null);
  const [status, setStatus] = useState("loading");
  const [notFound, setNotFound] = useState(false);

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
          document.title = `${data.result.name} | Quatenus MyChoice`;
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
          <p>
            {notFound
              ? `Não existe um item com o código ${code}.`
              : "Tente novamente em alguns instantes."}
          </p>
          <Link className="item-back-link" to="/itens">Voltar para itens</Link>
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
          <span className="item-code">{item.code}</span>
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
          Criado por <strong>{item.createdBy?.name || "N/A"}</strong> em{" "}
          {formatAuditDate(item.createdAt)}
          <span aria-hidden="true"> — </span>
          <span className="item-audit-divider">Atualizado por </span>
          <strong>{item.updatedBy?.name || "N/A"}</strong> em{" "}
          {formatAuditDate(item.updatedAt)}
        </footer>
      </article>
    </main>
  );
};

export default Item;