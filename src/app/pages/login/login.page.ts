import { retornoSeguro, destinoAdmin } from '../../services/retorno-seguro';
import { PasswordFieldComponent } from '../../components/password-field/password-field.component';
import { QueryList, ViewChildren } from '@angular/core';
import { Component, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
// import { HttpClientModule } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonLabel, IonSegment, IonSegmentButton } from '@ionic/angular/standalone';
import { AuthService, sessaoRestrita } from '../../services/auth.service';
import { FeedbackService } from '../../services/feedback.service';
import { timeout } from 'rxjs';


@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: true,
  imports: [PasswordFieldComponent, IonLabel, IonSegment, IonSegmentButton, CommonModule, FormsModule, RouterLink] // adicionei o RouterLink aqui
})
export class LoginPage {
  ionViewWillLeave() { this.passwordFields?.forEach(field => field.hide()); }
  // Página em cache: erro de uma tentativa anterior não reaparece ao voltar de outra rota (F5).
  ionViewWillEnter() { if (!this.enviando) { this.erro = ''; this.tentou = false; } }

  @ViewChildren(PasswordFieldComponent) passwordFields?: QueryList<PasswordFieldComponent>;


  role: 'estudantes' | 'mentoras' | 'administradores' = 'estudantes';
  erro = '';
  tentou = false;
  enviando = false;
  email = '';
  password = '';

  /** Aviso flutuante vindo do cadastro/exclusão já aceitos pela API; fica até a pessoa fechar. */
  private avisoChegada?: number;

  private retorno: string | null = null;

  constructor(private auth: AuthService, private router: Router, route: ActivatedRoute, private host: ElementRef<HTMLElement>,
    private feedback: FeedbackService) {
    // O Ionic reaproveita a página de login em cache: o snapshot do construtor não veria um novo ?cadastro=.
    route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(query => {
      this.retorno = retornoSeguro(query.get('retorno'));
      const cadastro = query.get('cadastro');
      const chegada = cadastro === 'mentoras'
        ? 'Cadastro recebido. Você poderá entrar como mentora depois da aprovação da equipe.'
        : cadastro === 'estudantes' ? 'Cadastro realizado. Entre com seu e-mail ou usuário e sua senha.'
          : query.get('conta') === 'excluida' ? 'Sua conta foi excluída e a sessão foi encerrada.' : '';
      if (this.avisoChegada) this.feedback.fechar(this.avisoChegada);
      this.avisoChegada = chegada ? this.feedback.sucesso(chegada, true) : undefined;
      if (cadastro === 'mentoras' || cadastro === 'estudantes') this.role = cadastro;
      // Entrada de administração só por link direto (/login?acesso=admin); não aparece para o público.
      if (query.get('acesso') === 'admin' || destinoAdmin(this.retorno)) this.role = 'administradores';
      else if (this.role === 'administradores') this.role = 'estudantes';
    });
  }

  // As credenciais são as mesmas nos dois papéis: trocar o papel não apaga o que foi digitado.
  switchRole(ev: any) {
    this.role = ev.detail?.value || 'estudantes';
    this.erro = '';
    this.tentou = false;
  }

  login() {
    if (this.enviando) return;
    // Preenchimento automático do navegador pode não disparar input: o valor visível é o enviado.
    const campo = (id: string) => this.host.nativeElement.querySelector<HTMLInputElement>('#' + id)?.value;
    // O DOM vence inclusive vazio: apagar sem input não pode reaproveitar credenciais antigas.
    this.email = campo('login-identifier') ?? this.email;
    this.password = campo('login-password') ?? this.password;
    this.tentou = true; this.erro = '';
    if (!this.email || !this.password) {
      document.getElementById(!this.email ? 'login-identifier' : 'login-password')?.focus();
      return;
    }

    this.enviando = true;
    // Sem prazo, uma conexão pendurada deixava "Entrando…" para sempre. Não há repetição automática.
    this.auth.login(this.role, this.email, this.password).pipe(timeout(LOGIN_PRAZO_MS))
      .subscribe({
        next: sessao => {
          this.tentou = false; // encerra a validação antes da limpeza e da navegação assíncrona.
          this.password = '';
          if (sessaoRestrita(sessao)) { this.redirecionar('/conta-restrita'); return; }
          const retorno = destinoAdmin(this.retorno) && sessao.role !== 'administradores' ? null : this.retorno;
          this.redirecionar(retorno ?? (sessao.role === 'administradores' ? '/admin' : '/home'));
        },
        error: (err) => {
          this.enviando = false;
          this.password = '';
          this.tentou = false; // a senha foi limpa por segurança, não por omissão: sem "Informe sua senha".
          this.erro = mensagemLogin(err, this.role);
        }
      });
  }

  protected redirecionar(destino: string) {
    window.location.assign(destino);
  }
}

export const LOGIN_PRAZO_MS = 20000;

/** Só 401 significa credencial recusada; indisponibilidade, limite e segurança têm mensagens próprias (ACH-01, F4). */
export function mensagemLogin(err: { status?: number; name?: string; error?: unknown }, role: string): string {
  if (err.name === 'TimeoutError') return 'O servidor não respondeu a tempo. Confira sua conexão e tente novamente.';
  if (err.status === 401) return 'E-mail, usuário ou senha inválidos';
  if (err.status === 403) return 'Não foi possível validar a segurança da sessão. Atualize a página e tente novamente.';
  if (err.status === 429) return 'Muitas tentativas. Aguarde 15 minutos.';
  if (err.status === 0) return 'Não foi possível conectar. Tente novamente.';
  if (err.status === 400) return 'Não foi possível validar os dados enviados. Revise o e-mail ou usuário e a senha.';
  return 'O serviço de login está indisponível no momento. Tente novamente em instantes.';
}
