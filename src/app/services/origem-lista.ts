/** Apenas listas conhecidas; sem retorno encadeado, comandos de modal ou conteúdo. */
const listas: Record<string, string> = { '/explorar': 'Explorar', '/aprendizado': 'Meu aprendizado', '/painel': 'Painel', '/gestao-mentorias': 'Gestão de mentorias', '/profile': 'Perfil' };
export function origemLista(valor: unknown, fallback = '/explorar'): string {
  if (typeof valor !== 'string' || !valor.startsWith('/') || valor.startsWith('//') || /[\\\s]/.test(valor) || valor.split('?')[0].split('/').some(p => p === '.' || p === '..')) return fallback;
  const url = new URL(valor, 'https://hipatec.invalid');
  if (url.origin !== 'https://hipatec.invalid' || !listas[url.pathname] || /[\\%]/.test(valor.split('?')[0])) return fallback;
  // Preserva somente filtros não sensíveis, paginação, mês e âncora da lista.
  const permitidos = new Map<string, RegExp>(Object.entries({ tipo: /^(Todos|Curso|Mentoria)$/, atividade: /^(Todas as atividades|Em andamento|Concluídas)$/, pagina: /^[1-9]\d{0,3}$/, tamanho: /^(6|12|24|48)$/, mes: /^\d{4}-(0[1-9]|1[0-2])$/ }));
  let valido = true;
  url.searchParams.forEach((valor,chave) => { if (!permitidos.get(chave)?.test(valor) || url.searchParams.getAll(chave).length !== 1) valido=false; });
  if (!valido) return fallback;
  if (url.hash && !/^#(curso|mentoria|evento)-[1-9]\d*$/.test(url.hash)) return fallback;
  return url.pathname + url.search + url.hash;
}
export function rotuloOrigem(origem: string) { return 'Voltar para ' + (listas[origem.split(/[?#]/)[0]] ?? 'Explorar'); }
