import { useEffect, useRef, useState, type FormEvent } from "react";
import { Download, ExternalLink, Paperclip } from "lucide-react";
import { validarArquivo } from "../../utils/arquivoMaterial";

export type AnexoAmostra = { nome: string; arquivo: File } | { nome: string; link: string };

export function ItemAnexo({ item }: { item: AnexoAmostra }) {
  const [caminho, setCaminho] = useState("");
  useEffect(() => {
    if (!("arquivo" in item)) return;
    const url = URL.createObjectURL(item.arquivo);
    setCaminho(url);
    return () => URL.revokeObjectURL(url);
  }, [item]);
  return <div className="amostra-anexo">
    <div><strong>{item.nome}</strong><p>{"arquivo" in item ? item.arquivo.name : item.link}</p></div>
    {"arquivo" in item ?
      <a href={caminho} download={item.arquivo.name}><Download size={18}/>Baixar</a> :
      <a href={item.link} target="_blank" rel="noopener noreferrer"><ExternalLink size={18}/>Abrir</a>}
  </div>;
}

export function FormularioAnexo({ adicionar, cancelar }: {adicionar: (item: AnexoAmostra) => void; cancelar: () => void}) {
  const [arquivo, setArquivo] = useState<File>();
  const [titulo, setTitulo] = useState("");
  const [link, setLink] = useState("");
  const [erro, setErro] = useState("");
  const [modo, setModo] = useState<"arquivo" | "link">("arquivo");
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    campo.current?.focus();
    campo.current?.scrollIntoView({ block:"center" });
  }, []);
  function salvar(evento: FormEvent) {
    evento.preventDefault();
    const nome = titulo.trim();
    if (modo === "arquivo") {
      if (!arquivo) return setErro("Selecione o arquivo que deseja anexar.");
      try { validarArquivo(arquivo); } catch (erro) {
        return setErro(erro instanceof Error ? erro.message : "Não foi possível ler esse arquivo.");
      }
      adicionar({ nome: nome || arquivo.name, arquivo });
    } else {
      let endereco: URL;
      try {
        endereco = new URL(link.trim());
        if (!["http:", "https:"].includes(endereco.protocol)) throw new Error();
      } catch {
        return setErro("Informe um endereço completo que comece com https:// ou http://.");
      }
      adicionar({ nome: nome || endereco.hostname, link: endereco.href });
    }
  }
  return <form className="amostra-acao amostra-form-anexo" onSubmit={salvar} onChange={() => setErro("")}>
    <p>Este teste fica no navegador até recarregar a página. Nenhum arquivo será enviado à nuvem.</p>
    <div className="amostra-tipo">
      <button type="button" aria-pressed={modo === "arquivo"} onClick={() => { setModo("arquivo");setErro(""); }}>Arquivo</button>
      <button type="button" aria-pressed={modo === "link"} onClick={() => { setModo("link");setErro(""); }}>Link</button>
    </div>
    <label>Nome do material<input ref={campo} value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Ex.: Mapa mental" maxLength={100}/></label>
    {modo === "arquivo" ? <>
      <label className="amostra-escolher"><Paperclip size={18}/>{arquivo ? "Trocar arquivo" : "Escolher arquivo"}
        <input type="file" accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp" onChange={e => {
          const selecionado = e.target.files?.[0];
          if (!selecionado) return;
          if (!titulo.trim() || titulo === arquivo?.name.replace(/\.[^.]+$/, "")) setTitulo(selecionado.name.replace(/\.[^.]+$/, ""));
          setArquivo(selecionado);
        }}/>
      </label>
      <span>{arquivo ? arquivo.name : "PDF, Word, TXT ou imagem de até 50 MB"}</span>
    </> : <label>Endereço do link<input inputMode="url" placeholder="https://..." value={link} onChange={e => setLink(e.target.value)}/></label>}
    {erro && <div role="alert">{erro}</div>}
    <button type="submit">Adicionar à amostra</button>
    <button type="button" onClick={cancelar}>Cancelar</button>
  </form>;
}
