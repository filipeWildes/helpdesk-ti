/**
 * Ponto único de importação dos modelos de leitura (camada Model).
 *
 * A implementação vive em `lib/models/<domínio>.ts`. Este arquivo apenas
 * reexporta as consultas para as views e controllers, mantendo os imports estáveis.
 */

export * from "./models/shared";
export * from "./models/catalog";
export * from "./models/tickets";
export * from "./models/form-fields";
export * from "./models/equipment";
export * from "./models/printing";
export * from "./models/dashboard";
export * from "./models/reports";
