/**
 * Ponto único de importação das server actions (camada Controller).
 *
 * A implementação vive em `lib/controllers/<domínio>.ts`. Este arquivo apenas
 * reexporta as ações para as views e componentes, mantendo os imports estáveis.
 */

export { loginAction, logoutAction } from "./controllers/auth";
export { markTicketViewedAction, restoreTicketAction, purgeTicketAction, createTicketAction, confirmTicketAction, discardTicketDraftAction, saveTicketDraftAction, updateDraftRequesterAction, deleteOwnTicketAction, deleteTicketAction, deleteTicketDraftAction, restoreTicketDraftAction, purgeTicketDraftAction, updateOwnTicketAction, addMessageAction, updateTicketAction, finalizeTicketAction, claimTicketAction, delegateTicketAction } from "./controllers/tickets";
export { createTeamAction, updateTeamAction, deleteTeamAction } from "./controllers/teams";
export { createUserAction, updateUserAction, deleteUserAction, toggleUserAction, resetPasswordAction, changePasswordAction, updateProfilePhotoAction } from "./controllers/users";
export { createEquipmentAction, updateEquipmentAction, deleteEquipmentAction } from "./controllers/equipment";
export { createSectorAction, updateSectorAction, deleteSectorAction } from "./controllers/sectors";
export { createCityAction, updateCityAction, deleteCityAction, createBranchAction, updateBranchAction, deleteBranchAction } from "./controllers/locations";
export { reorderDashboardAction, saveTicketColumnsAction, saveTableColumnWidthsAction, saveTableColumnLayoutAction, toggleDashboardWidgetAction, saveDashboardModeAction } from "./controllers/dashboard";
export { createDashboardBlockAction, updateDashboardBlockAction, deleteDashboardBlockAction, moveDashboardBlockAction } from "./controllers/dashboard-blocks";
export { createFormFieldAction, updateFormFieldAction, deleteFormFieldAction, moveFormFieldAction, toggleFormFieldAction } from "./controllers/form-fields";
export { createPrinterAction, updatePrinterAction, deletePrinterAction, createSupplyAction, updateSupplyAction, deleteSupplyAction, createSupplyMovementAction, undoSupplyMovementAction } from "./controllers/printing";
export { clearActivityLogAction } from "./controllers/activity";
export { saveWhatsappVerifyTokenAction, saveWhatsappCredentialsAction, saveWhatsappCallbackUrlAction, testWhatsappWebhookAction, sendWhatsappMessageAction, saveWhatsappIntakeInstructionsAction } from "./controllers/whatsapp";
export {
  saveEmailCredentialsAction,
  saveEmailSenderAction,
  createEmailTypeAction,
  deleteEmailTypeAction,
  saveEmailTemplateAction,
  addEmailRecipientAction,
  updateEmailRecipientAction,
  deleteEmailRecipientAction,
  previewEmailAction,
  regenerateEmailAction,
  updateEmailDraftAction,
  saveEmailDraftAction,
  sendEmailAction,
  deleteEmailMessageAction,
  restoreEmailMessageAction,
  purgeEmailMessageAction,
} from "./controllers/email";
export {
  setAiTriageAction,
  setAiProvidersAction,
  setAiProviderEnabledAction,
  saveMicrosoftIntakeInstructionsAction,
  saveEmailOutgoingInstructionsAction,
  saveTeamsIntakeInstructionsAction,
  addAiKeyAction,
  updateAiKeyAction,
  deleteAiKeyAction,
  activateAiKeyAction,
  removeMicrosoftConfigAction,
  addMicrosoftConfigAction,
} from "./controllers/settings";
export {
  disconnectMicrosoftAction,
  toggleMicrosoftAutoSyncAction,
  saveMicrosoftRedirectUriAction,
  saveMicrosoftConfigLabelAction,
  syncMicrosoftIntakeAction,
  setMicrosoftAnalysisMinutesAction,
  setTeamsAnalysisMinutesAction,
  generateIntakeTicketAction,
  dismissIntakeItemAction,
  restoreDismissedIntakeItemAction,
  purgeDismissedIntakeItemAction,
} from "./controllers/microsoft";
