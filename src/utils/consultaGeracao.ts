export function esperaServidorMs(valor: string | null, agora = Date.now()) {
  if (!valor) return 0;
  const ms = /^\d+$/.test(valor) ? Number(valor) * 1000 : Date.parse(valor) - agora;
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

export class LimiteConsulta extends Error {
  readonly esperaMs: number;
  constructor(esperaMs: number) {
    super("Aguarde antes de consultar a geração novamente.");
    this.esperaMs = esperaMs;
  }
}

/** A próxima consulta só começa após o término da anterior. */
export function acompanharGeracao<T extends { status: string }>(
  buscar: () => Promise<T[]>,
  exibir: (jobs: T[]) => void,
  disponivel: () => boolean,
) {
  let ativo = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let falhas = 0;

  async function consultar() {
    if (!ativo) return;
    let intervalo = 1800;
    if (disponivel()) {
      try {
        const jobs = await buscar();
        if (!ativo) return;
        exibir(jobs);
        falhas = 0;
        if (jobs.length && jobs.every(job => ["concluida", "erro"].includes(job.status))) return;
        if (!jobs.length) intervalo = 5000;
      } catch (erro) {
        intervalo = Math.max(
          Math.min(60_000, 3000 * 2 ** Math.min(falhas++, 5)),
          erro instanceof LimiteConsulta ? Math.max(erro.esperaMs, 30_000) : 0,
        );
      }
    }
    if (ativo && intervalo <= 2_147_483_647) timer = setTimeout(consultar, intervalo);
  }

  void consultar();
  return () => {
    ativo = false;
    clearTimeout(timer);
  };
}
