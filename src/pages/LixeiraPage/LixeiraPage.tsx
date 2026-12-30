import Lixeira from "../../components/Lixeira";
import "./LixeiraPage.css";

export default function LixeiraPage() {
  return (
    <section className="lixeira-page">
      <header>
        <span>ORGANIZAÇÃO</span>
        <h1>Lixeira</h1>
      </header>
      <Lixeira pagina />
    </section>
  );
}
