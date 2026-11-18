"use client";

import { useEffect, useState } from "react";
import { suggestSubject } from "@/lib/triage";

/**
 * Mostra o título que a triagem vai gerar quando o campo de assunto fica vazio.
 * Só espelha as regras locais para dar retorno imediato; a classificação definitiva
 * (com IA, quando configurada) acontece no servidor ao abrir o chamado.
 */
export function AutoSubjectPreview() {
  const [description, setDescription] = useState("");
  const [subject, setSubject] = useState("");

  useEffect(() => {
    const descriptionInput = document.getElementById("description") as HTMLTextAreaElement | null;
    const subjectInput = document.getElementById("subject") as HTMLInputElement | null;

    const sync = () => {
      setDescription(descriptionInput?.value ?? "");
      setSubject(subjectInput?.value ?? "");
    };

    descriptionInput?.addEventListener("input", sync);
    subjectInput?.addEventListener("input", sync);
    sync();

    return () => {
      descriptionInput?.removeEventListener("input", sync);
      subjectInput?.removeEventListener("input", sync);
    };
  }, []);

  if (!description.trim()) {
    return <p className="mt-1 text-xs text-slate-500">O título é gerado a partir do texto acima.</p>;
  }

  const typed = subject.trim();
  return (
    <p className="mt-1 text-xs text-slate-500">
      {typed ? "Título definido por você: " : "Título automático: "}
      <span className="font-medium text-slate-700">
        {typed || suggestSubject(description)}
      </span>
    </p>
  );
}
