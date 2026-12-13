import { changePasswordAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { listTeams } from "@/lib/queries";
import {
  Card,
  PageHeader,
  RoleBadge,
  buttonPrimary,
  inputClass,
  labelClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { EntityPhoto } from "@/components/images";
import { ProfilePhoto } from "@/components/profile-photo";
import { ModalCancel, ModalForm } from "@/components/modal-form";
import { BrowserAlertsToggle } from "@/components/browser-alerts-toggle";

/** Modal de troca de senha, posicionado no topo do quadro do perfil. */
function ChangePasswordButton({ defaultOpen }: { defaultOpen: boolean }) {
  return (
    <ModalForm
      label="Trocar senha"
      title="Trocar senha"
      description="Use pelo menos 6 caracteres. Você continuará conectado nesta sessão."
      icon="editar"
      variant="secondary"
      defaultOpen={defaultOpen}
    >
      <form action={changePasswordAction} className="space-y-3">
        <div>
          <label className={labelClass} htmlFor="current">
            Senha atual
          </label>
          <input
            id="current"
            name="current"
            type="password"
            required
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="next">
            Nova senha
          </label>
          <input
            id="next"
            name="next"
            type="password"
            minLength={6}
            required
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="next-confirm">
            Repita a nova senha
          </label>
          <input
            id="next-confirm"
            name="password_confirm"
            type="password"
            minLength={6}
            required
            className={inputClass}
          />
        </div>
        <div className="flex justify-end gap-2">
          <ModalCancel />
          <button type="submit" className={buttonPrimary}>
            <Icon name="check" className="h-4 w-4" />
            Alterar senha
          </button>
        </div>
      </form>
    </ModalForm>
  );
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const teams = listTeams();
  const team = teams.find((item) => item.id === user.team_id);
  const error = typeof params.erro === "string" ? params.erro : null;
  const ok = typeof params.ok === "string" ? params.ok : null;

  return (
    <>
      <PageHeader title="Meu perfil" subtitle="Seus dados de acesso ao HelpDesk." />

      <div className="mx-auto w-full max-w-3xl space-y-4">
        {error ? (
          <div className="alert-inline alert-inline-error">
            {error === "foto"
              ? "Selecione uma imagem JPG, PNG, WebP ou GIF de até 25 MB para atualizar a foto."
              : error === "senha"
                ? "A senha atual está incorreta, a nova senha tem menos de 6 caracteres ou as duas novas senhas não conferem."
                : "Não foi possível concluir a alteração."}
          </div>
        ) : null}
        {ok === "foto" ? (
          <div className="alert-inline alert-inline-success">
            Foto do perfil atualizada com sucesso.
          </div>
        ) : null}

        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <EntityPhoto path={user.photo_path} alt={user.name} rounded size="lg" toggleable={false} />
              <div>
                <p className="font-semibold text-slate-900">{user.name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <RoleBadge role={user.role} />
                  <span className="text-xs text-slate-500">
                    {user.sector_name ?? "Sem setor"} · {team?.name ?? "Sem fila"}
                  </span>
                </div>
              </div>
            </div>
            <ChangePasswordButton defaultOpen={error === "senha"} />
          </div>

          <dl className="mt-6 space-y-3 text-sm">
            <div>
              <dt className={labelClass}>Nome</dt>
              <dd className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">
                {user.name}
              </dd>
            </div>
            <div>
              <dt className={labelClass}>Usuário de acesso</dt>
              <dd className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-700">
                {user.login}
              </dd>
            </div>
            <div>
              <dt className={labelClass}>E-mail</dt>
              <dd className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">
                {user.email}
              </dd>
            </div>
            <div>
              <dt className={labelClass}>Setor</dt>
              <dd className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">
                {user.sector_name ?? "Sem setor"}
              </dd>
            </div>
          </dl>

          <div className="mt-6 border-t border-slate-200 pt-5">
            <h2 className="font-bold text-slate-900">Foto do perfil</h2>
            <p className="mt-1 text-sm text-slate-500">
              A foto aparece no menu e na sua identificação no sistema. Ao trocar, você vê a
              pré-visualização e pode ajustar o tamanho e o enquadramento.
            </p>
            <div className="mt-4">
              <ProfilePhoto currentPath={user.photo_path} name={user.name} />
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            Nome, usuário, e-mail e setor são definidos pelo administrador. Aqui você altera a foto
            e a senha.
          </p>
        </Card>

        {user.role !== "solicitante" ? (
          <Card className="p-6">
            <BrowserAlertsToggle />
          </Card>
        ) : null}
      </div>
    </>
  );
}
