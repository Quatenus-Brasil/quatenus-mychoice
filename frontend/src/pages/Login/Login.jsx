import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Cookies from "js-cookie";
import api from "../../services/api";
import orangeLogo from "../../assets/logo-laranja.png";
import slide1 from "../../assets/slide1.webp";
import slide2 from "../../assets/slide2.webp";
import slide3 from "../../assets/slide3.webp";
import "./Login.css";

const CAROUSEL_SLIDES = [
  { id: "slide-1", src: slide1, alt: "Foto da fachada da empresa" },
  { id: "slide-2", src: slide2, alt: "Foto de um fazendeiro no campo com um trator no fundo" },
  { id: "slide-3", src: slide3, alt: "Foto de caminhões estacionados em um pátio" },
];

const CURRENT_YEAR = new Date().getFullYear();

const Login = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldInvalid, setFieldInvalid] = useState({ email: false, password: false });

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const intervalId = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % CAROUSEL_SLIDES.length);
    }, 10000);

    return () => clearInterval(intervalId);
  }, []);

  const syncFieldAria = (field, target) => {
    const isInvalid = target.matches(":user-invalid");
    setFieldInvalid((prev) => (prev[field] === isInvalid ? prev : { ...prev, [field]: isInvalid }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const response = await api.post("/user/login", { email, password, rememberMe });
      const token = response.data?.result?.token;

      if (!token) {
        setErrorMessage("Resposta inesperada do servidor ao autenticar.");
        return;
      }

      Cookies.set("token", token, {
        expires: rememberMe ? 30 : 3,
        sameSite: "lax",
      });

      navigate("/", { replace: true });
    } catch (error) {
      const message = error.response?.data?.message || "Não foi possível entrar. Verifique sua conexão e tente novamente.";
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="login-page">
      <aside className="login-carousel-panel" aria-label="Destaques da plataforma">
        {CAROUSEL_SLIDES.map((slide, index) => (
          <div key={slide.id} className={`login-carousel-slide${index === activeSlide ? " is-active" : ""}`} aria-hidden={index !== activeSlide}>
            <img src={slide.src} alt={slide.alt} className="login-carousel-image" />
          </div>
        ))}
      </aside>

      <section className="login-form-panel" aria-label="Formulário de login">
        <header className="login-brand-header">
          <img src={orangeLogo} alt="Quatenus MyChoice" className="login-brand-logo" />
        </header>

        <div className="login-form-container">
          <form className="login-form" method="post" onSubmit={handleSubmit}>
            {errorMessage && (
              <div className="login-error-alert" role="alert">
                {errorMessage}
              </div>
            )}

            <div className="login-field">
              <label className="login-label" htmlFor="corporate-email">
                E-mail
              </label>
              <div className="login-input-wrapper">
                <svg
                  className="login-input-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" />
                </svg>
                <input
                  id="corporate-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMessage) setErrorMessage("");
                    if (fieldInvalid.email) syncFieldAria("email", e.target);
                  }}
                  onBlur={(e) => syncFieldAria("email", e.target)}
                  onInvalid={(e) => syncFieldAria("email", e.target)}
                  aria-invalid={fieldInvalid.email}
                  autoComplete="username"
                  enterKeyHint="next"
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                  placeholder="exemplo@email.com"
                  required
                  className="login-input"
                />
              </div>
            </div>

            <div className="login-field">
              <div className="login-label-row">
                <label className="login-label" htmlFor="corporate-password">
                  Senha
                </label>
                <a
                  href="#recuperar-senha"
                  className="login-forgot-link"
                  onClick={(_e) => alert("Para recuperar sua senha, será necessário abrir um caso no Salesforce para o Desenvolvimento.")}>
                  Esqueceu a senha?
                </a>
              </div>
              <div className="login-input-wrapper">
                <svg
                  className="login-input-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true">
                  <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <input
                  id="corporate-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMessage) setErrorMessage("");
                    if (fieldInvalid.password) syncFieldAria("password", e.target);
                  }}
                  onBlur={(e) => syncFieldAria("password", e.target)}
                  onInvalid={(e) => syncFieldAria("password", e.target)}
                  aria-invalid={fieldInvalid.password}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  placeholder="••••••••••••"
                  required
                  className="login-input login-input--password"
                />
                <button
                  type="button"
                  className="login-toggle-password"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  onClick={() => setShowPassword((prev) => !prev)}>
                  {showPassword ? (
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true">
                      <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                      <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                      <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                      <path d="m2 2 20 20" />
                    </svg>
                  ) : (
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true">
                      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <div className="login-checkbox-row">
              <label className="login-checkbox-label" htmlFor="remember-me">
                <input
                  id="remember-me"
                  name="remember"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="login-checkbox"
                />
                <span>Manter-me conectado (30 dias)</span>
              </label>
            </div>

            <button type="submit" className="login-submit-btn" disabled={isSubmitting}>
              <span>{isSubmitting ? "Entrando..." : "Entrar"}</span>
              {!isSubmitting && (
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              )}
            </button>
          </form>
        </div>

        <footer className="login-footer">
          <p className="login-copyright">© {CURRENT_YEAR} Quatenus MyChoice</p>
          <a className="login-github-link" href="https://github.com/Quatenus-Brasil/quatenus-mychoice" rel="noopener noreferrer" target="_blank">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
              />
            </svg>
            <span>Repositório GitHub</span>
          </a>
        </footer>
      </section>
    </main>
  );
};

export default Login;
