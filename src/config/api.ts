const urlConfigurada =
  import.meta.env.VITE_API_URL?.trim();

const fallbackProducao =
  "https://pmpe-study-pro-api.onrender.com";

const fallbackLocal =
  `http://${window.location.hostname}:3001`;

if (import.meta.env.VITE_STUDY_PRO_STAGING_GUARD === "1" &&
    urlConfigurada !== "https://pmpe-study-pro-api-staging.onrender.com") {
  throw new Error("Prévia bloqueada: API de staging obrigatória.");
}

export const API_BASE_URL =
  urlConfigurada ||
  (import.meta.env.PROD
    ? fallbackProducao
    : fallbackLocal);

export function criarUrlApi(caminho: string) {
  const rota = caminho.startsWith("/")
    ? caminho
    : `/${caminho}`;

  return `${API_BASE_URL}${rota}`;
}
