import type { ConfiguracaoBackend } from "../../config/ambiente";
import type { OpcaoFrete } from "../../types/loja";

/* =========================================================
   MELHOR ENVIO - COTAÇÃO DE FRETE
   Plataforma gratuita (sem mensalidade); paga-se apenas a
   etiqueta gerada. A cotação via API não tem custo.
   Documentação: https://docs.melhorenvio.com.br
========================================================= */

export interface VolumeCotacao {
  pesoGramas: number;
  alturaCm: number;
  larguraCm: number;
  comprimentoCm: number;
  valorCentavos: number;
  quantidade: number;
}

interface RespostaServico {
  id: number;
  name: string;
  price?: string;
  custom_price?: string;
  delivery_range?: { min: number; max: number };
  custom_delivery_range?: { min: number; max: number };
  company?: { name: string };
  error?: string;
}

export async function cotarMelhorEnvio(
  config: ConfiguracaoBackend,
  cepDestino: string,
  volumes: VolumeCotacao[],
  diasManuseio: number,
): Promise<OpcaoFrete[]> {
  const me = config.frete.melhorEnvio;
  if (!me.token || config.frete.cepOrigem.length !== 8) return [];
  const base = me.ambiente === "producao" ? "https://melhorenvio.com.br" : "https://sandbox.melhorenvio.com.br";

  const controlador = new AbortController();
  const timer = setTimeout(() => controlador.abort(), 8_000);
  try {
    const resposta = await fetch(`${base}/api/v2/me/shipment/calculate`, {
      method: "POST",
      signal: controlador.signal,
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Authorization": `Bearer ${me.token}`,
        "User-Agent": `Inniger (${me.emailContato})`,
      },
      body: JSON.stringify({
        from: { postal_code: config.frete.cepOrigem },
        to: { postal_code: cepDestino },
        products: volumes.map((v, indice) => ({
          id: String(indice + 1),
          width: Math.max(11, v.larguraCm),
          height: Math.max(2, v.alturaCm),
          length: Math.max(16, v.comprimentoCm),
          weight: Math.max(0.05, v.pesoGramas / 1000),
          insurance_value: v.valorCentavos / 100,
          quantity: v.quantidade,
        })),
        options: { receipt: false, own_hand: false },
        services: me.servicos,
      }),
    });
    if (!resposta.ok) return [];
    const servicos = (await resposta.json()) as RespostaServico[];
    return servicos
      .filter((s) => !s.error && (s.custom_price ?? s.price))
      .map((s) => {
        const valor = Math.round(Number(s.custom_price ?? s.price) * 100);
        const prazo = s.custom_delivery_range ?? s.delivery_range ?? { min: 3, max: 10 };
        return {
          id: `melhorenvio:${s.id}`,
          provedor: "melhorenvio" as const,
          nome: s.name,
          transportadora: s.company?.name ?? "Transportadora",
          valorCentavos: valor,
          valorOriginalCentavos: valor,
          prazoMinDias: prazo.min + diasManuseio,
          prazoMaxDias: prazo.max + diasManuseio,
          servicoExterno: String(s.id),
        };
      });
  } catch {
    // Falha externa não impede o checkout: as opções da tabela continuam válidas.
    return [];
  } finally {
    clearTimeout(timer);
  }
}
