import { Comentario } from '../../services/posts.service';

export interface ComentarioConversa extends Comentario {
  chave: string;
  filhos: ComentarioConversa[];
  respostaA?: Comentario;
}

/** Floresta de leitura: vínculos ambíguos ficam na lista principal. Não altera o payload. */
export function agruparConversa(comentarios: Comentario[]) {
  const frequencias = new Map<string, number>();
  for (const c of comentarios) if (c.id) frequencias.set(c.id, (frequencias.get(c.id) ?? 0) + 1);
  const todos: ComentarioConversa[] = comentarios.map((c, i) => ({ ...c,
    chave: c.id && frequencias.get(c.id) === 1 ? `id:${c.id}` : `indice:${i}`, filhos: []
  })).sort((a, b) => (a.dataCriacao ?? Infinity) - (b.dataCriacao ?? Infinity)
    || (a.id ?? '').localeCompare(b.id ?? ''));
  const porId = new Map(todos.filter(c => c.id && frequencias.get(c.id) === 1).map(c => [c.id!, c]));
  const pais = new Map<ComentarioConversa, ComentarioConversa>();
  for (const c of todos) {
    const pai = c.comentarioPaiId ? porId.get(c.comentarioPaiId) : undefined;
    if (pai && pai !== c) { pais.set(c, pai); c.respostaA = pai; }
  }
  // Corta uma aresta por ciclo, sem recursão ou descarte de registros.
  const resolvidos = new Set<ComentarioConversa>();
  for (const c of todos) {
    const caminho = new Set<ComentarioConversa>();
    let atual: ComentarioConversa | undefined = c;
    while (atual && !resolvidos.has(atual)) {
      if (caminho.has(atual)) { pais.delete(atual); break; }
      caminho.add(atual);
      atual = pais.get(atual);
    }
    caminho.forEach(item => resolvidos.add(item));
  }
  const principais: ComentarioConversa[] = [];
  for (const c of todos) {
    const pai = pais.get(c);
    if (pai) pai.filhos.push(c);
    else principais.push(c);
  }
  return { todos, principais };
}
