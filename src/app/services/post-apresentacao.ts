import { Perfil } from './perfil.service';
import { contaDoPerfil } from './perfil-identidade';

/** Apresentação comum: a identidade atual do perfil prevalece sobre a foto do post. */
export function apresentarPost(post: any, perfis: Perfil[]): any {
  const perfil = perfis.find(p => Number(p.id) === Number(post.autorId));
  const avatar = perfil?.pfp || post.autorFoto || post.avatar || '';
  return {
    ...post,
    repostOriginal: post.repostOriginal ? apresentarPost(post.repostOriginal, perfis) : undefined,
    autor: perfil?.nome || perfil?.usuario || post.autor || `Usuário ${post.autorId}`,
    autorRole: contaDoPerfil(perfil)?.role ?? post.autorRole ?? 'estudantes',
    avatar, autorFoto: avatar,
    conteudo: post.conteudo || post.texto || '',
    tempo: tempoPublicacao(post.dataCriacao),
    curtidas: post.likesCount, comentarios: post.commentsCount, reposts: post.repostsCount
  };
}

export function tempoPublicacao(timestamp?: number): string {
  if (!timestamp || isNaN(timestamp)) return '';
  const minutos = Math.floor((Date.now() - timestamp) / 60000);
  if (minutos < 1) return 'agora';
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  const dias = Math.floor(horas / 24);
  return `há ${dias} dia${dias > 1 ? 's' : ''}`;
}
