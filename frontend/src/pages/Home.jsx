import Cookies from "js-cookie";
import { useNavigate } from "react-router-dom";

const Home = () => {
  const navigate = useNavigate();

  const handleLogout = () => {
    Cookies.remove("token");
    navigate("/login", { replace: true });
  };

  return (
    <main style={{ padding: "2rem" }}>
      <h1>Home</h1>
      <button type="button" onClick={handleLogout}>
        Sair
      </button>
    </main>
  );
};

export default Home;
