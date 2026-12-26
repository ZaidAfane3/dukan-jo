import { sanitizeDesign } from "@/components/safeDesign";

/** The design in a save's `config`, by the same rules as every store design; null when it is not one */
export function sentDesign(body: Record<string, unknown> | null) {
  if (!body || typeof body.config !== "object" || body.config === null || Array.isArray(body.config)) return null;
  const config = sanitizeDesign(body.config);
  return Array.isArray(config.sections) ? { ...config, sections: config.sections } : null;
}
