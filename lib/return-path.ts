/**
 * Navegação de volta depois de um formulário aberto em modal.
 *
 * Um mesmo modal pode ser aberto em páginas diferentes (lista de chamados,
 * painel, início). Para não devolver o usuário à tela onde o componente nasceu,
 * o modal grava a página de origem no campo `return_path` do formulário e as
 * ações usam esse caminho no redirect final.
 */

/** Parâmetros que abrem modais ou exibem avisos: não devem voltar na URL. */
const TRANSIENT_PARAMS = [
  "novo",
  "editar",
  "rascunho",
  "entrada",
  "voltar",
  "retorno",
  "modal",
  "personalizar",
  "ok",
  "erro",
];

/** Aceita apenas caminhos internos, evitando redirecionamentos abertos. */
export function safeInternalPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return null;
  return raw;
}

/** Caminho de origem enviado pelo modal (`return_path`), quando válido. */
export function formReturnPath(formData: FormData): string | null {
  return safeInternalPath(formData.get("return_path"));
}

/** Acrescenta parâmetros a um caminho interno, preservando a query existente. */
export function withQuery(path: string, query: string): string {
  if (!query) return path;
  const hashIndex = path.indexOf("#");
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : "";
  const base = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const separator = base.includes("?") ? "&" : "?";
  return `${base}${separator}${query}${hash}`;
}

/**
 * Limpa o caminho de origem: remove os parâmetros que reabririam o modal, para
 * que a volta caia na página normal (com os filtros que estavam aplicados).
 */
export function cleanOriginPath(href: string): string {
  const hashIndex = href.indexOf("#");
  const hash = hashIndex >= 0 ? href.slice(hashIndex) : "";
  const withoutHash = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
  const queryIndex = withoutHash.indexOf("?");
  if (queryIndex < 0) return withoutHash + hash;

  const base = withoutHash.slice(0, queryIndex);
  const params = new URLSearchParams(withoutHash.slice(queryIndex + 1));
  for (const key of TRANSIENT_PARAMS) params.delete(key);
  const search = params.toString();
  return `${base}${search ? `?${search}` : ""}${hash}`;
}
