/**
 * Valida e normaliza URLs externas exigindo estritamente protocolo `https://`,
 * bloqueando `javascript:`, `data:`, `vbscript:` e `http://` inseguro.
 */
export function sanitizeHttpsUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Remove blocos `<script>`/`<style>`, tags HTML residuais e caracteres de controle.
 */
export function sanitizeExternalText(input: string, maxLength = 300): string {
  const cleaned = input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 3).trim()}...`;
}
