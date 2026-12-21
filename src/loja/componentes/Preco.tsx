import { reais } from "../../lib/formato";

export default function Preco({ centavos, originalCentavos, grande = false }: { centavos: number; originalCentavos?: number | null; grande?: boolean }) {
  const promocao = originalCentavos != null && originalCentavos > centavos;
  return (
    <div className="preco">
      <span className="preco-atual" style={grande ? { fontSize: 28 } : undefined}>{reais(centavos)}</span>
      {promocao && <span className="preco-antigo"><span className="sr-only">De </span>{reais(originalCentavos)}</span>}
      {promocao && <span className="selo selo-promo">-{Math.round((1 - centavos / originalCentavos) * 100)}%</span>}
    </div>
  );
}
