export type ProgressoMaterial = {
  percentual: number;
  etapa: string;
};

export type InformarProgresso = (progresso: ProgressoMaterial) => void;

// O envio é apenas parte do cadastro. Reservamos o fim da barra para a
// confirmação do arquivo e do registro na biblioteca.
export function progressoTransferencia(enviados: number, total: number): ProgressoMaterial {
  const fracao = total > 0 ? Math.min(1, Math.max(0, enviados / total)) : 0;
  return {
    percentual: 15 + Math.floor(fracao * 70),
    etapa: fracao === 1 ? "Confirmando o envio…" : "Enviando arquivo…",
  };
}

// Adaptador restrito ao POST de arquivo do SDK. O navegador informa os bytes
// enviados, inclusive quando a resposta do servidor ainda está pendente.
export function transporteMaterial(informar: InformarProgresso): typeof fetch {
  return (destino, opcoes) => {
    const corpo = opcoes?.body;
    if (opcoes?.method !== "POST" || !(corpo instanceof FormData) || destino instanceof Request) {
      return fetch(destino, opcoes);
    }
    return new Promise<Response>((resolve, reject) => {
      const envio = new XMLHttpRequest();
      envio.open("POST", String(destino));
      envio.timeout = 300_000;
      new Headers(opcoes.headers).forEach((valor, chave) => envio.setRequestHeader(chave, valor));
      envio.upload.onprogress = (evento) => {
        if (evento.lengthComputable) informar(progressoTransferencia(evento.loaded, evento.total));
      };
      envio.onerror = envio.ontimeout = envio.onabort = () =>
        reject(new Error("Sem confirmação do envio. Verifique a conexão e a biblioteca antes de repetir."));
      envio.onload = () => {
        if (envio.status < 200 || envio.status === 204 || envio.status === 205 || envio.status === 304) {
          reject(new Error("O armazenamento não confirmou o arquivo."));
          return;
        }
        resolve(new Response(envio.responseText, {
          status: envio.status,
          headers: { "Content-Type": envio.getResponseHeader("Content-Type") ?? "application/json" },
        }));
      };
      envio.send(corpo);
    });
  };
}
