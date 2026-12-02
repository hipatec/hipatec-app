import { Comentario } from '../../services/posts.service';
import { agruparConversa } from './conversa-compacta';

const comentario = (id?: string, comentarioPaiId?: string): Comentario =>
  ({ id, comentarioPaiId, autorId: 7, autorNome: 'Autora', texto: id || 'Legado' });

describe('agruparConversa', () => {
  it('conta somente filhos diretos e preserva contexto', () => {
    const grupo = agruparConversa([comentario('a'), comentario('b', 'a'), comentario('c', 'b')]);
    expect(grupo.principais.map(c => c.id)).toEqual(['a']);
    expect(grupo.principais[0].filhos.map(c => c.id)).toEqual(['b']);
    expect(grupo.todos[2].respostaA?.id).toBe('b');
  });

  it('mantém cada registro alcançável uma vez, inclusive ciclos, duplicados e órfãos', () => {
    const dados = [comentario('a', 'b'), comentario('b', 'a'), comentario('c', 'b'),
      comentario('self', 'self'), comentario('orfa', 'removido'), comentario(),
      comentario('dup'), comentario('dup'), comentario('ambigua', 'dup'), comentario(undefined, 'c')];
    const grupo = agruparConversa(dados);
    const fila = [...grupo.principais];
    const vistos = new Set<string>();
    while (fila.length) {
      const atual = fila.shift()!;
      expect(vistos.has(atual.chave)).toBeFalse();
      if (vistos.has(atual.chave)) break;
      vistos.add(atual.chave);
      fila.push(...atual.filhos);
    }
    expect(vistos.size).toBe(dados.length);
    expect(grupo.principais.some(c => c.id === 'orfa')).toBeTrue();
    expect(grupo.principais.some(c => c.id === 'ambigua')).toBeTrue();
  });

  it('não usa recursão mesmo em conversas profundas', () => {
    const grupo = agruparConversa(Array.from({ length: 12000 }, (_, i) => comentario(String(i), i ? String(i - 1) : undefined)));
    expect(grupo.todos.length).toBe(12000);
    expect(grupo.principais.length).toBe(1);
  });
});
