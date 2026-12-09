"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { buttonDanger, buttonPrimary, buttonSecondary, inputClass, labelClass } from "./ui";
import { EntityPhoto } from "./images";
import { Icon } from "./icons";
import { ModalCancel, ModalForm } from "./modal-form";
import { useBodyScrollLock } from "./use-body-scroll-lock";

const PREVIEW = 240;
const ZOOM_MAX = 3;

/**
 * Desenha a imagem cobrindo o quadro, com zoom e deslocamento.
 * O recorte é sempre quadrado; a pré-visualização acompanha o formato da
 * miniatura (círculo para usuários, quadrado arredondado para os demais).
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
 * Campo reutilizável de foto para usuários, equipamentos, impressoras e insumos.
 * A imagem escolhida abre em uma janela de pré-visualização onde pode ser
 * ampliada e arrastada; o recorte quadrado substitui o arquivo do formulário.
 */
export function PhotoField({
  currentPath,
  alt,
  id,
  label = "Foto",
  rounded = false,
}: {
  currentPath?: string | null;
  alt: string;
  id: string;
  label?: string;
  rounded?: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Imagem em tamanho real: fundo escuro esmaecido, só a foto e o X.
  const [fullOpen, setFullOpen] = useState(false);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; y: number; offset: { x: number; y: number } } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!fullOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFullOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [fullOpen]);

  useBodyScrollLock(open || fullOpen);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = PREVIEW;
    canvas.height = PREVIEW;
    if (image) paint(canvas, image, zoom, offset, PREVIEW, rounded);
  }, [image, zoom, offset, open, rounded]);

  // Libera as prévias criadas no navegador ao desmontar o campo.
  const previewRef = useRef<string | null>(null);
  previewRef.current = preview;
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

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
      setOpen(true);
      URL.revokeObjectURL(url);
    };
    loaded.onerror = () => {
      setError("Não foi possível ler esta imagem. Tente outro arquivo.");
      URL.revokeObjectURL(url);
    };
    loaded.src = url;
  }

  function openPicker() {
    const input = fileRef.current;
    if (!input) return;
    input.click();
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

  function apply() {
    const input = fileRef.current;
    if (!input || !image) return;
    const size = rounded ? 512 : 1024;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    paint(canvas, image, zoom, offset, size);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("Não foi possível preparar a imagem. Tente novamente.");
          return;
        }
        const data = new DataTransfer();
        data.items.add(new File([blob], `foto-${id}.jpg`, { type: "image/jpeg" }));
        input.files = data.files;
        if (preview) URL.revokeObjectURL(preview);
        setPreview(URL.createObjectURL(blob));
        setError(null);
        setOpen(false);
      },
      "image/jpeg",
      0.92,
    );
  }

  return (
    <div className="sm:col-span-2">
      <span className={labelClass}>{label}</span>
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
        {preview ?? currentPath ? (
          <button
            type="button"
            onClick={() => setFullOpen(true)}
            title="Ver imagem em tamanho real"
            aria-label={`Ver imagem de ${alt} em tamanho real`}
            className="shrink-0 cursor-zoom-in"
          >
            <EntityPhoto
              path={preview ?? currentPath}
              alt={alt}
              rounded={rounded}
              size="lg"
              toggleable={false}
            />
          </button>
        ) : (
          <EntityPhoto path={null} alt={alt} rounded={rounded} size="lg" toggleable={false} />
        )}
        <div className="min-w-0 flex-1">
          <input
            ref={fileRef}
            id={id}
            name="photo"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(event) => chooseFile(event.target.files?.[0])}
            className="hidden"
          />
          <p className="text-xs text-slate-500">
            JPG, PNG, WebP ou GIF, até 25 MB. Você vê a pré-visualização e pode ajustar o
            tamanho e o enquadramento antes de salvar.
          </p>
          {error ? (
            <p className="mt-1 text-xs font-medium text-rose-700">{error}</p>
          ) : null}
        </div>
        <div className="ml-auto flex shrink-0 flex-col items-end gap-2">
          <button
            id={`${id}-choose`}
            type="button"
            onClick={openPicker}
            className={`${buttonSecondary} px-2.5 py-1.5 text-xs`}
          >
            <Icon name="editar" className="h-3.5 w-3.5" />
            {preview || currentPath ? "Trocar foto" : "Escolher foto"}
          </button>
          {preview ? (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
            >
              <Icon name="editar" className="h-3.5 w-3.5" />
              Ajustar enquadramento
            </button>
          ) : null}
          {currentPath ? (
            <ModalForm
              label="Remover foto"
              title="Remover foto"
              description={`Remover a foto de ${alt}?`}
              icon="excluir"
              variant="secondary"
              triggerClassName="px-2.5 py-1.5 text-xs"
            >
              <input type="hidden" name="remove_photo" value="1" />
              <p className="text-sm text-slate-600">
                A foto atual será removida ao confirmar. Esta ação não pode ser desfeita.
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <ModalCancel />
                <button type="submit" className={buttonDanger}>
                  Remover foto
                </button>
              </div>
            </ModalForm>
          ) : null}
        </div>
      </div>

      {fullOpen && (preview ?? currentPath) ? (
        <div
          role="presentation"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4"
        >
          <button
            type="button"
            onClick={() => setFullOpen(false)}
            aria-label="Fechar"
            title="Fechar"
            className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-lg bg-white/10 text-white transition hover:bg-white/20"
          >
            <Icon name="fechar" className="h-5 w-5" />
          </button>
          <img
            src={preview ?? currentPath ?? ""}
            alt={alt}
            className="max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)] rounded-lg object-contain shadow-2xl"
          />
        </div>
      ) : null}

      {open ? (
        <div
          role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={label}
            className="modal-panel my-auto flex max-h-[calc(100dvh-4rem)] w-full max-w-md flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{label}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Ajuste o tamanho e arraste a imagem para enquadrar.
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

            <div className="modal-scroll min-h-0 flex-1 px-6 py-5">
              <div>
                <p className="mb-1.5 text-sm font-medium text-slate-700">Pré-visualização</p>
                {image ? (
                  <div className="space-y-3">
                    <div className="flex justify-center">
                      <canvas
                        ref={canvasRef}
                        width={PREVIEW}
                        height={PREVIEW}
                        onPointerDown={onPointerDown}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                        {...(rounded ? { "data-photo-round": "true" } : {})}
                        className={`block h-60 w-60 cursor-move touch-none border border-slate-200 bg-slate-100 ${
                          rounded ? "rounded-full" : "rounded-lg"
                        }`}
                      />
                    </div>
                    <div className="mx-auto max-w-xs">
                      <label
                        htmlFor={`${id}-zoom`}
                        className="flex items-center justify-between text-xs font-medium text-slate-600"
                      >
                        Tamanho
                        <span className="font-mono text-slate-500">
                          {Math.round(zoom * 100)}%
                        </span>
                      </label>
                      <input
                        id={`${id}-zoom`}
                        type="range"
                        min={1}
                        max={ZOOM_MAX}
                        step={0.05}
                        value={zoom}
                        onChange={(event) => changeZoom(Number(event.target.value))}
                        className="mt-1 w-full accent-indigo-600"
                      />
                      <div className="mt-2 flex justify-center">
                        <button
                          type="button"
                          onClick={openPicker}
                          className="text-xs font-medium text-indigo-600 hover:text-indigo-500"
                        >
                          Escolher outra imagem
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">
                    Escolha uma imagem para ver a pré-visualização.
                  </p>
                )}
              </div>

              {error ? (
                <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  {error}
                </p>
              ) : null}

              <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-4">
                <ModalCancel onClose={() => setOpen(false)} />
                <button
                  type="button"
                  onClick={apply}
                  disabled={!image}
                  className={buttonPrimary}
                >
                  <Icon name="check" className="h-4 w-4" />
                  Aplicar foto
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
