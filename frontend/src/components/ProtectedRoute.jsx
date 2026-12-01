import { Navigate } from "react-router-dom";
import { useAuth } from "../contexts/authContext";

// Deve ficar dentro de <AuthGate>, que garante que o usuário já foi carregado.
function ProtectedRoute({ access, children }) {
  const { can } = useAuth();
  return can(access) ? children : <Navigate to="/" replace />;
}

export default ProtectedRoute;
