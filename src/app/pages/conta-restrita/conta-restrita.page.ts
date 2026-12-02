import { AfterViewChecked, Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { timeout } from 'rxjs';
import { AuthService, SessaoRestrita } from '../../services/auth.service';
import { PasswordFieldComponent } from '../../components/password-field/password-field.component';
import { mensagemExclusao } from '../../components/content-form-modal/delete-account-modal.component';

@Component({ selector: 'app-conta-restrita', standalone: true,
  imports: [CommonModule, FormsModule, PasswordFieldComponent],
  templateUrl: './conta-restrita.page.html', styleUrls: ['./conta-restrita.page.scss'] })
export class ContaRestritaPage implements OnDestroy, AfterViewChecked {
  estado?: SessaoRestrita;
  carregando = true; enviando = false; confirmando = false;
  senha = ''; confirmacao = ''; erro = '';
  @ViewChild('senhaInput') private senhaInput?: ElementRef<HTMLInputElement>;
  @ViewChild('abrirBotao') private abrirBotao?: ElementRef<HTMLButtonElement>;
  private focoPendente = false;
  abrir() { this.confirmando = true; this.focoPendente = true; }
  ngAfterViewChecked() {
    if (!this.focoPendente) return;
    const alvo = this.confirmando ? this.senhaInput : this.abrirBotao;
    if (alvo) { alvo.nativeElement.focus(); this.focoPendente = false; }
  }
  readonly titulos = {
    PENDENTE: 'Cadastro aguardando aprovação',
    RECUSADA: 'Cadastro recusado',
    REVOGADA: 'Aprovação revogada'
  };
  readonly mensagens = {
    PENDENTE: 'Seu cadastro de mentora está aguardando a aprovação da equipe.',
    RECUSADA: 'Seu cadastro de mentora foi recusado pela equipe.',
    REVOGADA: 'A aprovação do seu cadastro de mentora foi revogada pela equipe.'
  };
  constructor(private auth: AuthService) {}
  ionViewWillEnter() {
    this.auth.estadoRestrito().subscribe({
      next: estado => {
        this.estado = estado; this.carregando = false;
        // O servidor decide a validade; o relógio local pode estar adiantado.
      },
      error: () => { this.carregando = false; this.expirar(); }
    });
  }
  ngOnDestroy() { this.senha = ''; }
  ionViewWillLeave() { this.focoPendente = false; this.senha = ''; this.confirmacao = ''; this.confirmando = false; }
  private expirar() {
    this.focoPendente = false;
    this.estado = undefined; this.senha = ''; this.confirmacao = ''; this.confirmando = false;
    this.auth.limparEstado(); this.erro = 'Esta sessão não está mais disponível. Saia e entre novamente para continuar.';
  }
  cancelar() { if (!this.enviando) { this.confirmando = false; this.focoPendente = true; this.senha = ''; this.confirmacao = ''; this.erro = ''; } }
  excluir() {
    if (this.enviando || !this.estado) return;
    this.erro = !this.senha ? 'Informe sua senha atual.' : this.confirmacao !== 'EXCLUIR' ? 'Digite EXCLUIR para confirmar.' : '';
    if (this.erro) return;
    this.enviando = true;
    this.auth.excluirContaRestrita(this.senha, this.confirmacao).pipe(timeout(20000)).subscribe({
      next: () => { this.senha = ''; this.enviando = false; this.sairDaPagina('/login?conta=excluida'); },
      error: e => { this.senha = ''; this.enviando = false; this.erro = mensagemExclusao(e); if (e.status === 401) this.expirar(); else this.focoPendente = true; }
    });
  }
  sair() {
    if (this.enviando) return;
    this.enviando = true; this.senha = '';
    this.auth.logout().pipe(timeout(15000)).subscribe({
      next: () => this.sairDaPagina('/login'),
      error: () => { this.enviando = false; this.erro = 'Não foi possível encerrar a sessão. Tente sair novamente.'; }
    });
  }
  protected sairDaPagina(url: string) { window.location.assign(url); }
}
