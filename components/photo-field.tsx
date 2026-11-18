import { buttonDanger, inputClass, labelClass } from "./ui";
import { EntityPhoto } from "./images";
import { ModalForm } from "./modal-form";

/** Campo reutilizável de foto para usuários, equipamentos e insumos. */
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
  return (
    <div className="sm:col-span-2">
      <label className={labelClass} htmlFor={id}>
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
        <EntityPhoto path={currentPath} alt={alt} rounded={rounded} size="lg" toggleable={false} />
        <div className="min-w-0 flex-1">
          <input
            id={id}
            name="photo"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className={`${inputClass} file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700`}
          />
          <p className="mt-1 text-xs text-slate-500">
            JPG, PNG, WebP ou GIF, até 25 MB. A imagem aparece na listagem e no perfil.
          </p>
        </div>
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
            <div className="mt-4 flex justify-end">
              <button type="submit" className={buttonDanger}>
                Remover foto
              </button>
            </div>
          </ModalForm>
        ) : null}
      </div>
    </div>
  );
}
