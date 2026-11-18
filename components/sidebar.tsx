"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/lib/actions";
import { ROLE_LABELS } from "@/lib/types";
import type { Role } from "@/lib/types";
import { Icon, type IconName } from "./icons";
import { EntityPhoto } from "./images";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  isActive: (path: string) => boolean;
}

const items: NavItem[] = [
  { href: "/", label: "Painel", icon: "painel", isActive: (p) => p === "/" },
];

const ticketItems: NavItem[] = [
  {
    href: "/chamados",
    label: "Lista de chamados",
    icon: "chamados",
    isActive: (p) => p === "/chamados" || /^\/chamados\/\d+/.test(p) || p === "/chamados/novo",
  },
];

const adminItems: NavItem[] = [
  { href: "/filas", label: "Filas e SLA", icon: "filas", isActive: (p) => p.startsWith("/filas") },
  { href: "/usuarios", label: "Usuários", icon: "usuarios", isActive: (p) => p.startsWith("/usuarios") },
  {
    href: "/admin/setores",
    label: "Setores",
    icon: "usuarios",
    isActive: (p) => p.startsWith("/admin/setores"),
  },
  {
    href: "/admin/logs",
    label: "Log geral",
    icon: "relatorio",
    isActive: (p) => p.startsWith("/admin/logs"),
  },
  {
    href: "/admin/backup",
    label: "Banco de dados",
    icon: "filas",
    isActive: (p) => p.startsWith("/admin/backup"),
  },
  {
    href: "/admin/configuracoes",
    label: "Configurações",
    icon: "admin",
    isActive: (p) => p.startsWith("/admin/configuracoes"),
  },
  { href: "/relatorios", label: "Relatórios", icon: "relatorio", isActive: (p) => p.startsWith("/relatorios") },
];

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
  // Cascatas começam fechadas e só abrem com o clique do usuário.
  const [ticketsOpen, setTicketsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const [insumosOpen, setInsumosOpen] = useState(false);
  const ticketsActive = pathname.startsWith("/chamados");
  const adminActive = adminItems.some((item) => item.isActive(pathname));
  const equipmentActive =
    pathname.startsWith("/admin/equipamentos") || pathname.startsWith("/admin/impressao");
  const printersActive = pathname.startsWith("/admin/equipamentos/impressoras");
  const insumosActive = pathname.startsWith("/admin/impressao");

  const linkClass = (active: boolean) =>
    `flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
      active
        ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
        : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
    }`;

  return (
    <aside className="sidebar flex shrink-0 flex-col bg-slate-950 text-slate-300 md:sticky md:top-0 md:h-screen md:w-64 md:overflow-hidden">
      <div className="flex shrink-0 items-center gap-3 px-5 py-5">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-500 text-sm font-bold text-white">
          TI
        </span>
        <div className="leading-tight">
          <p className="text-sm font-semibold text-white">HelpDesk TI</p>
          <p className="text-xs text-slate-400">Gestão de suporte</p>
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
          <div
            className={`flex items-center rounded-lg transition ${
              ticketsActive
                ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
                : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
            }`}
          >
            <Link
              href="/chamados/painel"
              className="flex flex-1 items-center gap-2.5 px-3 py-2 text-sm font-medium"
            >
              <Icon
                name="chamados"
                className={`h-4.5 w-4.5 ${ticketsActive ? "text-indigo-300" : ""}`}
              />
              Chamados
              {unreadCount > 0 ? (
                <span className="rounded-full bg-indigo-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              ) : null}
            </Link>
            <button
              type="button"
              onClick={() => setTicketsOpen((open) => !open)}
              aria-expanded={ticketsOpen}
              aria-label={ticketsOpen ? "Recolher chamados" : "Expandir chamados"}
              className="mr-1 grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <Icon
                name="chevron"
                className={`h-4 w-4 transition-transform ${ticketsOpen ? "rotate-180" : ""}`}
              />
            </button>
          </div>
          {ticketsOpen ? (
            <div className="mt-1 flex gap-1 md:ml-4 md:flex-col md:border-l md:border-white/10 md:pl-2">
              {ticketItems.map((item) => {
                const active = item.isActive(pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      active
                        ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
                        : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
                    }`}
                  >
                    <Icon name={item.icon} className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ) : null}
        </div>

        {isAdmin ? (
          <div className="shrink-0 md:mt-1">
            <div
              className={`flex items-center rounded-lg transition ${
                equipmentActive
                  ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
                  : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
              }`}
            >
              <Link
                href="/admin/equipamentos"
                className="flex flex-1 items-center gap-2.5 px-3 py-2 text-sm font-medium"
              >
                <Icon
                  name="equipamentos"
                  className={`h-4.5 w-4.5 ${equipmentActive ? "text-indigo-300" : ""}`}
                />
                Equipamentos
              </Link>
              <button
                type="button"
                onClick={() => setEquipmentOpen((open) => !open)}
                aria-expanded={equipmentOpen}
                aria-label={equipmentOpen ? "Recolher categorias de equipamentos" : "Expandir categorias de equipamentos"}
                className="mr-1 grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <Icon
                  name="chevron"
                  className={`h-4 w-4 transition-transform ${equipmentOpen ? "rotate-180" : ""}`}
                />
              </button>
            </div>
            {equipmentOpen ? (
              <div className="mt-1 flex gap-1 md:ml-4 md:flex-col md:border-l md:border-white/10 md:pl-2">
                <Link
                  href="/admin/equipamentos/lista"
                  className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    pathname === "/admin/equipamentos/lista"
                      ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
                      : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
                  }`}
                >
                  <Icon name="filas" className="h-4 w-4" />
                  Lista de equipamentos
                </Link>
                {[
                  { href: "/admin/equipamentos/computadores", label: "Computadores", icon: "equipamentos" as const },
                  { href: "/admin/equipamentos/smartphones", label: "Smartphones", icon: "celular" as const },
                ].map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      pathname === item.href
                        ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
                        : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
                    }`}
                  >
                    <Icon name={item.icon} className="h-4 w-4" />
                    {item.label}
                  </Link>
                ))}

                <Link
                  href="/admin/equipamentos/impressoras"
                  className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    printersActive
                      ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
                      : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
                  }`}
                >
                  <Icon
                    name="impressao"
                    className={`h-4 w-4 ${printersActive ? "text-indigo-300" : ""}`}
                  />
                  Impressoras
                </Link>

                <div>
                  <div
                    className={`flex items-center rounded-lg transition ${
                      insumosActive
                        ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
                        : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
                    }`}
                  >
                    <Link
                      href="/admin/impressao"
                      className="flex flex-1 items-center gap-2.5 px-3 py-2 text-sm font-medium"
                    >
                      <Icon
                        name="filas"
                        className={`h-4 w-4 ${insumosActive ? "text-indigo-300" : ""}`}
                      />
                      Insumos de impressão
                    </Link>
                    <button
                      type="button"
                      onClick={() => setInsumosOpen((open) => !open)}
                      aria-expanded={insumosOpen}
                      aria-label={
                        insumosOpen
                          ? "Recolher movimentações de insumos"
                          : "Expandir movimentações de insumos"
                      }
                      className="mr-1 grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white"
                    >
                      <Icon
                        name="chevron"
                        className={`h-4 w-4 transition-transform ${insumosOpen ? "rotate-180" : ""}`}
                      />
                    </button>
                  </div>
                  {insumosOpen ? (
                    <div className="mt-1 flex gap-1 md:ml-3 md:flex-col md:border-l md:border-white/10 md:pl-2">
                      <Link
                        href="/admin/impressao/lista"
                        className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                          pathname === "/admin/impressao/lista"
                            ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
                            : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
                        }`}
                      >
                        <Icon name="filas" className="h-4 w-4" />
                        Lista de insumos
                      </Link>
                      <Link
                        href="/admin/impressao/movimentacoes"
                        className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                          pathname.startsWith("/admin/impressao/movimentacoes")
                            ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
                            : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
                        }`}
                      >
                        <Icon name="relatorio" className="h-4 w-4" />
                        Movimentações
                      </Link>
                    </div>
                  ) : null}
                </div>

                <Link
                  href="/admin/equipamentos/outros"
                  className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    pathname === "/admin/equipamentos/outros"
                      ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
                      : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
                  }`}
                >
                  <Icon name="filas" className="h-4 w-4" />
                  Outros
                </Link>
              </div>
            ) : null}
          </div>
        ) : null}

        {isAdmin ? (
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
                {adminItems.map((item) => {
                  const active = item.isActive(pathname);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                        active
                          ? "bg-indigo-500/15 text-white ring-1 ring-inset ring-indigo-400/30"
                          : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
                      }`}
                    >
                      <Icon
                        name={item.icon}
                        className={`h-4 w-4 ${active ? "text-indigo-300" : ""}`}
                      />
                      {item.label}
                    </Link>
                  );
                })}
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
