/** Contrato lexical compartilhado com VagaUrl: sem correção, DNS ou preview. */
export function candidaturaExterna(valor: unknown): { url: string; hostname: string } | null {
  if (typeof valor !== 'string' || !valor || valor.length > 1000 || !valor.startsWith('https://') ||
      /[\s\p{Cc}\p{Cf}\\]/u.test(valor) || /%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(valor)) return null;
  const authority = /^https:\/\/([^/?#]+)/.exec(valor)?.[1];
  if (!authority || authority.includes('@')) return null;
  const match = /^([a-z0-9.-]+)(?::([1-9][0-9]{0,4}))?$/i.exec(authority);
  if (!match) return null;
  const host = match[1].toLowerCase();
  const labels = host.split('.');
  const tld = labels[labels.length - 1];
  if (host.length > 253 || labels.length < 2 || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
      !/^[a-z]{2,63}$/.test(tld) || ['localhost', 'local', 'localdomain', 'internal', 'intranet', 'lan', 'home', 'onion', 'test', 'invalid'].includes(tld) ||
      host.endsWith('.home.arpa') || (match[2] && Number(match[2]) > 65535)) return null;
  // URI estrita no servidor: escapes incompletos e caracteres que o browser corrigiria são recusados.
  if (valor.indexOf('#') !== valor.lastIndexOf('#')) return null;
  if (/%(?![0-9a-f]{2})|[<>"{}|^`\[\]]/i.test(valor)) return null;
  try {
    const url = new URL(valor);
    return url.protocol === 'https:' && url.hostname === host && !url.username && !url.password
      ? { url: valor, hostname: host } : null;
  } catch { return null; }
}
