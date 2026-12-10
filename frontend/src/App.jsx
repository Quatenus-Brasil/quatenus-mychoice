import Cookies from "js-cookie";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AuthGate from "./components/AuthGate";
import ProtectedRoute from "./components/ProtectedRoute";
import Sidebar from "./components/Sidebar";
import { AuthProvider } from "./contexts/AuthProvider";
import Home from "./pages/Home/Home";
import Chip from "./pages/Chip/Chip";
import Chips from "./pages/Chip/Chips";
import Item from "./pages/Item/Item";
import Items from "./pages/Item/Items";
import Login from "./pages/Login/Login";
import Devices from "./pages/Device/Devices";
import Device from "./pages/Device/Device";
import Accessories from "./pages/Accessory/Accessories";
import Accessory from "./pages/Accessory/Accessory";
import FamiliesBom from "./pages/FamilyBom/FamiliesBom";
import FamilyBom from "./pages/FamilyBom/FamilyBom";
import Combos from "./pages/Combo/Combos";
import Combo from "./pages/Combo/Combo";
import User from "./pages/User/User";
import Users from "./pages/User/Users";
import { ACCESS } from "./config/permissions";

function FamiliesBomRoute() {
  return <FamiliesBom />;
}

function PrivateRoutes() {
  if (!Cookies.get("token")) {
    return <Navigate to="/login" replace />;
  }

  return (
    <AuthProvider>
      <AuthGate>
        <div className="app-shell">
          <Sidebar />
          <div className="app-main">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/combos" element={<Combos />} />
              <Route path="/combos/:code" element={<Combo />} />
              <Route
                path="/bom-familias"
                element={
                  <ProtectedRoute access={ACCESS.bom}>
                    <FamiliesBomRoute />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bom-familias/:code"
                element={
                  <ProtectedRoute access={ACCESS.bom}>
                    <FamilyBom />
                  </ProtectedRoute>
                }
              />
              <Route path="/acessorios" element={<Accessories />} />
              <Route path="/acessorios/:code" element={<Accessory />} />
              <Route path="/dispositivos" element={<Devices />} />
              <Route path="/dispositivos/:code" element={<Device />} />
              <Route path="/chips" element={<Chips />} />
              <Route path="/chips/:code" element={<Chip />} />
              <Route path="/itens" element={<Items />} />
              <Route path="/itens/:code" element={<Item />} />
              <Route
                path="/usuarios"
                element={
                  <ProtectedRoute access={ACCESS.adminOnly}>
                    <Users />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/usuarios/:id"
                element={
                  <ProtectedRoute access={ACCESS.adminOnly}>
                    <User />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </div>
      </AuthGate>
    </AuthProvider>
  );
}

function PublicRoute({ children }) {
  return Cookies.get("token") ? <Navigate to="/" replace /> : children;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />
        <Route path="/*" element={<PrivateRoutes />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
