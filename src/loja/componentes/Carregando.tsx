export default function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return <div className="carregando" role="status" aria-live="polite">{texto}</div>;
}
