import Link from "next/link";
import {
  createUserAction,
  deleteUserAction,
  resetPasswordAction,
  toggleUserAction,
  updateUserAction,
} from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { listSectors, listTeams, listUsers } from "@/lib/queries";
import {
  RoleBadge,
  Card,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
  inputClass,
  labelClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { ModalForm } from "@/components/modal-form";
import { ConfirmAction } from "@/components/confirm-action";
import { PhotoField } from "@/components/photo-field";
import { EntityPhoto } from "@/components/images";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import {
  ROLE_LABELS,
  formatDateTime,
  type Role,
  type SectorRow,
  type TeamRow,
  type UserRow,
} from "@/lib/types";

const errors: Record<string, string> = {
  dados:
    "Preencha nome, usuário (3 a 32 caracteres: letras, números, ponto, hífen ou sublinhado), e-mail válido e senha com pelo menos 6 caracteres.",
  duplicado: "Já existe um usuário com esse login ou e-mail.",
  proprio: "Você não pode desativar, excluir nem remover o próprio acesso de administrador.",
  senha: "A nova senha precisa ter pelo menos 6 caracteres e deve ser igual nos dois campos.",
  com_historico:
    "Este usuário já possui chamados ou interações registradas e não pode ser excluído. Desative o acesso para bloquear o login.",
  ultimo_admin: "É preciso manter pelo menos um administrador ativo no sistema.",
  primario:
    "O administrador primário acompanha o sistema: nome, usuário de acesso e papel não podem ser alterados.",
  setor: "Cadastre pelo menos um setor em Administração → Setores para vincular aos usuários.",
};

function UserFields({
  user,
  teams,
  sectors,
  password = false,
  primary = false,
}: {
  user?: UserRow;
  teams: TeamRow[];
  sectors: SectorRow[];
  password?: boolean;
  /** Conta primária: nome, login e papel são fixos. */
  primary?: boolean;
}) {
  return (
    <>
      <PhotoField
        id={`photo-${user?.id ?? "novo"}`}
        currentPath={user?.photo_path}
        alt={user?.name ?? "Foto do usuário"}
        label="Foto do usuário"
        rounded
      />
      <div>
        <label className={labelClass} htmlFor={`name-${user?.id ?? "novo"}`}>
          Nome
        </label>
        <input
          id={`name-${user?.id ?? "novo"}`}
          name="name"
          required
          disabled={primary}
          defaultValue={user?.name}
          className={`${inputClass} ${primary ? "cursor-not-allowed bg-slate-100 text-slate-500" : ""}`}
        />
        {primary ? (
          <p className="mt-1 text-xs text-slate-500">
            Nome fixo: esta é a conta primária que acompanha o sistema.
          </p>
        ) : null}
      </div>
      <div>
        <label className={labelClass} htmlFor={`login-${user?.id ?? "novo"}`}>
          Usuário de acesso
        </label>
        <input
          id={`login-${user?.id ?? "novo"}`}
          name="login"
          required
          minLength={3}
          maxLength={32}
          autoCapitalize="none"
          spellCheck={false}
          disabled={primary}
          defaultValue={user?.login}
          placeholder="joao.silva"
          className={`${inputClass} font-mono ${
            primary ? "cursor-not-allowed bg-slate-100 text-slate-500" : ""
          }`}
        />
        <p className="mt-1 text-xs text-slate-500">
          {primary
            ? "Usuário de acesso fixo da conta primária."
            : "É o que a pessoa digita para entrar."}
        </p>
      </div>
      <div>
        <label className={labelClass} htmlFor={`email-${user?.id ?? "novo"}`}>
          E-mail
        </label>
        <input
          id={`email-${user?.id ?? "novo"}`}
          name="email"
          type="email"
          required
          defaultValue={user?.email}
          className={inputClass}
        />
      </div>
      <div>
        <label className={labelClass} htmlFor={`sector-${user?.id ?? "novo"}`}>
          Setor
        </label>
        <select
          id={`sector-${user?.id ?? "novo"}`}
          name="sector_id"
          defaultValue={user?.sector_id ? String(user.sector_id) : ""}
          className={inputClass}
        >
          <option value="">Sem setor</option>
          {sectors.map((sector) => (
            <option key={sector.id} value={sector.id}>
              {sector.name}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-slate-500">
          Usado para preencher o setor dos chamados abertos por esta pessoa.
        </p>
      </div>
      {password ? (
        <div>
          <label className={labelClass} htmlFor="password">
            Senha inicial
          </label>
          <input
            id="password"
            name="password"
            type="password"
            minLength={6}
            required
            className={inputClass}
          />
        </div>
      ) : null}
      <div>
        <label className={labelClass} htmlFor={`role-${user?.id ?? "novo"}`}>
          Papel
        </label>
        <select
          id={`role-${user?.id ?? "novo"}`}
          name="role"
          disabled={primary}
          defaultValue={user?.role ?? "solicitante"}
          className={`${inputClass} ${primary ? "cursor-not-allowed bg-slate-100 text-slate-500" : ""}`}
        >
          {(Object.entries(ROLE_LABELS) as Array<[Role, string]>).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className={labelClass} htmlFor={`team-${user?.id ?? "novo"}`}>
          Fila principal
        </label>
        <select
          id={`team-${user?.id ?? "novo"}`}
          name="team_id"
          defaultValue={user?.team_id ? String(user.team_id) : ""}
          className={inputClass}
        >
          <option value="">Sem fila</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-slate-500">Administradores ficam sempre sem fila.</p>
      </div>
    </>
  );
}

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const allUsers = listUsers();
  const teams = listTeams();
  const sectors = listSectors();
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const roleFilter = typeof params.papel === "string" ? params.papel : "";
  const sectorFilter = typeof params.setor === "string" ? params.setor : "";
  const activeFilter = typeof params.status === "string" ? params.status : "";
  const users = allUsers.filter((user) => {
    const matchesQ =
      !q ||
      [user.name, user.login, user.email, user.sector_name]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(q));
    const matchesRole = !roleFilter || user.role === roleFilter;
    const matchesSector =
      !sectorFilter || (sectorFilter === "sem" ? !user.sector_id : user.sector_id === Number(sectorFilter));
    const matchesActive = !activeFilter || String(user.active) === activeFilter;
    return matchesQ && matchesRole && matchesSector && matchesActive;
  });
  const activeFilters = [roleFilter, sectorFilter, activeFilter].filter(Boolean).length;
  const teamName = new Map(teams.map((team) => [team.id, team.name]));

  const error = typeof params.erro === "string" ? errors[params.erro] : undefined;
  const editingId = Number(params.editar ?? 0) || null;
  const editing = editingId ? users.find((user) => user.id === editingId) : undefined;

  const newUserForm = (
    <form action={createUserAction} className="space-y-3">
      <UserFields teams={teams} sectors={sectors} password />
      <div className="flex justify-end pt-1">
        <button type="submit" className={buttonPrimary}>
          <Icon name="check" className="h-4 w-4" />
          Criar usuário
        </button>
      </div>
    </form>
  );

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Usuários"
        subtitle="Técnicos, administradores e solicitantes com acesso ao sistema."
        action={
          <ModalForm
            label="Novo usuário"
            title="Novo usuário"
            description="Técnicos e administradores atuam nos chamados; solicitantes abrem e acompanham os próprios tickets."
            defaultOpen={params.modal === "novo"}
            variant="primary"
          >
            {newUserForm}
          </ModalForm>
        }
      />

      {error ? (
        <div className="alert-inline alert-inline-error">
          {error}
        </div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por nome, login, e-mail ou setor…"
        activeCount={activeFilters}
        clearHref="/usuarios"
        right={
          <ColumnPicker
            columns={[
              { key: "usuario", label: "Usuário" },
              { key: "setor", label: "Setor" },
              { key: "papel", label: "Papel" },
              { key: "fila", label: "Fila" },
              { key: "status", label: "Status" },
              { key: "acoes", label: "Ações" },
            ]}
            storageKey="usuarios"
          />
        }
      >
        <FilterField label="Papel" htmlFor="u-papel">
          <select id="u-papel" name="papel" defaultValue={roleFilter} className={inputClass}>
            <option value="">Todos</option>
            {(Object.entries(ROLE_LABELS) as Array<[Role, string]>).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Setor" htmlFor="u-setor">
          <select id="u-setor" name="setor" defaultValue={sectorFilter} className={inputClass}>
            <option value="">Todos</option>
            <option value="sem">Sem setor</option>
            {sectors.map((sector) => (
              <option key={sector.id} value={sector.id}>{sector.name}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Status" htmlFor="u-status">
          <select id="u-status" name="status" defaultValue={activeFilter} className={inputClass}>
            <option value="">Todos</option>
            <option value="1">Ativos</option>
            <option value="0">Inativos</option>
          </select>
        </FilterField>
      </ListToolbar>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="table-scroll table-fill overflow-x-auto">
            <table data-columns-table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="usuario" className="px-5 py-3">Usuário</th>
                  <th data-column="setor" className="px-3 py-3">Setor</th>
                  <th data-column="papel" className="px-3 py-3">Papel</th>
                  <th data-column="fila" className="hidden px-3 py-3 md:table-cell">Fila</th>
                  <th data-column="status" className="px-3 py-3">Status</th>
                  <th data-column="acoes" className="px-5 py-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((user) => (
                  <tr key={user.id} className="align-top hover:bg-slate-50">
                    <td data-column="usuario" className="px-5 py-3">
                      <div className="flex items-start gap-3">
                        <EntityPhoto path={user.photo_path} alt={user.name} rounded size="md" />
                        <div className="min-w-0">
                      <p className="font-medium text-slate-800">{user.name}</p>
                      <p className="font-mono text-xs text-indigo-600">{user.login}</p>
                      <p className="text-xs text-slate-500">{user.email}</p>
                      <p className="text-[11px] text-slate-400">
                        Desde {formatDateTime(user.created_at)}
                      </p>
                        </div>
                      </div>
                    </td>
                    <td data-column="setor" className="px-3 py-3 text-slate-600">{user.sector_name ?? "—"}</td>
                    <td data-column="papel" className="px-3 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <RoleBadge role={user.role} />
                        {user.is_primary === 1 ? (
                          <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
                            Primário
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td data-column="fila" className="hidden px-3 py-3 text-slate-600 md:table-cell">
                      {user.team_id ? (teamName.get(user.team_id) ?? "—") : "—"}
                    </td>
                    <td data-column="status" className="px-3 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                          user.active
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-slate-100 text-slate-500 ring-slate-200"
                        }`}
                      >
                        {user.active ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td data-column="acoes" className="px-5 py-3">
                      <div className="flex flex-col items-start gap-2">
                        <ModalForm
                          label="Editar"
                          title="Editar usuário"
                          description={user.name}
                          icon="editar"
                          variant="link"
                        >
                          <form action={updateUserAction} className="space-y-3">
                            <input type="hidden" name="user_id" value={user.id} />
                            <UserFields
                              user={user}
                              teams={teams}
                              sectors={sectors}
                              primary={user.is_primary === 1}
                            />
                            <div className="flex justify-end pt-1">
                              <button type="submit" className={buttonPrimary}>
                                <Icon name="check" className="h-4 w-4" />
                                Salvar alterações
                              </button>
                            </div>
                          </form>
                        </ModalForm>
                        {user.id === admin.id ? null : (
                          <ConfirmAction
                            action={toggleUserAction}
                            fields={{ user_id: user.id, active: user.active ? 1 : 0 }}
                            title={user.active ? "Desativar usuário" : "Reativar usuário"}
                            description={user.name}
                            label={user.active ? "Desativar" : "Reativar"}
                            confirmLabel={user.active ? "Desativar acesso" : "Reativar acesso"}
                            icon={user.active ? "fechar" : "check"}
                            tone={user.active ? "danger" : "primary"}
                            warning={
                              user.active
                                ? "O acesso será bloqueado e as sessões abertas serão encerradas. O histórico do usuário é preservado."
                                : "O usuário voltará a conseguir entrar no sistema com o mesmo login."
                            }
                          />
                        )}
                        <ModalForm
                          label="Redefinir senha"
                          title="Redefinir senha"
                          description={user.name}
                          icon="editar"
                          variant="link"
                        >
                          <form action={resetPasswordAction} className="space-y-3">
                            <input type="hidden" name="user_id" value={user.id} />
                            <div>
                              <label className={labelClass} htmlFor={`password-${user.id}`}>
                                Nova senha
                              </label>
                              <input
                                id={`password-${user.id}`}
                                name="password"
                                type="password"
                                minLength={6}
                                required
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label
                                className={labelClass}
                                htmlFor={`password-confirm-${user.id}`}
                              >
                                Repita a nova senha
                              </label>
                              <input
                                id={`password-confirm-${user.id}`}
                                name="password_confirm"
                                type="password"
                                minLength={6}
                                required
                                className={inputClass}
                              />
                            </div>
                            <p className="text-xs text-slate-500">
                              As sessões abertas deste usuário serão encerradas.
                            </p>
                            <div className="flex justify-end pt-1">
                              <button type="submit" className={buttonPrimary}>
                                <Icon name="check" className="h-4 w-4" />
                                Salvar nova senha
                              </button>
                            </div>
                          </form>
                        </ModalForm>
                        {user.id === admin.id ? null : (
                          <ConfirmAction
                            action={deleteUserAction}
                            fields={{ user_id: user.id }}
                            title="Excluir usuário"
                            description={user.name}
                            warning="Ação definitiva. Usuários com chamados ou interações não podem ser excluídos."
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

      {editing ? (
        <ModalForm
          label="Editar usuário"
          title="Editar usuário"
          description={editing.name}
          defaultOpen
          hideTrigger
        >
          <form action={updateUserAction} className="space-y-3">
            <input type="hidden" name="user_id" value={editing.id} />
            <UserFields
              user={editing}
              teams={teams}
              sectors={sectors}
              primary={editing.is_primary === 1}
            />
            <div className="flex justify-end pt-1">
              <button type="submit" className={buttonPrimary}>
                <Icon name="check" className="h-4 w-4" />
                Salvar alterações
              </button>
            </div>
          </form>
        </ModalForm>
      ) : null}
    </div>
  );
}
