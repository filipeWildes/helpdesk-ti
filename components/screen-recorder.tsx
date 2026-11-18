"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { buttonDanger, buttonSecondary } from "./ui";

/**
 * Gravação de tela pelo próprio navegador (getDisplayMedia + MediaRecorder).
 * Não instala extensão, programa externo nem envia a gravação para servidor algum:
 * o arquivo WebM é anexado ao campo de arquivos do chamado.
 */
export function ScreenRecorder({ inputId }: { inputId: string }) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [recordedFile, setRecordedFile] = useState<File | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearInterval(timer.current);
      stream.current?.getTracks().forEach((track) => track.stop());
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function stopTracks() {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (timer.current) window.clearInterval(timer.current);
    timer.current = undefined;
    setRecording(false);
  }

  async function start() {
    setMessage("");
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getDisplayMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMessage("Este navegador não oferece gravação de tela. Use Chrome, Edge ou Firefox atualizado.");
      return;
    }

    try {
      const media = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      stream.current = media;
      chunks.current = [];
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : MediaRecorder.isTypeSupported("video/webm")
          ? "video/webm"
          : "";
      const mediaRecorder = new MediaRecorder(media, mimeType ? { mimeType } : undefined);
      recorder.current = mediaRecorder;

      media.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (mediaRecorder.state !== "inactive") mediaRecorder.stop();
      });

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data);
      };

      mediaRecorder.onstop = () => {
        stopTracks();
        const blob = new Blob(chunks.current, { type: mimeType || "video/webm" });
        if (!blob.size) {
          setMessage("A gravação ficou vazia. Tente novamente.");
          return;
        }
        const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        const file = new File([blob], `gravacao-tela-${stamp}.webm`, { type: blob.type });
        const input = document.getElementById(inputId) as HTMLInputElement | null;
        if (!input) {
          setMessage("Campo de anexos não encontrado.");
          return;
        }
        const transfer = new DataTransfer();
        for (const existing of Array.from(input.files ?? [])) transfer.items.add(existing);
        transfer.items.add(file);
        input.files = transfer.files;

        setRecordedFile(file);
        setPreview((old) => {
          if (old) URL.revokeObjectURL(old);
          return URL.createObjectURL(file);
        });
        setMessage("Gravação pronta e anexada ao chamado.");
      };

      mediaRecorder.start();
      setRecording(true);
      setSeconds(0);
      timer.current = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    } catch (error) {
      stopTracks();
      const name = error instanceof DOMException ? error.name : "";
      setMessage(
        name === "NotAllowedError"
          ? "A gravação foi cancelada ou a permissão de compartilhar tela foi negada."
          : "Não foi possível iniciar a gravação de tela.",
      );
    }
  }

  function stop() {
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
    else stopTracks();
  }

  function remove() {
    const input = document.getElementById(inputId) as HTMLInputElement | null;
    if (input && recordedFile) {
      const transfer = new DataTransfer();
      for (const existing of Array.from(input.files ?? [])) {
        if (existing !== recordedFile) transfer.items.add(existing);
      }
      input.files = transfer.files;
    }
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setRecordedFile(null);
    setMessage("Gravação removida do anexo.");
  }

  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <>
      {recording ? (
        <div className="fixed bottom-4 left-1/2 z-[70] flex w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 items-center gap-3 rounded-xl border border-rose-200 bg-white p-3 shadow-2xl">
          <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-rose-600" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900">Gravando a tela · {clock}</p>
            <p className="truncate text-xs text-slate-500">
              O controle do navegador pode ficar no topo; use este botão para encerrar.
            </p>
          </div>
          <button type="button" onClick={stop} className={`${buttonDanger} shrink-0 px-3 py-1.5 text-xs`}>
            Parar
          </button>
        </div>
      ) : null}

      <fieldset className="mt-3 w-full rounded-xl border border-amber-300 bg-amber-50 p-3">
        <legend className="flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wide text-amber-800">
          <Icon name="alerta" className="h-3.5 w-3.5" />
          Antes de gravar o vídeo
        </legend>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-amber-900">
          <li>Abra em outra aba o sistema, tela ou documento com o problema que deseja mostrar.</li>
          <li>Deixe o problema visível e volte para esta aba para iniciar a gravação.</li>
          <li>Clique em <strong>Gravar tela</strong> e escolha a aba ou a janela do problema.</li>
        </ol>
      </fieldset>

      <div className="mt-2 w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {recording ? (
          <button type="button" onClick={stop} className={`${buttonDanger} px-3 py-1.5 text-xs`}>
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
            Parar gravação · {clock}
          </button>
        ) : (
          <button type="button" onClick={start} className={`${buttonSecondary} px-3 py-1.5 text-xs`}>
            <Icon name="relatorio" className="h-3.5 w-3.5" />
            Gravar tela
          </button>
        )}
          <span className="text-xs leading-relaxed text-slate-500">
            Usa a gravação nativa do navegador; não é necessário instalar programa.
          </span>
          {recordedFile ? (
            <button
              type="button"
              onClick={remove}
              className="self-start text-xs font-medium text-rose-600 hover:text-rose-500"
            >
              Remover gravação
            </button>
          ) : null}
        </div>
        {recording ? (
          <p className="mt-2 text-xs font-medium text-rose-600">
            Gravando a tela. Escolha a janela ou a tela inteira na janela do navegador.
          </p>
        ) : null}
        {preview ? (
          <video
            src={preview}
            controls
            className="mt-3 max-h-32 w-full rounded-md border border-slate-200 bg-slate-900"
          />
        ) : null}
        {message ? (
          <p className={`mt-2 text-xs ${recordedFile ? "text-emerald-700" : "text-slate-600"}`}>
            {message}
          </p>
        ) : null}
      </div>
    </>
  );
}
