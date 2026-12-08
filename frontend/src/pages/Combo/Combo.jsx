import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import NoImage from "../../assets/noimageavailable.webp";
import api from "../../services/api";
import "./Combo.css";

const MONTHS = [12, 24, 36, 48, 60];
const priceFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const formatPrice = (value) => (value === undefined || value === null ? "R$ N/A" : priceFormatter.format(value / 100));

const ItemRow = ({ origin, entry, multiplier = 1 }) => (
  <tr>
    <td className="combo-material-origin" data-label="Origem">
      {origin}
    </td>
    <td data-label="Código">
      <span className="combo-material-code">{entry.item?.code || "N/A"}</span>
    </td>
    <th scope="row" data-label="Material">
      {entry.item?.name || "Item sem nome"}
    </th>
    <td data-label="Quantidade">{Number((entry.amount ?? 0) * multiplier).toLocaleString("pt-BR")}</td>
    <td data-label="Unidade">{entry.unit || "un"}</td>
  </tr>
);

const AccessoryMaterials = ({ accessory, amount = 1, origin }) => (
  <>
    <tr className="combo-material-group">
      <th scope="rowgroup" colSpan={5}>
        <span>{origin}</span>
        <strong>
          {accessory.name} · {accessory.code}
        </strong>
        {amount !== 1 && <small>{amount} acessórios necessários</small>}
      </th>
    </tr>
    {accessory.items?.map((entry) => (
      <ItemRow origin={accessory.name} entry={entry} multiplier={amount} key={entry._id || entry.item?._id || entry.id} />
    ))}
  </>
);

const DeviceMaterials = ({ device, label }) => (
  <section className="combo-device-materials" aria-label={`${label}: ${device.name}`}>
    <header>
      <span>{label}</span>
      <strong>{device.name}</strong>
      <small>{device.code}</small>
    </header>
    <ul>
      {device.items?.map((entry) => (
        <li key={entry._id || entry.item?._id || entry.id}>
          <span>
            <strong>{entry.item?.name || "Item sem nome"}</strong>
            <small>{entry.item?.code || "N/A"}</small>
          </span>
          <span>
            {Number(entry.amount ?? 0).toLocaleString("pt-BR")} {entry.unit || "un"}
          </span>
        </li>
      ))}
    </ul>
  </section>
);

const MonthSelect = ({ label, value, onChange, className = "" }) => {
  const selectId = useId();

  return (
    <label className={`combo-month-select ${className}`.trim()} htmlFor={selectId}>
      <span>{label}</span>
      <select id={selectId} aria-label={label} value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {MONTHS.map((months) => (
          <option value={months} key={months}>
            {months} meses
          </option>
        ))}
      </select>
    </label>
  );
};

const Combo = () => {
  const { code } = useParams();
  const location = useLocation();
  const [combo, setCombo] = useState(null);
  const [status, setStatus] = useState("loading");
  const [notFound, setNotFound] = useState(false);
  const [withAdhesionMonths, setWithAdhesionMonths] = useState(12);
  const [withoutAdhesionMonths, setWithoutAdhesionMonths] = useState(12);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const materialsDialogRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    const loadCombo = async () => {
      setCombo(null);
      setNotFound(false);
      setStatus("loading");

      try {
        let comboId = location.state?.comboId && location.state.comboCode === code ? location.state.comboId : null;

        if (!comboId) {
          const { data: listData } = await api.get("/combo");
          if (!listData.success || !Array.isArray(listData.result)) {
            throw new Error("Resposta inválida ao localizar combo");
          }

          comboId = listData.result.find((entry) => entry.baseFamily?.code === code)?._id;
        }

        if (!comboId) {
          if (!cancelled) {
            setNotFound(true);
            setStatus("error");
          }
          return;
        }

        const { data } = await api.get(`/combo/${comboId}`);
        if (!data.success || !data.result) throw new Error("Resposta inválida ao carregar combo");

        if (!cancelled) {
          setCombo(data.result);
          setStatus("ready");
        }
      } catch (error) {
        if (!cancelled) {
          setNotFound(error.response?.status === 404);
          setStatus("error");
        }
      }
    };

    loadCombo();
    return () => {
      cancelled = true;
    };
  }, [code, location.state]);

  useEffect(() => {
    if (selectedProduct && !materialsDialogRef.current?.open) materialsDialogRef.current?.showModal();
  }, [selectedProduct]);

  const openMaterialsDialog = (product, event) => {
    event.currentTarget.closest("[popover]")?.hidePopover();
    setSelectedProduct(product);
  };

  if (status === "loading") {
    return (
      <main className="combo-page">
        <p className="combo-message">Carregando combo...</p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="combo-page">
        <div className="combo-message combo-error" role="alert">
          <h1>{notFound ? "Combo não encontrado" : "Não foi possível carregar o combo"}</h1>
          <p>{notFound ? `Não existe um combo com o código ${code}.` : "Tente novamente em alguns instantes."}</p>
          <Link className="combo-back-link" to="/combos">
            Voltar para combos
          </Link>
        </div>
      </main>
    );
  }

  const family = combo.baseFamily;
  //   const hasGuides = Boolean(family?.activationGuide || (family?.altDevice && family?.altActivationGuide));

  return (
    <main className="combo-page">
      <nav className="combo-breadcrumb" aria-label="Navegação estrutural">
        <Link className="combo-back-link" to="/combos">
          Combos
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{family.name}</span>
      </nav>

      <article className="combo-detail-card">
        <div className="combo-hero">
          <img
            className="combo-hero-banner"
            src={combo.banner?.replace("/t/", "/t/w_1200,h_360,c_scale,q_auto,f_auto/") || NoImage}
            width="1200"
            height="360"
            alt={combo.banner ? `Banner do combo ${family.name}` : `Banner indisponível para ${family.name}`}
          />
        </div>

        <header className="combo-header">
          <div>
            <p className="combo-eyebrow">Combo</p>
            <h1>{family.name}</h1>
          </div>
          <span className="combo-code">{family.code}</span>
        </header>

        <div className="combo-summary">
          <section aria-labelledby="combo-description-title">
            <h2 id="combo-description-title">Descrição</h2>
            <p>{family.desc || "N/A"}</p>
          </section>

          {family.observation && (
            <section className="combo-observation" aria-labelledby="combo-observation-title">
              <h2 id="combo-observation-title">Observação</h2>
              <p>{family.observation}</p>
            </section>
          )}
        </div>

        {combo.usefulLinks?.length > 0 && (
          <section className="combo-links-section" aria-labelledby="combo-links-title">
            <h2 id="combo-links-title">Links úteis</h2>
            <ul>
              {combo.usefulLinks.map((link) => (
                <li key={`${link.label}-${link.url}`}>
                  <a href={link.url} target="_blank" rel="noopener noreferrer">
                    {link.label}
                    <span className="combo-external-icon" aria-hidden="true">
                      ↗
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {combo.canva && (
          <section className="combo-canva-section" aria-labelledby="combo-canva-title">
            <div className="combo-section-heading">
              <div>
                {/* <p className="combo-eyebrow">Material de apresentação</p> */}
                <h2 id="combo-canva-title">Canva</h2>
              </div>
            </div>
            <figure className="combo-canva">
              <img src={combo.canva} alt={`Apresentação comercial do combo ${family.name}`} />
            </figure>
          </section>
        )}

        <section className="combo-equipment-section" aria-labelledby="combo-equipment-title">
          <div className="combo-section-heading">
            <div>
              {/* <p className="combo-eyebrow">Equipamentos incluídos</p> */}
              <h2 id="combo-equipment-title">Equipamento</h2>
            </div>
          </div>

          <div className="combo-equipment-grid">
            <Link
              className="combo-equipment-card combo-equipment-card-with-thumbnail"
              to={`/dispositivos/${encodeURIComponent(family.device?.code)}`}
              state={{ deviceId: family.device?._id, deviceCode: family.device?.code }}
              target="_blank"
              rel="noopener noreferrer">
              <img
                className="combo-equipment-thumbnail"
                src={family.device?.banner?.replace("/t/", "/t/w_160,h_120,c_scale,q_auto,f_auto/") || NoImage}
                width="160"
                height="120"
                loading="lazy"
                alt=""
              />
              <span className="combo-equipment-content">
                <span className="combo-equipment-label">Dispositivo padrão</span>
                <strong>{family.device?.name || "N/A"}</strong>
                {family.device?.code && <span className="combo-equipment-code">{family.device.code}</span>}
              </span>
            </Link>

            {family.altDevice && (
              <Link
                className="combo-equipment-card combo-equipment-card-with-thumbnail combo-equipment-alternative"
                to={`/dispositivos/${encodeURIComponent(family.altDevice.code)}`}
                state={{ deviceId: family.altDevice._id, deviceCode: family.altDevice.code }}
                target="_blank"
                rel="noopener noreferrer">
                <img
                  className="combo-equipment-thumbnail"
                  src={family.altDevice.banner?.replace("/t/", "/t/w_160,h_120,c_scale,q_auto,f_auto/") || NoImage}
                  width="160"
                  height="120"
                  loading="lazy"
                  alt=""
                />
                <span className="combo-equipment-content">
                  <span className="combo-equipment-label">Dispositivo alternativo</span>
                  <strong>{family.altDevice.name}</strong>
                  {family.altDevice.code && <span className="combo-equipment-code">{family.altDevice.code}</span>}
                </span>
              </Link>
            )}

            {family.chip && (
              <Link
                className="combo-equipment-card"
                to={`/chips/${encodeURIComponent(family.chip.code)}`}
                state={{ chipId: family.chip._id, chipCode: family.chip.code }}
                target="_blank"
                rel="noopener noreferrer">
                <span className="combo-equipment-content">
                  <span className="combo-equipment-label">Chip</span>
                  <strong>{family.chip.name}</strong>
                  {family.chip.code && <span className="combo-equipment-code">{family.chip.code}</span>}
                </span>
              </Link>
            )}
          </div>
        </section>

        {family.accessories?.length > 0 && (
          <section className="combo-accessories-section" aria-labelledby="combo-accessories-title">
            <div className="combo-section-heading">
              <div>
                {/* <p className="combo-eyebrow">Acessórios da família base</p> */}
                <h2 id="combo-accessories-title">Acessórios base</h2>
              </div>
            </div>

            <div className="combo-equipment-grid">
              {family.accessories.map((entry) => {
                const accessory = entry.accessory;

                return (
                  <Link
                    className="combo-equipment-card combo-equipment-card-with-thumbnail"
                    key={entry._id || accessory._id}
                    to={`/acessorios/${encodeURIComponent(accessory.code)}`}
                    state={{ accessoryId: accessory._id, accessoryCode: accessory.code }}
                    target="_blank"
                    rel="noopener noreferrer">
                    <img
                      className="combo-equipment-thumbnail"
                      src={accessory.banner?.replace("/t/", "/t/w_160,h_120,c_scale,q_auto,f_auto/") || NoImage}
                      width="160"
                      height="120"
                      loading="lazy"
                      alt=""
                    />
                    <span className="combo-equipment-content">
                      <span className="combo-equipment-label">Quantidade: {entry.amount}</span>
                      <strong>{accessory.name}</strong>
                      {accessory.code && <span className="combo-equipment-code">{accessory.code}</span>}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        <section className="combo-products-section" aria-labelledby="combo-products-title">
          <div className="combo-section-heading">
            <div>
              {/* <p className="combo-eyebrow">Condições comerciais</p> */}
              <h2 id="combo-products-title">Produtos</h2>
            </div>
          </div>

          <div className="combo-mobile-months" aria-label="Prazos dos produtos">
            <MonthSelect label="Com adesão" value={withAdhesionMonths} onChange={setWithAdhesionMonths} />
            <MonthSelect label="Sem adesão" value={withoutAdhesionMonths} onChange={setWithoutAdhesionMonths} />
          </div>

          <div className="combo-products-wrapper" role="region" aria-labelledby="combo-products-title" tabIndex={0}>
            <table className="combo-products-table">
              <caption className="combo-visually-hidden">Preços e condições dos produtos do combo {family.name}</caption>
              <thead>
                <tr>
                  <th scope="col">Produto</th>
                  <th scope="col">Adesão</th>
                  <th scope="col">Com adesão</th>
                  <th scope="col">Sem adesão</th>
                  {/* <th scope="col">
                    <MonthSelect label="Com adesão" value={withAdhesionMonths} onChange={setWithAdhesionMonths} className="combo-table-month-select" />
                  </th>
                  <th scope="col">
                    <MonthSelect label="Sem adesão" value={withoutAdhesionMonths} onChange={setWithoutAdhesionMonths} className="combo-table-month-select" />
                  </th> */}
                  <th scope="col">Fecho</th>
                  <th scope="col">
                    <span className="combo-visually-hidden">Ações</span>
                  </th>
                </tr>
                <tr>
                  <th scope="col"></th>
                  <th scope="col"></th>
                  <th scope="col">
                    <MonthSelect label="Com adesão" value={withAdhesionMonths} onChange={setWithAdhesionMonths} className="combo-table-month-select" />
                  </th>
                  <th scope="col">
                    <MonthSelect label="Sem adesão" value={withoutAdhesionMonths} onChange={setWithoutAdhesionMonths} className="combo-table-month-select" />
                  </th>
                  <th scope="col"></th>
                  <th scope="col"></th>
                </tr>
              </thead>
              <tbody>
                {combo.products.map((product) => (
                  <tr key={product._id || product.id}>
                    <th scope="row">
                      <span className="combo-product-code">{product.code}</span>
                      <strong>{product.name}</strong>
                    </th>
                    <td data-label="Adesão" className="combo-price">
                      {formatPrice(product.adhesion)}
                    </td>
                    <td data-label={`Com adesão — ${withAdhesionMonths} meses`} className="combo-price">
                      {formatPrice(product[`adhesion${withAdhesionMonths}months`])}
                    </td>
                    <td data-label={`Sem adesão — ${withoutAdhesionMonths} meses`} className="combo-price">
                      {formatPrice(product[`noAdhesion${withoutAdhesionMonths}months`])}
                    </td>
                    <td data-label="Fecho" className="combo-price">
                      {formatPrice(product.closure)}
                    </td>
                    <td className="combo-product-actions">
                      <button
                        type="button"
                        className="combo-product-menu-trigger"
                        popovertarget={`product-actions-${product._id || product.id}`}
                        aria-label={`Abrir opções de ${product.name}`}>
                        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <circle cx="12" cy="5" r="1.75" />
                          <circle cx="12" cy="12" r="1.75" />
                          <circle cx="12" cy="19" r="1.75" />
                        </svg>
                      </button>
                      <div className="combo-product-menu" id={`product-actions-${product._id || product.id}`} popover="auto">
                        <button type="button" onClick={(event) => openMaterialsDialog(product, event)}>
                          O que enviar
                        </button>
                        <button type="button">
                          Guia de ativação
                          <span className="combo-external-icon" aria-hidden="true">
                            ↗
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {combo.additionalInfo && (
          <section className="combo-additional-section" aria-labelledby="combo-additional-title">
            <div className="combo-section-heading">
              <div>
                {/* <p className="combo-eyebrow">Referência complementar</p> */}
                <h2 id="combo-additional-title">Informações adicionais</h2>
              </div>
            </div>
            <figure className="combo-additional-info">
              <img src={combo.additionalInfo} alt={`Informações adicionais do combo ${family.name}`} />
            </figure>
          </section>
        )}
      </article>

      <dialog className="combo-materials-dialog" ref={materialsDialogRef} aria-labelledby="combo-materials-title" onClose={() => setSelectedProduct(null)}>
        {selectedProduct && (
          <>
            <header className="combo-materials-header">
              <div>
                <h1 id="combo-materials-title">O que enviar: {selectedProduct.name}</h1>
                <span className="combo-materials-product-code">{selectedProduct.code}</span>
              </div>
              <form method="dialog">
                <button type="submit" className="combo-materials-close" aria-label="Fechar materiais" autoFocus>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="m6 6 12 12M18 6 6 18" />
                  </svg>
                </button>
              </form>
            </header>

            <div className="combo-materials-table-wrapper" role="region" aria-labelledby="combo-materials-title" tabIndex={0}>
              <table className="combo-materials-table">
                <caption className="combo-visually-hidden">Materiais necessários para {selectedProduct.name}</caption>
                <thead>
                  <tr>
                    <th scope="col">Origem</th>
                    <th scope="col">Código</th>
                    <th scope="col">Item</th>
                    <th scope="col">Quantidade</th>
                    <th scope="col">Unidade</th>
                  </tr>
                </thead>
                <tbody>
                  {family.items?.length > 0 && (
                    <>
                      <tr className="combo-material-group">
                        <th scope="rowgroup" colSpan={5}>
                          <span>Família</span>
                          <strong>{family.name} · {family.code}</strong>
                        </th>
                      </tr>
                      {family.items.map((entry) => (
                        <ItemRow origin="Família" entry={entry} key={entry._id || entry.item?._id || entry.id} />
                      ))}
                    </>
                  )}

                  {family.accessories?.map((entry) => (
                    <AccessoryMaterials
                      accessory={entry.accessory}
                      amount={entry.amount}
                      origin="Acessório da família"
                      key={entry._id || entry.accessory?._id || entry.id}
                    />
                  ))}

                  <tr className="combo-material-group">
                    <th scope="rowgroup" colSpan={5}>
                      <span>Dispositivo</span>
                      <strong>Itens do equipamento</strong>
                    </th>
                  </tr>
                  <tr className="combo-device-choice-row">
                    <td colSpan={5}>
                      <div className="combo-device-choice">
                        {family.device && <DeviceMaterials device={family.device} label="Dispositivo padrão" />}
                        {family.altDevice && (
                          <>
                            <span className="combo-device-or">Ou</span>
                            <DeviceMaterials device={family.altDevice} label="Dispositivo alternativo" />
                          </>
                        )}
                      </div>
                    </td>
                  </tr>

                  {family.chip && (
                    <>
                      <tr className="combo-material-group">
                        <th scope="rowgroup" colSpan={5}>
                          <span>Chip</span>
                        </th>
                      </tr>
                      <tr>
                        <td className="combo-material-origin" data-label="Origem">
                          Chip
                        </td>
                        <td data-label="Código">
                          <span className="combo-material-code">{family.chip.code}</span>
                        </td>
                        <th scope="row" data-label="Material">
                          {family.chip.name}
                        </th>
                        <td data-label="Quantidade">1</td>
                        <td data-label="Unidade">un</td>
                      </tr>
                    </>
                  )}

                  {selectedProduct.accessories?.map((accessory) => (
                    <AccessoryMaterials accessory={accessory} origin="Acessório do produto" key={accessory._id || accessory.id} />
                  ))}
                </tbody>
              </table>
            </div>

            <footer className="combo-materials-footer">
              <form method="dialog">
                <button type="submit" className="combo-materials-done">
                  Fechar
                </button>
              </form>
            </footer>
          </>
        )}
      </dialog>
    </main>
  );
};

export default Combo;
