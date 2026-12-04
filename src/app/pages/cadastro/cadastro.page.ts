import { timeout } from 'rxjs';
import { ElementRef } from '@angular/core';
import { PasswordFieldComponent } from '../../components/password-field/password-field.component';
import { QueryList, ViewChildren } from '@angular/core';
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonLabel, IonSegment, IonSegmentButton } from '@ionic/angular/standalone';
import { EstudanteService } from '../../services/estudante.service';
import { MentoraService } from '../../services/mentora.service';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';


@Component({
  selector: 'app-cadastro',
  templateUrl: './cadastro.page.html',
  styleUrls: ['./cadastro.page.scss'],
  standalone: true,
  imports: [PasswordFieldComponent, IonLabel, IonSegment, IonSegmentButton, CommonModule, FormsModule, RouterLink]
})
export class CadastroPage {
  erro = '';
  tentou = false;
  enviando = false;
  ionViewWillLeave() { this.passwordFields?.forEach(field => field.hide()); }

  @ViewChildren(PasswordFieldComponent) passwordFields?: QueryList<PasswordFieldComponent>;


  role: 'estudantes' | 'mentoras' = 'estudantes';
  nome = '';
  email = '';
  senha = '';
  confirmacao = '';
  dataNascimento = '';
  usuario = '';
  /** Campos já visitados: o erro aparece ao sair do campo, não enquanto a pessoa digita pela primeira vez. */
  tocados: Partial<Record<Campo, boolean>> = {};
  readonly hoje = new Date().toLocaleDateString('sv-SE');

  constructor(
    private estudanteService: EstudanteService,
    private mentoraService: MentoraService,
    private auth: AuthService, private router: Router,
    private host: ElementRef<HTMLElement>,
  ) { }

  // Os dados digitados valem para os dois papéis; trocar o papel não apaga o formulário.
  switchRole(ev: any) {
    this.role = ev.detail?.value || 'estudantes';
    this.erro = '';
  }

  /** Mesmas regras do servidor (EstudanteService/MentoraService.salvar); o servidor continua validando. */
  get erros(): Record<Campo, string> {
    const nascimento = this.dataNascimento;
    return {
      nome: !this.nome.trim() ? 'Informe seu nome.' : this.nome.length > 100 ? 'Use até 100 caracteres.' : '',
      dataNascimento: !nascimento ? 'Informe sua data de nascimento.'
        : !/^\d{4}-\d{2}-\d{2}$/.test(nascimento) || nascimento >= this.hoje ? 'Informe uma data anterior a hoje.' : '',
      email: !this.email.trim() ? 'Informe seu e-mail.'
        : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim()) || this.email.trim().length > 254 ? 'Informe um e-mail válido, como nome@exemplo.com.' : '',
      usuario: !this.usuario.trim() ? 'Informe um nome de usuário.' : this.usuario.length > 100 ? 'Use até 100 caracteres.' : '',
      senha: !this.senha ? 'Crie uma senha.' : this.senha.length < 8 ? 'Use pelo menos 8 caracteres.'
        : new TextEncoder().encode(this.senha).length > 72 ? 'Use uma senha mais curta.' : '',
      confirmacao: !this.confirmacao ? 'Repita a senha.' : this.confirmacao !== this.senha ? 'A confirmação não confere com a senha.' : ''
    };
  }

  mostrarErro(campo: Campo): string {
    return this.tentou || this.tocados[campo] ? this.erros[campo] : '';
  }

  cadastrar() {
    if (this.enviando) return;
    this.tentou = true; this.erro = '';
    const invalido = CAMPOS.find(campo => this.erros[campo]);
    if (invalido) {
      this.host.nativeElement.querySelector<HTMLElement>('#cadastro-' + (invalido === 'senha' ? 'password' : invalido))?.focus();
      return;
    }

    const payload = {
      nome: this.nome.trim(),
      email: this.email.trim(),
      senha: this.senha,
      dataNascimento: this.dataNascimento,
      usuario: this.usuario.trim(),
    };

    const papelEnviado = this.role;
    const request = papelEnviado === 'estudantes'
      ? this.estudanteService.create(payload)
      : this.mentoraService.create(payload);

    this.enviando = true;
    request.pipe(timeout(20000)).subscribe({
      next: () => {
        this.enviando = false;
        // O Ionic pode manter esta página no outlet após navegar ao login.
        this.tentou = false;
        this.tocados = {};
        this.role = 'estudantes';
        this.nome = this.email = this.usuario = this.dataNascimento = this.senha = this.confirmacao = '';
        this.passwordFields?.forEach(field => field.hide());
        this.router.navigate(['/login'], { queryParams: { cadastro: papelEnviado } });
      },
      error: err => {
        this.enviando = false;
        // 409 é genérico no servidor: não revela se o e-mail ou usuário já existe.
        this.erro = err.status === 409
          ? 'Não foi possível concluir o cadastro com estes dados. Se você já tem conta, entre ou recupere sua senha.'
          : err.status === 400
            ? 'O servidor recusou os dados. Confira os campos e tente novamente.'
            : err.status === 429
              ? 'Muitas tentativas. Aguarde antes de tentar novamente.'
              : 'Cadastro sem confirmação. Ele pode ter sido criado; tente entrar ou recuperar a senha antes de enviar novamente. Seus dados foram mantidos.';
      }
    });
  }

}

type Campo = 'nome' | 'dataNascimento' | 'email' | 'usuario' | 'senha' | 'confirmacao';
const CAMPOS: Campo[] = ['nome', 'dataNascimento', 'email', 'usuario', 'senha', 'confirmacao'];
