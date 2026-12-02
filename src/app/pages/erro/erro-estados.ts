export type CodigoErro = 401 | 403 | 404 | 500;

interface EstadoErro {
  titulo: string;
  mensagem: string;
}

export const ESTADOS_ERRO: Record<CodigoErro, EstadoErro> = {
  401: {
    titulo: 'Entre para continuar',
    mensagem: 'Entre na sua conta para acessar esta página ou continuar de onde parou.',
  },
  403: {
    titulo: 'Acesso não permitido',
    mensagem: 'Você não tem permissão para acessar esta página. Volte ao início para continuar na Hipatec.',
  },
  404: {
    titulo: 'Não encontramos esta página',
    mensagem: 'O endereço pode estar incompleto ou a página pode ter mudado. Você pode conferir o endereço ou voltar ao início.',
  },
  500: {
    titulo: 'Não foi possível continuar',
    mensagem: 'Algo deu errado. Volte ao início ou tente acessar esta página novamente mais tarde.',
  },
};

export function codigoErro(valor: unknown): CodigoErro {
  return valor === 401 || valor === 403 || valor === 500 ? valor : 404;
}
