import { Observable, catchError, map, of, tap, throwError } from 'rxjs';
import { requisicaoId } from './requisicao-id';

export interface EstadoIntencao { status: 'CONFIRMADA' | 'AUSENTE' | 'REMOVIDA'; }
export interface ResultadoIntencao { texto: string; confirmada: boolean; }

/** Um compositor, uma intenção: verificar nunca repete POST; retry explícito conserva chave e payload originais. */
export class IntencaoSocial {
  id = requisicaoId();
  pendente = false;
  podeRepetir = false;
  mensagem = '';
  private texto = '';
  private envio?: () => Observable<unknown>;
  private consulta?: () => Observable<EstadoIntencao>;

  enviar(texto: string, envio: () => Observable<unknown>, consulta: () => Observable<EstadoIntencao>): Observable<ResultadoIntencao> {
    if (this.pendente) return this.verificar();
    this.texto = texto; this.envio = envio; this.consulta = consulta;
    return this.executar();
  }

  repetir(): Observable<ResultadoIntencao> {
    return this.pendente && this.podeRepetir ? this.executar() : of({ texto: this.texto, confirmada: false });
  }

  private executar(): Observable<ResultadoIntencao> {
    const jaPendente = this.pendente;
    this.podeRepetir = false; this.mensagem = '';
    return this.envio!().pipe(map(() => this.concluir(true)), catchError(erro => {
      this.pendente = jaPendente || ![400, 401, 403, 404, 410, 413, 422, 429, 507].includes(erro.status);
      if (this.pendente) this.mensagem = 'O servidor não confirmou o envio. Verifique o envio anterior antes de publicar o rascunho atual.';
      return throwError(() => erro);
    }));
  }

  private verificar(): Observable<ResultadoIntencao> {
    this.podeRepetir = false;
    return this.consulta!().pipe(map(estado => {
      if (estado.status === 'CONFIRMADA') return this.concluir(true);
      if (estado.status === 'REMOVIDA') {
        const resultado = this.concluir(false);
        this.mensagem = 'O conteúdo anterior foi removido. Seu rascunho foi preservado; nada foi reenviado.';
        return resultado;
      }
      this.podeRepetir = true;
      this.mensagem = 'Envio ainda não localizado. Você pode verificar novamente ou repetir apenas o envio original. O rascunho atual será preservado.';
      return { texto: this.texto, confirmada: false };
    }), tap({ error: () => { this.mensagem = 'Não foi possível verificar o envio anterior. Preserve o rascunho e tente verificar novamente.'; } }));
  }

  private concluir(confirmada: boolean): ResultadoIntencao {
    this.pendente = false; this.podeRepetir = false; this.id = requisicaoId();
    this.mensagem = confirmada ? 'Envio anterior confirmado. Seu novo rascunho foi preservado.' : '';
    return { texto: this.texto, confirmada };
  }
}
