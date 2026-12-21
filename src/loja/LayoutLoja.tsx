import { Suspense, useEffect } from "react";
import { Outlet, ScrollRestoration } from "react-router-dom";
import Cabecalho from "./componentes/Cabecalho";
import Rodape from "./componentes/Rodape";
import GavetaCarrinho from "./componentes/GavetaCarrinho";
import AvisoIdade from "./componentes/AvisoIdade";
import BannerCookies from "./componentes/BannerCookies";
import Carregando from "./componentes/Carregando";
import "./loja.css";

export default function LayoutLoja() {
  useEffect(() => {
    document.body.classList.add("corpo-loja");
    return () => document.body.classList.remove("corpo-loja");
  }, []);
  return (
    <div className="inniger-home">
      <a className="pular-conteudo" href="#conteudo">Pular para o conteúdo</a>
      <Cabecalho />
      <main id="conteudo">
        <Suspense fallback={<Carregando />}><Outlet /></Suspense>
      </main>
      <Rodape />
      <GavetaCarrinho />
      <BannerCookies />
      <AvisoIdade />
      <ScrollRestoration />
    </div>
  );
}
