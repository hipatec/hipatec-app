/** Somente o segmento admin real; a query nunca define o papel. */
export function destinoAdmin(valor: unknown): boolean {
  const seguro = retornoSeguro(valor);
  return !!seguro && /^\/admin(?:\/|[?#]|$)/.test(seguro);
}

/** Retorno de navegação, nunca URL de rede. Caminhos ambíguos e fluxos de auth/erro são recusados. */
export function retornoSeguro(valor: unknown): string | null {
  if (typeof valor !== 'string' || !valor.startsWith('/') || valor.startsWith('//') || /\s/.test(valor)) return null;
  let decoded: string;
  try { decoded = decodeURIComponent(valor); } catch { return null; }
  if (/[\\\x00-\x1f\x7f]/.test(decoded) || decoded.startsWith('//')) return null;
  const path = valor.split(/[?#]/, 1)[0];
  if (path.includes('%') || path.includes(';') || path.includes('//') || path.split('/').some(p => p === '.' || p === '..')) return null;
  const root = path.split('/')[1];
  return ['home', 'explorar', 'aprendizado', 'profile', 'post', 'painel', 'mentorias', 'gestao-mentorias', 'vagas', 'configuracoes', 'onboarding', 'admin'].includes(root) ? valor : null;
}
