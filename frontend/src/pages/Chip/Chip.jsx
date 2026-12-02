import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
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

const Chip = () => {
  const { code } = useParams();
  const location = useLocation();
  const [chip, setChip] = useState(null);
  const [status, setStatus] = useState("loading");
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadItem = async () => {
      setChip(null);
      setNotFound(false);
      setStatus("loading");

      try {
        let itemId = null;

        if (location.state?.itemId && location.state.itemCode === code) {
          itemId = location.state.itemId;
        } else {
          const { data: listData } = await api.get("/chip");

          if (!listData.success || !Array.isArray(listData.result)) {
            throw new Error("Resposta inválida ao localizar chip");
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

        const { data } = await api.get(`/chip/${itemId}`);

        if (!data.success || !data.result) {
          throw new Error("Resposta inválida ao carregar chip");
        }

        if (!cancelled) {
          setChip(data.result);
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
          Itens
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
          <span className="chip-code">{chip.code}</span>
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
    </main>
  );
};

export default Chip;
