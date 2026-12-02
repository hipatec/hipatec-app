export type AreaAdmin = 'perfis' | 'denuncias' | 'conteudos';

/** Textos das três áreas: o painel /admin, os títulos das rotas e o cabeçalho de cada página usam a mesma fonte. */
export const AREAS_ADMIN: Record<AreaAdmin, { titulo: string; descricao: string }> = {
  perfis: {
    titulo: 'Perfis de mentoras',
    descricao: 'Aprove, recuse ou revogue o acesso de mentoras. Cada decisão fica registrada com quem decidiu, quando e por quê.'
  },
  denuncias: {
    titulo: 'Denúncias',
    descricao: 'Analise denúncias de publicações e respostas. A cópia do conteúdo denunciado fica preservada como evidência.'
  },
  conteudos: {
    titulo: 'Conteúdos',
    descricao: 'Remova publicações e comentários de outras pessoas com motivo registrado, mesmo sem denúncia.'
  }
};
