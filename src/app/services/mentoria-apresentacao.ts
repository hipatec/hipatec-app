import { Mentoria } from './mentorias.service';

/** Só apresentação: não decide elegibilidade nem converte zero/null em ilimitado. */
export function situacaoVagasMentoria(m: Pick<Mentoria, 'estado' | 'capacidade' | 'participantes'>): string {
  if (m.estado === 'ENCERRADA') return 'Mentoria encerrada';
  if (m.estado !== 'ABERTA') return 'Inscrições indisponíveis · situação não informada';
  if (m.capacidade === 0) return 'Inscrições fechadas · nenhuma vaga disponível';
  if (m.capacidade == null) return 'Inscrições indisponíveis · capacidade não informada';
  return `${m.participantes ?? 0} de ${m.capacidade} vagas ocupadas · ${(m.participantes ?? 0) >= m.capacidade ? 'Lotada' : 'Inscrições abertas'}`;
}
