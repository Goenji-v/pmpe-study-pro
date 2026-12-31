// Conferência local da senha inteira. Não envia, registra ou transforma a senha usada no login.
export const minimoSenhaNova = 15;
export const dicaSenhaNova = `Use pelo menos ${minimoSenhaNova} caracteres. Experimente uma frase só sua.`;

const comuns = new Set([
  "password", "senha", "senhasecreta",
  "minhasenha", "minhasenhasecreta", "senhadeacesso",
  "studypro", "studypropmpe", "resumodoconcurseiro", "administrador",
  "qwertyuiopasdfghjkl", "iloveyou", "deusefiel",
]);

export function erroSenhaNova(senha: string, email = ""): string | null {
  if (Array.from(senha.trim()).length < minimoSenhaNova) return dicaSenhaNova;
  const simples = (texto: string) => texto.normalize("NFKD").toLowerCase()
    .replace(/[\p{M}\p{P}\p{Z}\s]/gu, "");
  const chave = simples(senha);
  const usuario = simples(email.split("@")[0]);
  const base = chave.replace(/[0-9]+$/, "");
  const previsivel = !chave || chave === simples(email) || chave === usuario ||
    (usuario.length >= 4 && base === usuario) || comuns.has(chave) || comuns.has(base) ||
    /^(\S{1,8})\1+$/u.test(chave) ||
    ["0123456789", "9876543210", "abcdefghijklmnopqrstuvwxyz", "qwertyuiopasdfghjklzxcvbnm"]
      .some(seq => chave.length >= 8 && seq.repeat(Math.ceil(chave.length / seq.length) + 1).includes(chave));
  if (previsivel) return "Essa senha é fácil de adivinhar. Escolha uma frase diferente do seu e-mail, sem sequências ou repetições previsíveis.";
  return null;
}
