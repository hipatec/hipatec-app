import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, finalize, shareReplay, tap, timeout } from 'rxjs';
import { environment } from '../../environments/environment';

export interface SessaoRestrita { escopo: 'EXCLUSAO_RESTRITA'; situacao: 'PENDENTE' | 'RECUSADA' | 'REVOGADA'; expiraEm: string; }
export function sessaoRestrita(sessao: Sessao | SessaoRestrita): sessao is SessaoRestrita { return 'escopo' in sessao && sessao.escopo === 'EXCLUSAO_RESTRITA'; }
export interface Sessao { id: number; role: 'estudantes' | 'mentoras' | 'administradores'; }

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly sessaoSubject = new BehaviorSubject<Sessao | null>(null);
  readonly sessaoAtual$ = this.sessaoSubject.asObservable();

  constructor(private http: HttpClient) {}

  solicitarRecuperacao(email: string): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}auth/recuperacao-senha`, { email });
  }

  validarTokenRecuperacao(token: string): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}auth/validar-redefinicao`, { token });
  }

  redefinirSenha(token: string, senha: string): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}auth/redefinir-senha`, { token, senha });
  }

  login(role: Sessao['role'], email: string, senha: string): Observable<Sessao | SessaoRestrita> {
    return this.http.post<Sessao | SessaoRestrita>(`${environment.apiUrl}auth/login`, { role, email, senha })
      .pipe(tap(sessao => { this.limparEstado(); sessionStorage.removeItem('hipatec-password-pending'); if (!sessaoRestrita(sessao)) this.identificar(sessao); }));
  }

  private sessaoEmCurso?: Observable<Sessao>;
  /** Navbar, guard e página pedem a sessão juntos: compartilha só a consulta em curso, sem cache após a resposta. */
  sessao(): Observable<Sessao> {
    return this.sessaoEmCurso ??= this.http.get<Sessao>(`${environment.apiUrl}auth/session`).pipe(
      timeout(15000),
      tap(sessao => this.identificar(sessao)),
      finalize(() => this.sessaoEmCurso = undefined),
      shareReplay({ bufferSize: 1, refCount: true }));
  }

  logout(): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}auth/logout`, {})
      .pipe(tap(() => this.limparEstado()));
  }

  /** Exclusão definitiva pela titular: senha atual + confirmação digitada; o servidor encerra a sessão. */
  excluirConta(senha: string, confirmacao: string): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}auth/conta/excluir`, { senha, confirmacao })
      .pipe(tap(() => this.limparEstado()));
  }

  estadoRestrito(): Observable<SessaoRestrita> {
    return this.http.get<SessaoRestrita>(`${environment.apiUrl}auth/restrita`).pipe(timeout(15000), tap(() => this.limparEstado()));
  }

  excluirContaRestrita(senha: string, confirmacao: string): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}auth/restrita/excluir`, { senha, confirmacao })
      .pipe(tap(() => this.limparEstado()));
  }

  /** Compatibilidade com componente antigo não roteado: nunca reabre exclusão pública. */
  excluirContaSemSessao(_role: 'estudantes' | 'mentoras', _email: string, senha: string, confirmacao: string): Observable<void> {
    return this.excluirContaRestrita(senha, confirmacao);
  }

  limparEstado(): void {
    for (const chave of ['userId', 'userRole', 'perfil', 'pfpPerfil', 'perfilNome', 'auth_token', 'userEmail']) {
      localStorage.removeItem(chave);
    }
    this.sessaoSubject.next(null);
  }

  private identificar(sessao: Sessao): void {
    this.sessaoSubject.next(sessao);
  }
}
