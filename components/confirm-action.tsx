import { ModalCancel, ModalForm } from "./modal-form";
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
  triggerClass,
  icon = "excluir",
  iconOnly = false,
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
  /** Substitui as classes do botão de abertura (para botões com cor própria). */
  triggerClass?: string;
  icon?: IconName;
  iconOnly?: boolean;
  tone?: "danger" | "primary" | "success" | "warning";
}) {
  return (
    <ModalForm
      label={label}
      title={title}
      description={description}
      icon={icon}
      variant={variant}
      triggerClassName={triggerClassName}
      triggerClass={triggerClass}
      iconOnly={iconOnly}
    >
      <form action={action} className="space-y-4">
        {Object.entries(fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <p className="whitespace-normal break-words text-sm leading-relaxed text-slate-600">
          {warning ?? "Esta ação não pode ser desfeita. Confirme para continuar."}
        </p>
        <div className="flex justify-end gap-2">
          <ModalCancel />
          <button
            type="submit"
            className={
              tone === "primary"
                ? buttonPrimary
                : tone === "success"
                  ? "inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
                  : tone === "warning"
                    ? "inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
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
