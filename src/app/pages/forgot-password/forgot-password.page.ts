import { PasswordFieldComponent } from '../../components/password-field/password-field.component';
import { ElementRef, QueryList, ViewChild, ViewChildren } from '@angular/core';
import { Component, OnDestroy, inject } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription, finalize, timeout } from 'rxjs';
import { addIcons } from 'ionicons';
import { mailOutline } from 'ionicons/icons';
import { AuthService } from '../../services/auth.service';

export const RECUPERACAO_PRAZO_MS = 20000;

@Component({
  selector: 'app-forgot-password',
  templateUrl: './forgot-password.page.html',
  styleUrls: ['./forgot-password.page.scss'],
  standalone: true,
  imports: [PasswordFieldComponent, IonicModule, CommonModule, FormsModule, RouterModule]
})
export class ForgotPasswordPage implements OnDestroy {
  @ViewChildren(PasswordFieldComponent) passwordFields?: QueryList<PasswordFieldComponent>;

  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private requisicao?: Subscription;
  private token = '';

  @ViewChild('emailInput') private emailInput?: ElementRef<HTMLInputElement>;
  @ViewChild('senhaInput') private senhaInput?: ElementRef<HTMLInputElement>;
  @ViewChild('confirmacaoInput') private confirmacaoInput?: ElementRef<HTMLInputElement>;
  erroConfirmacao = '';
  erroEmail = '';
  email = '';
  emailEnviado = false;
  enviando = false;
  erro = '';
  erroSenha = '';
  redefinir = false;
  linkValido = false;
  validandoLink = false;
  /** Verificação sem resposta conclusiva (rede/429/5xx): o link pode continuar válido. */
  verificacaoFalhou = false;
  senha = '';
  confirmacao = '';

  constructor() {
    addIcons({ mailOutline });
  }

  ionViewWillEnter(): void {
    this.ionViewWillLeave();
    this.email = '';
    this.erroEmail = '';
    this.emailEnviado = false;
    this.erro = ''; this.erroSenha = ''; this.erroConfirmacao = '';
    this.redefinir = this.route.snapshot.data['redefinir'] === true;
    this.linkValido = false;
    this.validandoLink = false;
    this.verificacaoFalhou = false;
    if (this.redefinir) {
      this.token = new URLSearchParams(this.location.path(true).split('#')[1] ?? '').get('token') ?? '';
      this.linkValido = /^[A-Za-z0-9_-]{43}$/.test(this.token);
      this.location.replaceState('/redefinir-senha');
      if (this.linkValido) this.verificarLink();
    }
  }

  verificarLink(): void {
    this.requisicao?.unsubscribe();
    this.linkValido = false; this.verificacaoFalhou = false; this.erro = ''; this.validandoLink = true;
    this.requisicao = this.auth.validarTokenRecuperacao(this.token)
      .pipe(timeout(RECUPERACAO_PRAZO_MS), finalize(() => this.validandoLink = false))
      .subscribe({
        next: () => this.linkValido = true,
        error: (error: HttpErrorResponse) => {
          // ACH-02: só a recusa do servidor invalida o link; indisponibilidade não destrói o token.
          if (error.status === 400 || error.status === 404 || error.status === 410) {
            this.token = '';
            this.erro = 'O link é inválido, expirou ou já foi utilizado. Solicite um novo link.';
          } else {
            this.verificacaoFalhou = true;
            this.erro = error.status === 429 ? 'Muitas tentativas. Aguarde 15 minutos e verifique o link novamente.'
              : 'Não foi possível verificar o link agora. Verifique sua conexão e tente novamente.';
          }
        }
      });
  }

  ionViewWillLeave(): void {
    this.passwordFields?.forEach(field => field.hide());
    this.requisicao?.unsubscribe();
    this.enviando = false;
    this.token = '';
    this.senha = '';
    this.confirmacao = '';
  }

  ngOnDestroy(): void {
    this.ionViewWillLeave();
  }

  enviarRecuperacao(form: NgForm): void {
    if (this.enviando || this.emailEnviado) return;
    this.erro = ''; this.erroSenha = ''; this.erroConfirmacao = ''; this.erroEmail = '';
    if (form.invalid) {
      form.control.markAllAsTouched();
      if (!this.redefinir) {
        this.erroEmail = this.email.trim() ? 'Informe um e-mail válido.' : 'Informe seu e-mail.';
        this.emailInput?.nativeElement.focus();
      } else {
        const senha = form.controls['senha'];
        const confirmacao = form.controls['confirmacao'];
        this.erroSenha = senha?.hasError('required') ? 'Informe sua nova senha.'
          : senha?.hasError('minlength') ? 'Use pelo menos 8 caracteres.' : '';
        this.erroConfirmacao = confirmacao?.hasError('required') ? 'Confirme sua nova senha.'
          : confirmacao?.hasError('minlength') ? 'Use pelo menos 8 caracteres.' : '';
        (this.erroSenha ? this.senhaInput : this.confirmacaoInput)?.nativeElement.focus();
      }
      return;
    }
    if (this.redefinir) {
      if (!this.linkValido) {
        this.erro = 'Solicite um novo link de recuperação.';
        return;
      }
      if (this.senha !== this.confirmacao) {
        this.erroConfirmacao = 'As senhas precisam ser iguais.';
        this.confirmacaoInput?.nativeElement.focus();
        return;
      }
      if (!this.senha.trim() || new TextEncoder().encode(this.senha).length > 72) {
        this.erroSenha = !this.senha.trim() ? 'Digite uma senha que não seja apenas espaços.' : 'Use uma senha mais curta.';
        this.senhaInput?.nativeElement.focus();
        return;
      }
    }
    this.email = this.email.trim();
    this.enviando = true;
    const pedido = this.redefinir
      ? this.auth.redefinirSenha(this.token, this.senha)
      : this.auth.solicitarRecuperacao(this.email);
    // Prazo: conexão pendurada não deixa "Aguarde…" preso; não há repetição automática.
    this.requisicao = pedido.pipe(timeout(RECUPERACAO_PRAZO_MS), finalize(() => this.enviando = false)).subscribe({
      next: () => {
        this.emailEnviado = true;
        this.token = '';
        this.senha = '';
        this.confirmacao = '';
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 429) {
          this.erro = 'Muitas tentativas. Aguarde 15 minutos antes de tentar novamente.';
        } else if (this.redefinir && error.status === 400) {
          this.linkValido = false;
          this.token = '';
          this.senha = '';
          this.confirmacao = '';
          this.erro = 'O link é inválido, expirou ou já foi utilizado. Solicite um novo link.';
        } else if (this.redefinir && error.status === 422) {
          this.erroSenha = 'Use pelo menos 8 caracteres. Se a senha for muito longa, escolha uma mais curta.';
        } else if (this.redefinir) {
          // Mutação incerta: a troca pode ter ocorrido sem a resposta chegar.
          this.erro = 'Não recebemos a confirmação do servidor. Se a senha já tiver sido alterada, entre com a nova senha; caso contrário, tente novamente.';
        } else if ((error as { name?: string }).name === 'TimeoutError' || error.status === 0 || error.status >= 500) {
          // Pedido incerto: o e-mail pode ter saído; não afirmar falha nem convidar a repetir já.
          this.erro = 'Não recebemos a confirmação do servidor. Se o e-mail estiver cadastrado, as instruções podem ter sido enviadas; confira sua caixa de entrada antes de pedir novamente.';
        } else {
          this.erro = 'Não foi possível concluir agora. Verifique sua conexão e tente novamente.';
        }
      }
    });
  }
}
