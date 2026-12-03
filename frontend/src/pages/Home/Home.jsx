import "./Home.css";

const Home = () => {
  return (
    <main className="home-page">
      <section className="home-empty" aria-labelledby="home-empty-title">
        <svg className="home-tumbleweed-scene" viewBox="0 0 480 200" aria-hidden="true" focusable="false">

          <path className="home-ground-dune" d="M0 168 Q60 156 120 166 T240 164 T360 168 T480 162 V200 H0 Z" />
          <path className="home-ground-line" d="M0 168 Q60 156 120 166 T240 164 T360 168 T480 162" />
          <g className="home-pebbles">
            <ellipse cx="86" cy="182" rx="5" ry="2.5" />
            <ellipse cx="96" cy="184" rx="3" ry="1.5" />
            <ellipse cx="372" cy="180" rx="6" ry="2.5" />
          </g>

          <g className="home-tw-travel">
            <ellipse className="home-tw-shadow" cx="0" cy="170" rx="26" ry="3.5" />
            <g className="home-tw-bounce">
              <g className="home-tw-spin">
                <g className="home-tw-body">
                  <circle r="30" strokeDasharray="38 6 22 5 50 8 30 6" />
                  <ellipse rx="30" ry="12" />
                  <ellipse rx="30" ry="12" transform="rotate(60)" />
                  <ellipse rx="30" ry="12" transform="rotate(120)" />
                  <ellipse rx="21" ry="30" transform="rotate(30)" />
                  <path d="M-24 -8 Q-8 -20 6 -10 T26 -4" />
                  <path d="M-20 14 Q-4 4 10 16 T24 10" />
                  <path d="M-6 -26 Q4 -8 -4 8 T4 26" />
                </g>
              </g>
            </g>
          </g>
        </svg>

        <h1 id="home-empty-title">Ainda nada aqui...</h1>
        <p>No futuro, outros menus irão aparecer aqui.</p>
      </section>
    </main>
  );
};

export default Home;
