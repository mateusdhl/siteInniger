import { Heart } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useFavoritos } from "../favoritos";

export default function BotaoFavorito({ produtoId, comTexto = false }: { produtoId: string; comTexto?: boolean }) {
  const { favoritos, alternar, disponivel } = useFavoritos();
  const navegar = useNavigate();
  const ativo = favoritos.has(produtoId);
  return (
    <button
      type="button"
      className={comTexto ? "btn btn-secundario" : "btn-icone botao-favorito"}
      aria-pressed={ativo}
      aria-label={ativo ? "Remover dos favoritos" : "Adicionar aos favoritos"}
      onClick={() => (disponivel ? void alternar(produtoId) : navegar("/login", { state: { voltar: location.pathname } }))}
    >
      <Heart size={18} fill={ativo ? "currentColor" : "none"} />
      {comTexto && (ativo ? "Nos favoritos" : "Favoritar")}
    </button>
  );
}
