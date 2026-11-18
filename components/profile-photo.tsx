"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { updateProfilePhotoAction } from "@/lib/actions";
import { ConfirmAction } from "./confirm-action";
import { EntityPhoto } from "./images";
import { Icon } from "./icons";
import { buttonPrimary, buttonSecondary } from "./ui";

const PREVIEW = 240;
const OUTPUT = 512;

/**
 * Desenha a imagem cobrindo o quadro, com zoom e deslocamento.
 * A pré-visualização é recortada em círculo, igual à miniatura do perfil; a
 * imagem salva continua quadrada para o avatar circular não perder cantos.
 */
function paint(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  zoom: number,
  offset: { x: number; y: number },
  size: number,
  circular = false,
) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const ratio = size / PREVIEW;
  context.clearRect(0, 0, size, size);
  context.save();
  if (circular) {
    context.beginPath();
    context.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    context.clip();
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, size, size);
  const cover = Math.max(size / image.naturalWidth, size / image.naturalHeight);
  const scale = cover * zoom;
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  context.drawImage(
    image,
    (size - width) / 2 + offset.x * ratio,
    (size - height) / 2 + offset.y * ratio,
    width,
    height,
  );
  context.restore();
}

/** Limita o deslocamento para a imagem nunca deixar buraco no quadro. */
function clampOffset(
  image: HTMLImageElement,
  zoom: number,
  offset: { x: number; y: number },
) {
  const cover = Math.max(PREVIEW / image.naturalWidth, PREVIEW / image.naturalHeight);
  const width = image.naturalWidth * cover * zoom;
  const height = image.naturalHeight * cover * zoom;
  const maxX = Math.max(0, (width - PREVIEW) / 2);
  const maxY = Math.max(0, (height - PREVIEW) / 2);
  return {
    x: Math.min(maxX, Math.max(-maxX, offset.x)),
    y: Math.min(maxY, Math.max(-maxY, offset.y)),
  };
}

/**
 * Troca da foto do perfil em modal: envia o arquivo, mostra a pré-visualização
 * e permite redimensionar/posicionar antes de salvar (o recorte vai quadrado).
 */
export function ProfilePhoto({
  currentPath,
  name,
}: {
  currentPath?: string | null;
  name: string;
}) {
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; y: number; offset: { x: number; y: number } } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = PREVIEW;
    canvas.height = PREVIEW;
    if (image) paint(canvas, image, zoom, offset, PREVIEW, true);
  }, [image, zoom, offset, open]);

  const close = useCallback(() => {
    setOpen(false);
    setSaving(false);
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
    setImage(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  function chooseFile(file: File | undefined) {
    setError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Escolha um arquivo de imagem (JPG, PNG, WebP ou GIF).");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError("A imagem deve ter no máximo 25 MB.");
      return;
    }
    const url = URL.createObjectURL(file);
    const loaded = new Image();
    loaded.onload = () => {
      setImage(loaded);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      URL.revokeObjectURL(url);
    };
    loaded.onerror = () => {
      setError("Não foi possível ler esta imagem. Tente outro arquivo.");
      URL.revokeObjectURL(url);
    };
    loaded.src = url;
  }

  function onPointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!image) return;
    drag.current = { x: event.clientX, y: event.clientY, offset };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!image || !drag.current) return;
    const next = {
      x: drag.current.offset.x + (event.clientX - drag.current.x),
      y: drag.current.offset.y + (event.clientY - drag.current.y),
    };
    setOffset(clampOffset(image, zoom, next));
  }

  function onPointerUp() {
    drag.current = null;
  }

  function changeZoom(value: number) {
    setZoom(value);
    if (image) setOffset((current) => clampOffset(image, value, current));
  }

  function save() {
    const input = fileRef.current;
    const form = formRef.current;
    const selected = input?.files?.[0];
    if (!input || !form || !image || !selected) return;
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    paint(canvas, image, zoom, offset, OUTPUT);
    setSaving(true);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setSaving(false);
          setError("Não foi possível preparar a imagem. Tente novamente.");
          return;
        }
        const data = new DataTransfer();
        data.items.add(new File([blob], "perfil.jpg", { type: "image/jpeg" }));
        input.files = data.files;
        form.requestSubmit();
      },
      "image/jpeg",
      0.92,
    );
  }

  return (
    <>
      <div className="flex items-center gap-3">
        <EntityPhoto path={currentPath} alt={name} rounded size="lg" toggleable={false} />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={buttonSecondary}
        >
          <Icon name="editar" className="h-4 w-4" />
          Trocar foto
        </button>
        {currentPath ? (
          <ConfirmAction
            action={updateProfilePhotoAction}
            fields={{ remove_photo: "1" }}
            title="Remover foto do perfil"
            description={name}
            label="Remover foto"
            confirmLabel="Remover foto"
            warning="A foto atual será removida do seu perfil e do menu. Você pode enviar outra quando quiser."
            icon="excluir"
            triggerClassName="text-xs font-medium text-rose-600 hover:text-rose-500"
          />
        ) : null}
      </div>

      {open ? (
        <div
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Trocar foto do perfil"
            className="modal-panel my-6 flex max-h-[calc(100dvh-3rem)] w-full max-w-lg flex-col rounded-xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Trocar foto</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Escolha a imagem, ajuste o tamanho e arraste para enquadrar.
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Fechar"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <Icon name="fechar" className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
              <form ref={formRef} action={updateProfilePhotoAction} className="space-y-4">
                <div>
                  <label
                    htmlFor="profile-photo-file"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Imagem
                  </label>
                  <input
                    ref={fileRef}
                    id="profile-photo-file"
                    name="photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(event) => chooseFile(event.target.files?.[0])}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    JPG, PNG, WebP ou GIF, até 25 MB. A imagem é salva quadrada.
                  </p>
                </div>

                <div>
                  <p className="mb-1.5 text-sm font-medium text-slate-700">Pré-visualização</p>
                  {image ? (
                    <>
                      <canvas
                        ref={canvasRef}
                        width={PREVIEW}
                        height={PREVIEW}
                        onPointerDown={onPointerDown}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                        data-photo-round="true"
                        className="mx-auto block h-60 w-60 cursor-move touch-none rounded-full border border-slate-200 bg-slate-100"
                      />
                      <div className="mx-auto mt-3 max-w-xs">
                        <label
                          htmlFor="photo-zoom"
                          className="flex items-center justify-between text-xs font-medium text-slate-600"
                        >
                          Tamanho
                          <span className="font-mono text-slate-500">
                            {Math.round(zoom * 100)}%
                          </span>
                        </label>
                        <input
                          id="photo-zoom"
                          type="range"
                          min={1}
                          max={3}
                          step={0.05}
                          value={zoom}
                          onChange={(event) => changeZoom(Number(event.target.value))}
                          className="mt-1 w-full accent-indigo-600"
                        />
                        <p className="mt-1 text-center text-xs text-slate-500">
                          Arraste a imagem para ajustar o enquadramento.
                        </p>
                      </div>
                    </>
                  ) : (
                    <div className="mx-auto flex h-60 w-60 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-center">
                      {currentPath ? (
                        <>
                          {/* Prévia da foto atual antes de escolher a nova. */}
                          <img
                            src={currentPath}
                            alt={name}
                            data-photo-round="true"
                            className="h-32 w-32 rounded-full border border-slate-200 object-cover"
                          />
                          <p className="px-4 text-xs text-slate-500">
                            Esta é a foto atual. Escolha um arquivo para substituí-la.
                          </p>
                        </>
                      ) : (
                        <>
                          <span
                            data-photo-round="true"
                            className="grid h-16 w-16 place-items-center rounded-full bg-slate-100 text-slate-400"
                          >
                            <Icon name="usuarios" className="h-6 w-6" />
                          </span>
                          <p className="px-4 text-xs text-slate-500">
                            Nenhuma foto ainda. Escolha um arquivo para ver a pré-visualização.
                          </p>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {error ? (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                    {error}
                  </p>
                ) : null}

                <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                  <button type="button" onClick={close} className={buttonSecondary}>
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={save}
                    disabled={!image || saving}
                    className={buttonPrimary}
                  >
                    <Icon name="check" className="h-4 w-4" />
                    {saving ? "Salvando…" : "Salvar foto"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
