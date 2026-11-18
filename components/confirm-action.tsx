import { ModalForm } from "./modal-form";
import type { IconName } from "./icons";
import { buttonPrimary } from "./ui";

/**
 * Ação destrutiva com confirmação em modal. Recebe a server action e os campos
 * ocultos necessários (id do registro).
 */
export function ConfirmAction({
  action,
  fields,
  title,
  description,
  label = "Excluir",
  confirmLabel = "Excluir",
  warning,
  variant = "link",
  triggerClassName = "",
  icon = "excluir",
  tone = "danger",
}: {
  action: (formData: FormData) => Promise<void>;
  fields: Record<string, string | number>;
  title: string;
  description?: string;
  label?: string;
  confirmLabel?: string;
  warning?: string;
  variant?: "primary" | "secondary" | "link";
  triggerClassName?: string;
  icon?: IconName;
  tone?: "danger" | "primary";
}) {
  return (
    <ModalForm
      label={label}
      title={title}
      description={description}
      icon={icon}
      variant={variant}
      triggerClassName={triggerClassName}
    >
      <form action={action} className="space-y-4">
        {Object.entries(fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <p className="text-sm text-slate-600">
          {warning ?? "Esta ação não pode ser desfeita. Confirme para continuar."}
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="submit"
            className={
              tone === "primary"
                ? buttonPrimary
                : "inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
            }
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </ModalForm>
  );
}
