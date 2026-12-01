import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Cookies from "js-cookie";
import { canAccess } from "../config/permissions";
import api from "../services/api";
import { AuthContext } from "./authContext";

// Deve ser usado dentro de rotas privadas: carrega o usuário logado (/user/me) ao montar.
export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading"); // "loading" | "ready" | "error"
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    api
      .get("/user/me")
      .then((response) => {
        if (cancelled) return;
        setUser(response.data?.result ?? null);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setStatus("loading");
    setAttempt((current) => current + 1);
  }, []);

  const logout = useCallback(() => {
    Cookies.remove("token");
    navigate("/login", { replace: true });
  }, [navigate]);

  const value = useMemo(
    () => ({
      user,
      status,
      reload,
      logout,
      can: (rule) => canAccess(user, rule),
    }),
    [user, status, reload, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
