type Campo = HTMLInputElement | HTMLTextAreaElement;

function aceitaMaiusculas(alvo: EventTarget | null): alvo is Campo {
  if (!(alvo instanceof HTMLTextAreaElement) &&
      !(alvo instanceof HTMLInputElement && (alvo.type === "text" || alvo.type === "search"))) {
    return false;
  }
  // O botão de mostrar senha troca o tipo para text, mas mantém o autocomplete.
  return !alvo.readOnly && !alvo.disabled && !alvo.hasAttribute("data-manter-caixa") &&
    !/password|one-time-code|username|email|url/i.test(alvo.autocomplete) &&
    !/^(email|url|numeric|decimal|tel)$/.test(alvo.inputMode);
}

// Preserva links e e-mails colados junto com anotações, inclusive caminhos e parâmetros.
export function maiusculasDoTrecho(valor: string, inicio: number, fim: number) {
  const trecho = valor.slice(inicio, fim);
  const prefixo = valor.slice(0, inicio).match(/\S+$/u)?.[0] ?? "";
  const sufixo = valor.slice(fim).match(/^\S+/u)?.[0] ?? "";
  return trecho.replace(/\S+/gu, (palavra: string, indice: number) => {
    const completa = (indice === 0 ? prefixo : "") + palavra +
      (indice + palavra.length === trecho.length ? sufixo : "");
    if (/(?:https?:\/\/|www\.|mailto:|@)/iu.test(completa)) return palavra;
    return palavra.toLocaleUpperCase("pt-BR");
  });
}

function converterInsercao(campo: Campo, dados: string | null, inicioAnterior?: number) {
  const fim = campo.selectionEnd;
  if (fim === null || !fim || campo.selectionStart !== fim) return false;
  const valor = campo.value;
  const inicio = dados && valor.slice(0, fim).endsWith(dados)
    ? fim - dados.length : Math.min(inicioAnterior ?? 0, fim);
  const trecho = maiusculasDoTrecho(valor, inicio, fim);
  if (trecho === valor.slice(inicio, fim)) return false;
  if (campo.maxLength >= 0 && valor.length + trecho.length - (fim - inicio) > campo.maxLength) return false;
  // O setter de value do React atualizaria o rastreador antes do onChange.
  campo.setRangeText(trecho, inicio, fim, "end");
  return true;
}

export function ativarMaiusculas() {
  const inicios = new WeakMap<Campo, number>();
  document.addEventListener("beforeinput", (evento) => {
    const campo = evento.target;
    if (aceitaMaiusculas(campo)) inicios.set(campo, campo.selectionStart ?? 0);
  }, true);

  document.addEventListener("input", (evento) => {
    const campo = evento.target;
    if (!aceitaMaiusculas(campo) || !(evento instanceof InputEvent)) return;
    const inicio = inicios.get(campo);
    inicios.delete(campo);
    if (evento.isComposing || !evento.inputType.startsWith("insert")) return;
    converterInsercao(campo, evento.data, inicio);
  }, true);

  // Teclados que compõem acentos e palavras precisam terminar antes da conversão.
  document.addEventListener("compositionend", (evento) => {
    const campo = evento.target;
    if (evento.data && aceitaMaiusculas(campo) && converterInsercao(campo, evento.data)) {
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }, true);
}
