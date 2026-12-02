import { origemLista, rotuloOrigem } from '../../services/origem-lista';
import { ActivatedRoute } from '@angular/router';
import { inject } from '@angular/core';
import { PasswordFieldComponent } from '../../components/password-field/password-field.component';
import { QueryList, ViewChildren } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Component, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { ModalController } from '@ionic/angular/standalone';
import { Perfil, PerfilService } from '../../services/perfil.service';
import { Sessao } from '../../services/auth.service';
import { mensagemErro } from '../../services/posts.service';
import { FeedbackService } from '../../services/feedback.service';
import { abrirExclusaoConta } from '../../components/content-form-modal/delete-account-modal.component';
import { switchMap, Subscription, timeout, TimeoutError } from 'rxjs';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-configuracoes', standalone: true,
  imports: [PasswordFieldComponent, CommonModule, FormsModule, IonicModule, RouterLink],
  templateUrl: './configuracoes.page.html', styleUrls: ['./configuracoes.page.scss']
})
export class ConfiguracoesPage implements OnDestroy {
  private route = inject(ActivatedRoute);
  get origem() { return origemLista(this.route.snapshot.queryParamMap?.get('origem'), '/profile'); }
  get destinoOrigem() { return this.router.parseUrl(this.origem); }
  get rotuloRetorno() { return rotuloOrigem(this.origem); }
  @ViewChildren(PasswordFieldComponent) passwordFields?: QueryList<PasswordFieldComponent>;

  loading = false;
  loaded = false;
  saving = false;
  private conta?: Sessao;
  private perfilAtual?: Perfil;
  private pedido?: Subscription;
  logoutPendente = false;
  senhaEnviando = false;
  senhaIncerta = false;
  senhaErro = '';
  senha = { atual: '', nova: '', confirmacao: '' };
  dataNascimento = '';
  private pedidoSenha?: Subscription;
  readonly camposSenha = [
    { key: 'atual' as const, label: 'Senha atual', autocomplete: 'current-password' },
    { key: 'nova' as const, label: 'Nova senha', autocomplete: 'new-password' },
    { key: 'confirmacao' as const, label: 'Confirmar nova senha', autocomplete: 'new-password' }
  ];
  conflito = false;
  perfilConferido?: Perfil;

  saved = false;
  formError = '';
  form: Record<string, string> = {};

  readonly config = {
      title: 'Configurações',
      subtitle: 'Atualize seus dados pessoais e preferências do perfil.',
      back: '/profile',
      fields: [
        { key: 'nome', label: 'Nome completo', placeholder: 'Como você quer ser apresentada?', required: true },
        { key: 'usuario', label: 'Usuário', placeholder: '@seuusuario', required: true },
        { key: 'email', label: 'E-mail', type: 'email', placeholder: 'voce@exemplo.com', required: true }
      ]
    };
  constructor(private router: Router, private authService: AuthService, private perfilService: PerfilService,
    private modais: ModalController, private feedback: FeedbackService) {}
  ionViewWillEnter() {
    this.carregarConfiguracoes();
  }

  ionViewWillLeave() {
    this.passwordFields?.forEach(field => field.hide());
    this.pedido?.unsubscribe();
    if (this.senhaEnviando && !this.logoutPendente) this.senhaIncerta = true;
    this.pedidoSenha?.unsubscribe();
    this.senhaEnviando = false;
    this.senha = { atual: '', nova: '', confirmacao: '' };
  }

  ngOnDestroy() { this.ionViewWillLeave(); }

  carregarConfiguracoes() {
    // Remove o rascunho legado que podia conter senha; jamais o carregar.
    localStorage.removeItem('hipatec-draft-settings');
    this.pedido?.unsubscribe();
    this.loading = true;
    this.loaded = false;
    this.saving = false;
    this.saved = false;
    this.formError = '';
    this.form = {};
    this.conflito = false; this.perfilConferido = undefined;
    this.pedido = this.authService.sessao().pipe(switchMap(conta => {
      this.conta = conta;
      const pendencia = sessionStorage.getItem('hipatec-password-pending');
      this.logoutPendente = pendencia === `${conta.role}:${conta.id}:confirmada`;
      this.senhaIncerta = pendencia === `${conta.role}:${conta.id}:incerta`;
      return this.perfilService.getPerfil(conta.role, conta.id);
    })).subscribe({
      next: perfil => { this.preencherPerfil(perfil); this.loading = false; this.loaded = true; },
      error: erro => { this.loading = false; this.formError = mensagemErro(erro); }
    });
  }

  private preencherPerfil(perfil: Perfil) {
    this.perfilAtual = perfil;
    this.form = { nome: perfil.nome, usuario: perfil.usuario, email: perfil.email || '' };
    this.dataNascimento = perfil.dataNascimento || '';
  }

  private salvarConfiguracoes() {
    if (!this.loaded || !this.conta || !this.perfilAtual || this.saving || this.conflito
        || this.senhaEnviando || this.senhaIncerta || this.logoutPendente) return;
    const dados = new FormData();
    for (const key of ['nome', 'usuario', 'email']) dados.append(key, this.form[key]);
    dados.append('biografia', this.perfilAtual.biografia ?? '');
    if (this.perfilAtual.versao) dados.append('versaoBase', this.perfilAtual.versao);
    this.saving = true;
    this.pedido = this.perfilService.updatePerfil(this.conta.role, this.conta.id, dados).pipe(timeout(30000)).subscribe({
      next: perfil => {
        this.preencherPerfil(perfil);
        this.saved = true; this.saving = false;
        this.feedback.sucesso('Dados confirmados pelo servidor.');
        localStorage.setItem('perfilNome', perfil.nome || perfil.usuario || '');
        window.dispatchEvent(new CustomEvent('hipatec-profile-updated', { detail: perfil }));
      },
      error: erro => this.erroAoSalvar(erro)
    });
  }

  alterarSenha() {
    if (!this.loaded || !this.conta || this.saving || this.senhaEnviando || this.senhaIncerta) return;
    if (this.logoutPendente) { this.encerrarSessao(); return; }
    this.senhaErro = '';
    if (this.senha.nova !== this.senha.confirmacao) { this.senhaErro = 'As senhas não coincidem.'; return; }
    if (!this.senha.atual.trim() || new TextEncoder().encode(this.senha.atual).length > 72) {
      this.senhaErro = 'Informe sua senha atual.'; return;
    }
    if (this.senha.nova.length < 8 || !this.senha.nova.trim() || new TextEncoder().encode(this.senha.nova).length > 72) {
      this.senhaErro = 'Use pelo menos 8 caracteres. Se a senha for muito longa, escolha uma mais curta.'; return;
    }
    this.senhaEnviando = true;
    // Só o estado é guardado: nunca persistir senhas, nem permitir reenvio após recarregar sem confirmação.
    this.marcarSenha('incerta');
    this.pedidoSenha = this.perfilService.alterarSenha(this.conta.role, this.conta.id,
      this.senha.atual, this.senha.nova, this.senha.confirmacao).pipe(timeout(30000)).subscribe({
      next: () => {
        this.senha = { atual: '', nova: '', confirmacao: '' };
        this.passwordFields?.forEach(field => field.hide());
        this.logoutPendente = true; this.marcarSenha('confirmada');
        this.encerrarSessao();
      },
      error: erro => {
        this.senhaEnviando = false;
        if (!(erro.status >= 400 && erro.status < 500 && erro.status !== 408 && erro.status !== 409) || erro instanceof TimeoutError) {
          this.senhaIncerta = true;
        } else {
          sessionStorage.removeItem('hipatec-password-pending');
          this.senhaErro = erro.status === 403 ? 'Não foi possível autorizar a alteração. Confira a senha atual e tente novamente.' : mensagemErro(erro);
        }
        this.senha = { atual: '', nova: '', confirmacao: '' };
      }
    });
  }

  private marcarSenha(estado: 'incerta' | 'confirmada') {
    sessionStorage.setItem('hipatec-password-pending', `${this.conta!.role}:${this.conta!.id}:${estado}`);
  }

  private encerrarSessao() {
    this.senhaEnviando = true;
    this.pedidoSenha = this.authService.logout().pipe(timeout(15000)).subscribe({
      next: () => {
        this.senhaEnviando = false;
        this.logoutPendente = false;
        sessionStorage.removeItem('hipatec-password-pending');
        this.feedback.sucesso('Senha alterada. Entre novamente.');
        void this.router.navigateByUrl('/login');
      },
      error: () => {
        this.senhaEnviando = false;
        this.senhaErro = 'Senha alterada. Não foi possível confirmar o encerramento da sessão. Tente encerrar novamente.';
      }
    });
  }

  private erroAoSalvar(erro: { status?: number }) {
    this.saving = false;
    if (erro.status === 409 || erro.status === 0 || (erro.status ?? 0) >= 500 || erro instanceof TimeoutError) {
      this.conflito = true;
      this.formError = 'Sem confirmação desta gravação. Os dados podem ter mudado. Confira a versão salva antes de reenviar. Seu rascunho foi mantido.';
      return;
    }
    this.formError = mensagemErro(erro);
  }

  conferirPerfil() {
    if (!this.conta || this.saving) return;
    this.saving = true;
    this.pedido = this.perfilService.getPerfil(this.conta.role, this.conta.id).subscribe({
      next: perfil => { this.perfilConferido = perfil; this.saving = false; },
      error: erro => { this.saving = false; this.formError = erro.status === 401 ? 'A sessão não está disponível para conferir. Se alterou a senha, tente entrar com a nova senha. Isso não confirma a alteração dos demais dados.' : mensagemErro(erro); }
    });
  }

  usarVersaoConferida() {
    if (!this.perfilConferido) return;
    this.perfilAtual = this.perfilConferido;
    this.perfilConferido = undefined;
    this.conflito = false;
    this.formError = 'Base atualizada. Confira seu rascunho antes de salvar.';
  }

  save() { this.formError = ''; this.salvarConfiguracoes(); }
  onFieldChange() { this.saved = false; }
  /** Exclusão só em diálogo (padrão da denúncia); a página só sai depois da confirmação do servidor. */
  async excluirConta() {
    if ((await abrirExclusaoConta(this.modais)).role !== 'deleted') return;
    this.feedback.limpar();
    void this.router.navigateByUrl('/login?conta=excluida', { replaceUrl: true });
  }

  cancelar() { this.router.navigateByUrl(this.origem); }
}
