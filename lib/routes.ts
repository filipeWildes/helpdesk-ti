/**
 * Caminhos das telas do sistema.
 *
 * As ações (controllers) precisam devolver o usuário para a tela certa depois de
 * criar, editar ou excluir um registro. Manter esses caminhos em um único módulo
 * evita strings duplicadas e deixa a navegação previsível.
 */

export const PRINTING_PATH = "/admin/impressao";
export const PRINTING_LIST_PATH = "/admin/impressao/lista";
export const PRINTING_MOVEMENTS_PATH = "/admin/impressao/movimentacoes";

export const IT_SUPPLIES_PATH = "/admin/informatica";
export const IT_SUPPLIES_LIST_PATH = "/admin/informatica/lista";
export const IT_SUPPLIES_MOVEMENTS_PATH = "/admin/informatica/movimentacoes";

/** Histórico único das movimentações dos insumos de impressão e de informática. */
export const SUPPLIES_MOVEMENTS_PATH = "/admin/insumos/movimentacoes";

/** Módulo E-mail (Microsoft 365). A raiz escolhe o tipo de e-mail a enviar. */
export const EMAIL_PATH = "/admin/email";
export const EMAIL_SENT_PATH = "/admin/email/enviados";
export const EMAIL_SETTINGS_PATH = "/admin/email/configuracoes";

/** Caixa de entrada do módulo E-mail: as entradas analisadas pela IA. */
export const EMAIL_INBOX_PATH = "/admin/email/entrada";

/** Caixa de saída do módulo E-mail: os e-mails enviados pela conta Microsoft. */
export const EMAIL_OUTBOX_PATH = "/admin/email/saida";

/** Fila de reenvio: rascunhos cujo envio falhou, com o motivo e as tentativas. */
export const EMAIL_FAILED_PATH = "/admin/email/falhas";

/** Entradas que saíram da caixa de entrada sem gerar chamado. */
export const EMAIL_DISMISSED_PATH = "/admin/email/dispensados";

/** Módulo Teams: a caixa de entrada dos chats 1:1 lidos pela IA. */
export const TEAMS_PATH = "/admin/teams";
export const TEAMS_INBOX_PATH = "/admin/teams/entrada";

/** Configurações do Teams, no modelo das Configurações de e-mail. */
export const TEAMS_SETTINGS_PATH = "/admin/teams/configuracoes";

/** Chats dispensados do Teams: saíram da caixa de entrada sem abrir chamado. */
export const TEAMS_DISMISSED_PATH = "/admin/teams/dispensados";

/** Caixa de rascunhos do Teams: chamados iniciados por chats e ainda não enviados. */
export const TEAMS_DRAFTS_PATH = "/admin/teams/rascunhos";

/** Módulo WhatsApp: a caixa de entrada das mensagens recebidas pela Meta. */
export const WHATSAPP_PATH = "/admin/whatsapp";
export const WHATSAPP_INBOX_PATH = "/admin/whatsapp/entrada";

/** Configurações de I.A., onde ficam as credenciais do Microsoft Graph. */
export const AI_SETTINGS_PATH = "/admin/configuracoes/ia";

/** Conversas dispensadas do WhatsApp: saíram da caixa de entrada sem abrir chamado. */
export const WHATSAPP_DISMISSED_PATH = "/admin/whatsapp/dispensados";

/** Caixa de rascunhos do WhatsApp: chamados iniciados por mensagens e ainda não enviados. */
export const WHATSAPP_DRAFTS_PATH = "/admin/whatsapp/rascunhos";

/** Configurações do WhatsApp: endereço de retorno de chamada e mensagens recebidas. */
export const WHATSAPP_SETTINGS_PATH = "/admin/configuracoes/whatsapp";

export const EQUIPMENT_PATH = "/admin/equipamentos";
export const PRINTERS_PATH = "/admin/equipamentos/impressoras";
/** Movimentações de insumos vinculadas aos equipamentos. */
export const EQUIPMENT_MOVEMENTS_PATH = "/admin/equipamentos/movimentacoes";

/** Tela de listagem de cada categoria de equipamento. */
export const EQUIPMENT_CATEGORY_PATHS = {
  computador: "/admin/equipamentos/computadores",
  smartphone: "/admin/equipamentos/smartphones",
  monitor: "/admin/equipamentos/monitores",
  rede: "/admin/equipamentos/rede",
  outro: "/admin/equipamentos/outros",
} as const;
