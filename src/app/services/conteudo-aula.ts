import { AulaCurso } from './cursos.service';

export function linkAulaSeguro(link: string | null): string | null {
  if (!link) return null;
  try {
    const url = new URL(link);
    return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
export function conteudoAulaDisponivel(a: AulaCurso): boolean {
  switch (a.tipo ?? 'LEGADO') {
    case 'TEXTO': return !!a.texto?.trim() && !a.link;
    case 'PDF': case 'VIDEO': return (materialInterno(a) || !!linkAulaSeguro(a.link)) && !a.texto?.trim();
    case 'LEGADO': return a.link?.trim() ? !!linkAulaSeguro(a.link) : !!a.texto?.trim();
    default: return false;
  }
}

/** Referência de biblioteca administrada; nenhum endereço externo vira recurso embutido. */
export function materialInterno(a: AulaCurso): boolean {
  const ext = a.tipo === 'PDF' ? 'pdf' : a.tipo === 'VIDEO' ? 'mp4' : null;
  return !!ext && new RegExp('^material:[A-Za-z0-9][A-Za-z0-9_-]{0,100}\\.' + ext + '$').test(a.link ?? '');
}

/** Compatibilidade de referência HTTPS já persistida; nunca autoriza incorporação. */
export function materialExternoLegado(a: AulaCurso): boolean {
  return !!a.id && (a.tipo === 'PDF' || a.tipo === 'VIDEO') && !!linkAulaSeguro(a.link);
}
