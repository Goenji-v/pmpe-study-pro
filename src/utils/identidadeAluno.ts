// Apenas para exibição. A matrícula abreviada não substitui o ID da conta.
export async function matriculaAluno(id: string) {
  const origem = new TextEncoder().encode("study-pro:matricula:" + id);
  const resumo = new Uint8Array(await crypto.subtle.digest("SHA-256", origem));
  const hex = Array.from(resumo.subarray(0, 6), byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  return "SP-" + hex.slice(0, 4) + "-" + hex.slice(4, 8) + "-" + hex.slice(8);
}

// Mesmas faixas dos títulos de nível. A escolha de um título na loja não muda a patente.
export const patentes = [
  { nivel: 1, nome: "Soldado" },
  { nivel: 3, nome: "Cabo" },
  { nivel: 7, nome: "Sargento" },
  { nivel: 12, nome: "Tenente" },
  { nivel: 20, nome: "Capitão" },
];

export function patenteAluno(nivel: number) {
  const proxima = patentes.find(item => item.nivel > nivel);
  const atual = patentes.filter(item => item.nivel <= nivel).at(-1) ?? patentes[0];
  return { atual, proxima };
}
