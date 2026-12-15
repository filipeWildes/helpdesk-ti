"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/lib/controllers/auth";
import { ROLE_LABELS } from "@/lib/types";
import type { Role } from "@/lib/types";
import { Icon, type IconName } from "./icons";
import { EntityPhoto } from "./images";
import { SidebarCountBadge } from "./sidebar-count-badge";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  isActive: (path: string) => boolean;
}

const items: NavItem[] = [
  { href: "/", label: "Painel", icon: "painel", isActive: (p) => p === "/" },
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: "painel",
    isActive: (p) => p.startsWith("/dashboard"),
  },
];

/** Lista de chamados: primeiro item da cascata; as situação são filtros na lista. */
const ticketsListItem: NavItem = {
  href: "/chamados",
  label: "Lista de Chamados",
  icon: "chamados",
  isActive: (p) => p === "/chamados" || p === "/chamados/novo" || /^\/chamados\/\d+/.test(p),
};

/** Caixa de entrada do módulo E-mail: as entradas que a IA leu. */
const emailInboxItem: NavItem = {
  href: "/admin/email/entrada",
  label: "Caixa de entrada",
  icon: "email",
  isActive: (p) => p.startsWith("/admin/email/entrada"),
};

/** Caixa de saída do módulo E-mail: os e-mails enviados pela conta Microsoft. */
const emailOutboxItem: NavItem = {
  href: "/admin/email/saida",
  label: "Caixa de saída",
  icon: "seta",
  isActive: (p) => p.startsWith("/admin/email/saida"),
};

/** Rascunhos salvos: ficam aqui até o usuário enviar ou excluir. */
const draftsItem: NavItem = {
  href: "/chamados/rascunhos",
  label: "Rascunhos",
  icon: "editar",
  isActive: (p) => p.startsWith("/chamados/rascunhos"),
};

/** Chamados excluídos: cada usuário vê a própria caixa; o administrador vê a de todos. */
const deletedItem: NavItem = {
  href: "/chamados/excluidos",
  label: "Lixeira",
  icon: "excluir",
  isActive: (p) => p.startsWith("/chamados/excluidos"),
};

/** Cadastros básicos do sistema, dentro de Administração → Cadastros. */
const registerItems: NavItem[] = [
  { href: "/filas", label: "Filas e SLA", icon: "filas", isActive: (p) => p.startsWith("/filas") },
  { href: "/usuarios", label: "Usuários", icon: "usuarios", isActive: (p) => p.startsWith("/usuarios") },
  {
    href: "/admin/setores",
    label: "Setores",
    icon: "usuarios",
    isActive: (p) => p.startsWith("/admin/setores"),
  },
  {
    href: "/admin/cidades",
    label: "Cidades e filiais",
    icon: "filas",
    isActive: (p) => p.startsWith("/admin/cidades"),
  },
];

/** Preferências de I.A., dentro de Administração → Configurações. */
const iaSettingsItem: NavItem = {
  href: "/admin/configuracoes/ia",
  label: "I.A.",
  icon: "admin",
  isActive: (p) => p.startsWith("/admin/configuracoes"),
};

/**
 * Configurações do módulo E-mail (modelos, conta Microsoft, tempo de análise e
 * whitelist da entrada). No menu fica como o item **E-mail** de Administração;
 * a caixa de entrada e o envio ficam no módulo E-mail.
 */
const emailSettingsItem: NavItem = {
  href: "/admin/email/configuracoes",
  label: "E-mail",
  icon: "email",
  isActive: (p) => p.startsWith("/admin/email/configuracoes"),
};

/** Configurações do WhatsApp: endereço de retorno de chamada (webhook) e mensagens recebidas. */
const whatsappSettingsItem: NavItem = {
  href: "/admin/configuracoes/whatsapp",
  label: "WhatsApp",
  icon: "email",
  isActive: (p) => p.startsWith("/admin/configuracoes/whatsapp"),
};

/** Configurações do Teams: prompt e tempo das análises dos chats, em Administração → Configurações. */
const teamsSettingsItem: NavItem = {
  href: "/admin/teams/configuracoes",
  label: "Teams",
  icon: "chamados",
  isActive: (p) => p.startsWith("/admin/teams/configuracoes"),
};

/** Banco de dados fecha Administração → Configurações. */
const databaseSettingsItem: NavItem = {
  href: "/admin/backup",
  label: "Banco de dados",
  icon: "filas",
  isActive: (p) => p.startsWith("/admin/backup"),
};

/**
 * Módulo E-mail: envio de e-mails corporativos pelo Microsoft 365, com as caixas de
 * entrada, rascunhos, enviados e excluídos. Fica fora de Administração; as
 * configurações do módulo ficam em Administração → Configurações.
 */
const emailItems: NavItem[] = [
  {
    href: "/admin/email/novo",
    label: "Novo e-mail",
    icon: "email",
    isActive: (p) => p.startsWith("/admin/email/novo") || p.startsWith("/admin/email/previa"),
  },
  emailInboxItem,
  emailOutboxItem,
  {
    href: "/admin/email/rascunhos",
    label: "Rascunhos",
    icon: "editar",
    isActive: (p) => p.startsWith("/admin/email/rascunhos"),
  },
  {
    href: "/admin/email/falhas",
    label: "Falhas de envio",
    icon: "alerta",
    isActive: (p) => p.startsWith("/admin/email/falhas"),
  },
  {
    href: "/admin/email/enviados",
    label: "Enviados",
    icon: "seta",
    isActive: (p) => p.startsWith("/admin/email/enviados"),
  },
  {
    href: "/admin/email/excluidos",
    label: "Lixeira",
    icon: "excluir",
    isActive: (p) =>
      p.startsWith("/admin/email/excluidos") || p.startsWith("/admin/email/dispensados"),
  },
];

/**
 * Módulo Teams: a caixa de entrada dos chats 1:1 lidos pela IA. Fica fora de
 * Administração, do mesmo jeito que o módulo E-mail.
 */
const teamsItems: NavItem[] = [
  {
    href: "/admin/teams/entrada",
    label: "Caixa de entrada",
    icon: "chamados",
    isActive: (p) => p.startsWith("/admin/teams/entrada"),
  },
  {
    href: "/admin/teams/rascunhos",
    label: "Rascunhos",
    icon: "editar",
    isActive: (p) => p.startsWith("/admin/teams/rascunhos"),
  },
  {
    href: "/admin/teams/dispensados",
    label: "Lixeira",
    icon: "excluir",
    isActive: (p) => p.startsWith("/admin/teams/dispensados"),
  },
];

/**
 * Módulo WhatsApp: a caixa de entrada das mensagens recebidas pela Cloud API da
 * Meta. Fica abaixo do Teams, com a mesma leitura e geração de chamados.
 */
const whatsappItems: NavItem[] = [
  {
    href: "/admin/whatsapp/entrada",
    label: "Caixa de entrada",
    icon: "celular",
    isActive: (p) => p.startsWith("/admin/whatsapp/entrada"),
  },
  {
    href: "/admin/whatsapp/rascunhos",
    label: "Rascunhos",
    icon: "editar",
    isActive: (p) => p.startsWith("/admin/whatsapp/rascunhos"),
  },
  {
    href: "/admin/whatsapp/dispensados",
    label: "Lixeira",
    icon: "excluir",
    isActive: (p) => p.startsWith("/admin/whatsapp/dispensados"),
  },
];

/**
 * Movimentações de insumos: um único histórico, no mesmo nível de Informática e
 * Impressão dentro da cascata Insumos.
 */
const insumosMovementsItem: NavItem = {
  href: "/admin/insumos/movimentacoes",
  label: "Movimentações",
  icon: "filas",
  isActive: (p) => p.startsWith("/admin/insumos/movimentacoes"),
};

/** Itens soltos da cascata Administração (as demais opções ficam em Cadastros e Configurações). */
const adminItems: NavItem[] = [
  {
    href: "/admin/logs",
    label: "Log geral",
    icon: "relatorio",
    isActive: (p) => p.startsWith("/admin/logs"),
  },
];

/** Relatórios são da equipe de TI e ficam no fim de Administração, abaixo de Log geral. */
const reportItem: NavItem = {
  href: "/relatorios",
  label: "Relatórios",
  icon: "relatorio",
  isActive: (p) => p.startsWith("/relatorios"),
};

/** Cascata aninhada: o rótulo só abre e fecha, não navega. */
function NavCascade({
  label,
  icon,
  open,
  active,
  onToggle,
  children,
}: {
  label: string;
  icon: IconName;
  open: boolean;
  active: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="shrink-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`flex w-full shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
          active && !open
            ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
            : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
        }`}
      >
        <Icon name={icon} className={`h-4 w-4 ${active ? "text-indigo-300" : ""}`} />
        {label}
        <Icon
          name="chevron"
          className={`ml-auto h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open ? (
        <div className="mt-1 flex gap-1 md:ml-3 md:flex-col md:border-l md:border-white/10 md:pl-2">
          {children}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Recortes da lista de chamados (não lidos e por situação): terceiro nível do
 * menu, com um marcador no lugar do ícone para não competir com os itens acima.
 */
function SidebarFilterLink({
  href,
  label,
  active,
  children,
}: {
  href: string;
  label: string;
  active: boolean;
  children?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
        active
          ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
          : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${active ? "bg-indigo-300" : "bg-slate-600"}`}
      />
      {label}
      {children ? <span className="ml-auto">{children}</span> : null}
    </Link>
  );
}

function NavLinkItem({
  item,
  pathname,
  children,
}: {
  item: NavItem;
  pathname: string;
  children?: ReactNode;
}) {
  const active = item.isActive(pathname);
  return (
    <Link
      href={item.href}
      className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
        active
          ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
          : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
      }`}
    >
      <Icon name={item.icon} className={`h-4 w-4 ${active ? "text-indigo-300" : ""}`} />
      {item.label}
      {children ? <span className="ml-auto">{children}</span> : null}
    </Link>
  );
}

export function Sidebar({
  user,
  unreadCount = 0,
}: {
  user: { name: string; email: string; role: Role; photo_path?: string };
  unreadCount?: number;
}) {
  const pathname = usePathname();
  const visible = items;
  const isAdmin = user.role === "admin";
  // Equipamentos (inventário, impressoras e insumos) também é da equipe técnica.
  const isStaff = isAdmin || user.role === "agente";
  // Cascatas começam fechadas e só abrem com o clique do usuário.
  const [ticketsOpen, setTicketsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [cadastrosOpen, setCadastrosOpen] = useState(false);
  const [configuracoesOpen, setConfiguracoesOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [teamsOpen, setTeamsOpen] = useState(false);
  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const ticketsActive = pathname.startsWith("/chamados");
  // Técnico enxerga em Cadastros apenas Usuários e Setores, com os dados da própria filial.
  const visibleRegisterItems = isAdmin
    ? registerItems
    : registerItems.filter(
        (item) => item.href === "/usuarios" || item.href === "/admin/setores",
      );
  const cadastrosActive = visibleRegisterItems.some((item) => item.isActive(pathname));
  const emailSettingsActive = emailSettingsItem.isActive(pathname);
  const configuracoesActive =
    iaSettingsItem.isActive(pathname) ||
    emailSettingsActive ||
    teamsSettingsItem.isActive(pathname) ||
    whatsappSettingsItem.isActive(pathname) ||
    databaseSettingsItem.isActive(pathname);
  const emailActive = emailItems.some((item) => item.isActive(pathname));
  const teamsActive = teamsItems.some((item) => item.isActive(pathname));
  const whatsappActive = whatsappItems.some((item) => item.isActive(pathname));
  const adminActive =
    cadastrosActive ||
    configuracoesActive ||
    adminItems.some((item) => item.isActive(pathname)) ||
    reportItem.isActive(pathname);
  // Equipamentos e Insumos são itens separados na cascata do menu.
  const equipmentActive = pathname.startsWith("/admin/equipamentos");
  const printersActive = pathname.startsWith("/admin/equipamentos/impressoras");
  const insumosActive = pathname.startsWith("/admin/impressao");
  const informaticaActive = pathname.startsWith("/admin/informatica");

  const linkClass = (active: boolean) =>
    `flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
      active
        ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
        : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
    }`;

  return (
    <aside className="sidebar flex shrink-0 flex-col bg-slate-950 text-slate-300 md:sticky md:top-0 md:h-screen md:w-64 md:overflow-hidden">
      <div className="flex shrink-0 items-center gap-3 px-5 py-5">
        <span className="flex h-9 shrink-0 items-center bg-white px-1.5">
          <img src="/brand/dbs-logo.png" alt="DBS" className="h-4 w-auto" />
        </span>
        <div className="leading-tight">
          <p className="text-sm font-semibold text-white">DBS - Helpdesk</p>
          <p className="text-xs text-slate-400">Gestão de suporte, equipamentos e insumos</p>
        </div>
        <form action={logoutAction} className="ml-auto md:hidden">
          <button
            type="submit"
            title="Sair"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <Icon name="sair" className="h-4 w-4" />
          </button>
        </form>
      </div>

      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:min-h-0 md:flex-1 md:flex-col md:overflow-x-hidden md:overflow-y-auto md:pr-2">
        {visible.map((item) => {
          const active = item.isActive(pathname);
          return (
            <Link key={item.href} href={item.href} className={linkClass(active)}>
              <Icon
                name={item.icon}
                className={`h-4.5 w-4.5 ${active ? "text-indigo-300" : ""}`}
              />
              {item.label}
            </Link>
          );
        })}

        <div className="shrink-0 md:mt-1">
          <button
            type="button"
            onClick={() => setTicketsOpen((open) => !open)}
            aria-expanded={ticketsOpen}
            aria-label={ticketsOpen ? "Recolher chamados" : "Expandir chamados"}
            className={`flex w-full shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
              ticketsActive && !ticketsOpen
                ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
                : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
            }`}
          >
            <Icon
              name="chamados"
              className={`h-4.5 w-4.5 ${ticketsActive ? "text-indigo-300" : ""}`}
            />
            Chamados
            <Icon
              name="chevron"
              className={`ml-auto h-4 w-4 transition-transform ${ticketsOpen ? "rotate-180" : ""}`}
            />
          </button>
          {ticketsOpen ? (
            <div className="mt-1 flex gap-1 md:ml-4 md:flex-col md:border-l md:border-white/10 md:pl-2">
              <NavLinkItem item={ticketsListItem} pathname={pathname}>
                <SidebarCountBadge initialCount={unreadCount} role={user.role} field="unread" />
              </NavLinkItem>
              <NavLinkItem item={draftsItem} pathname={pathname} />
              <NavLinkItem item={deletedItem} pathname={pathname} />
            </div>
          ) : null}
        </div>

        {isAdmin ? (
          <div className="shrink-0 md:mt-1">
            <NavCascade
              label="E-mail"
              icon="email"
              open={emailOpen}
              active={emailActive}
              onToggle={() => setEmailOpen((open) => !open)}
            >
              {emailItems.map((item) => (
                <NavLinkItem key={item.href} item={item} pathname={pathname} />
              ))}
            </NavCascade>
          </div>
        ) : null}

        {isAdmin ? (
          <div className="shrink-0 md:mt-1">
            <NavCascade
              label="Teams"
              icon="chamados"
              open={teamsOpen}
              active={teamsActive}
              onToggle={() => setTeamsOpen((open) => !open)}
            >
              {teamsItems.map((item) => (
                <NavLinkItem key={item.href} item={item} pathname={pathname} />
              ))}
            </NavCascade>
          </div>
        ) : null}

        {isAdmin ? (
          <div className="shrink-0 md:mt-1">
            <NavCascade
              label="WhatsApp"
              icon="celular"
              open={whatsappOpen}
              active={whatsappActive}
              onToggle={() => setWhatsappOpen((open) => !open)}
            >
              {whatsappItems.map((item) => (
                <NavLinkItem key={item.href} item={item} pathname={pathname} />
              ))}
            </NavCascade>
          </div>
        ) : null}

        {isStaff ? (
          <div className="shrink-0 md:mt-1">
            <Link href="/admin/equipamentos/computadores" className={linkClass(equipmentActive)}>
              <Icon
                name="equipamentos"
                className={`h-4.5 w-4.5 ${equipmentActive ? "text-indigo-300" : ""}`}
              />
              Equipamentos
            </Link>
          </div>
        ) : null}

        {isStaff ? (
          <div className="shrink-0 md:mt-1">
            <Link
              href="/admin/informatica/lista"
              className={linkClass(insumosActive || informaticaActive)}
            >
              <Icon
                name="filas"
                className={`h-4.5 w-4.5 ${insumosActive || informaticaActive ? "text-indigo-300" : ""}`}
              />
              Insumos
            </Link>
          </div>
        ) : null}

        {isStaff ? (
          <div className="shrink-0 md:mt-1">
            <button
              type="button"
              onClick={() => setAdminOpen((open) => !open)}
              aria-expanded={adminOpen}
              className={`flex w-full shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                adminActive && !adminOpen
                  ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
                  : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
              }`}
            >
              <Icon
                name="admin"
                className={`h-4.5 w-4.5 ${adminActive ? "text-indigo-300" : ""}`}
              />
              Administração
              <Icon
                name="chevron"
                className={`ml-auto h-4 w-4 transition-transform ${adminOpen ? "rotate-180" : ""}`}
              />
            </button>
            {adminOpen ? (
              <div className="mt-1 flex gap-1 md:ml-4 md:flex-col md:border-l md:border-white/10 md:pl-2">
                <NavCascade
                  label="Cadastros"
                  icon="filas"
                  open={cadastrosOpen}
                  active={cadastrosActive}
                  onToggle={() => setCadastrosOpen((open) => !open)}
                >
                  {visibleRegisterItems.map((item) => (
                    <NavLinkItem key={item.href} item={item} pathname={pathname} />
                  ))}
                </NavCascade>

                {isAdmin ? (
                  <>
                    <NavCascade
                      label="Configurações"
                      icon="admin"
                      open={configuracoesOpen}
                      active={configuracoesActive}
                      onToggle={() => setConfiguracoesOpen((open) => !open)}
                    >
                      <NavLinkItem item={iaSettingsItem} pathname={pathname} />
                      {/* A caixa de entrada do módulo E-mail fica na cascata E-mail. */}
                      <NavLinkItem item={emailSettingsItem} pathname={pathname} />
                      <NavLinkItem item={teamsSettingsItem} pathname={pathname} />
                      <NavLinkItem item={whatsappSettingsItem} pathname={pathname} />
                      <NavLinkItem item={databaseSettingsItem} pathname={pathname} />
                    </NavCascade>

                    {adminItems.map((item) => (
                      <NavLinkItem key={item.href} item={item} pathname={pathname} />
                    ))}
                  </>
                ) : null}

                <NavLinkItem key={reportItem.href} item={reportItem} pathname={pathname} />
              </div>
            ) : null}
          </div>
        ) : null}
      </nav>

      <div className="mt-auto hidden shrink-0 border-t border-white/10 p-4 md:block">
        <Link
          href="/perfil"
          className="flex items-center gap-3 rounded-lg p-1.5 transition hover:bg-white/5"
        >
          <EntityPhoto
            path={user.photo_path}
            alt={user.name}
            rounded
            size="sm"
            toggleable={false}
          />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-medium text-white">{user.name}</span>
            <span className="block truncate text-xs text-slate-400">
              {ROLE_LABELS[user.role]}
            </span>
          </span>
        </Link>
        <form action={logoutAction} className="mt-2">
          <button
            type="submit"
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-400 transition hover:bg-white/5 hover:text-white"
          >
            <Icon name="sair" className="h-4.5 w-4.5" />
            Sair
          </button>
        </form>
      </div>
    </aside>
  );
}
