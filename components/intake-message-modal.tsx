"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";
import { useBodyScrollLock } from "./use-body-scroll-lock";

/**
 * Leitura da mensagem que a IA analisou: abrir pelo título na lista evita sair da
 * caixa de entrada para conferir o conteúdo do e-mail.
 */
export function IntakeMessageModal({
  subject,
  sender,
  receivedAt,
  body,
  historyUrl,
  label = "do e-mail",
}: {
  subject: string;
  sender: string;
  receivedAt: string;
  body: string;
  /** Endereço que devolve a conversa do dia; no WhatsApp, substitui o corpo salvo. */
  historyUrl?: string;
  /** Nome da origem no botão e no título da janela (e-mail, chat, WhatsApp). */
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useBodyScrollLock(open);

  const openModal = () => {
    setOpen(true);
    if (!historyUrl || history !== null || loading) return;
    setLoading(true);
    fetch(historyUrl, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { text?: string } | null) => setHistory(data?.text ?? ""))
      .catch(() => setHistory(""))
      .finally(() => setLoading(false));
  };

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="block max-w-full truncate text-left font-medium text-slate-800 transition hover:text-indigo-700 hover:underline"
        title={`Ler ${label}: ${subject || "(sem assunto)"}`}
      >
        {subject || "(sem assunto)"}
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              role="presentation"
              className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Leitura ${label}`}
                className="modal-panel my-auto flex max-h-[calc(100dvh-4rem)] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
              >
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-bold text-slate-900">
                      {subject || "(sem assunto)"}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      {sender || "remetente sem e-mail no cadastro"}
                      {receivedAt ? ` · ${receivedAt}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Fechar"
                    title="Fechar"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    <Icon name="fechar" className="h-4 w-4" />
                  </button>
                </div>

                <div className="modal-scroll min-h-0 flex-1 px-6 py-5 text-sm leading-relaxed text-slate-700">
                  {historyUrl ? (
                    <>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Conversa do dia
                        {receivedAt ? ` · ${receivedAt}` : ""}
                      </p>
                      <div className="whitespace-pre-wrap">
                        {loading
                          ? "Carregando a conversa do dia…"
                          : history || "Nenhuma mensagem deste contato no dia da mensagem."}
                      </div>
                    </>
                  ) : (
                    <div className="whitespace-pre-wrap">
                      {body || "O conteúdo desta mensagem não foi guardado na análise."}
                    </div>
                  )}
                </div>

                <div className="flex justify-end border-t border-slate-200 px-6 py-4">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
