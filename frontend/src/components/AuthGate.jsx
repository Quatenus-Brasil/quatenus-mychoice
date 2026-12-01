import { useAuth } from "../contexts/authContext";

function AuthGate({ children }) {
  const { status, reload, logout } = useAuth();

  if (status === "loading") {
    return (
      <main style={{ padding: "2rem" }}>
        <p>Carregando...</p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main style={{ padding: "2rem" }}>
        <h1>Não foi possível carregar seus dados</h1>
        <p>Verifique sua conexão e tente novamente.</p>
        <button type="button" onClick={reload}>
          Tentar novamente
        </button>{" "}
        <button type="button" onClick={logout}>
          Sair
        </button>
      </main>
    );
  }

  return children;
}

export default AuthGate;
