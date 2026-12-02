import { Component, Input } from '@angular/core';
import { FormsModule } from '@angular/forms';
// Standalone: o ModalController de '@ionic/angular' não registra ion-modal neste bootstrap (abrir Configurações direto travava).
import { ModalController } from '@ionic/angular/standalone';
import { timeout } from 'rxjs';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';
import { FeedbackNoticeComponent } from '../feedback-notice/feedback-notice.component';
import { PasswordFieldComponent } from '../password-field/password-field.component';
import { ContentModalFocusDirective } from './content-modal-focus.directive';
import { AuthService } from '../../services/auth.service';
import { mensagemErro } from '../../services/posts.service';

export const EXCLUSAO_PRAZO_MS = 20000;

/** Mesmo padrão do diálogo de denúncia: só fecha como excluída depois da resposta 2xx (ou 410) do servidor. */
@Component({ selector: 'app-delete-account-modal', standalone: true,
  imports: [FormsModule, ModalShellComponent, FeedbackNoticeComponent, PasswordFieldComponent, ContentModalFocusDirective],
  styleUrls: ['./content-form-modal.scss', './delete-account-modal.component.scss'],
  templateUrl: './delete-account-modal.component.html' })
export class DeleteAccountModalComponent {
  @Input() estado = { enviando: false };
  /** Sem sessão: identifica a titular pelo papel + e-mail/usuário; a senha atual vai no mesmo pedido. */
  @Input() semSessao?: { role: 'estudantes' | 'mentoras'; email: string };
  senha = ''; confirmacao = ''; erro = '';
  constructor(private auth: AuthService, private modais: ModalController) {}
  fechar() { if (!this.estado.enviando) void this.modais.dismiss(undefined, 'cancel'); }
  enviar() {
    if (this.estado.enviando) return;
    this.erro = !this.senha ? 'Informe sua senha atual.' : this.confirmacao.trim() !== 'EXCLUIR' ? 'Digite EXCLUIR para confirmar.' : '';
    if (this.erro) return;
    this.estado.enviando = true;
    // Sem repetição automática: um pedido sem resposta pode ter sido executado.
    const pedido = this.semSessao ? this.auth.excluirContaSemSessao(this.semSessao.role, this.semSessao.email, this.senha, 'EXCLUIR')
      : this.auth.excluirConta(this.senha, 'EXCLUIR');
    pedido.pipe(timeout(EXCLUSAO_PRAZO_MS)).subscribe({
      next: () => { this.estado.enviando = false; this.senha = ''; void this.modais.dismiss(undefined, 'deleted'); },
      error: e => {
        this.estado.enviando = false; this.senha = '';
        if (e.status === 410) { this.auth.limparEstado(); void this.modais.dismiss(undefined, 'deleted'); return; }
        this.erro = mensagemExclusao(e, !!this.semSessao);
      }
    });
  }
}

/** Nunca infere exclusão por ausência de sessão; só 2xx/410 confirmam (ACH-15). */
export function mensagemExclusao(e: { status?: number; name?: string; error?: unknown }, semSessao = false): string {
  if (e.name === 'TimeoutError' || e.status === 0 || (e.status ?? 0) >= 500)
    return 'Sem confirmação do servidor. O encerramento da sessão não comprova a exclusão. Não é possível confirmar se sua conta foi excluída; tente entrar novamente para verificar o acesso.';
  // shortcut: 403 do serviço (senha) vem com corpo JSON do Spring; o do filtro CSRF vem vazio. Trocar por código de erro explícito na API.
  if (e.status === 403) return e.error && typeof e.error === 'object' ? 'Senha atual incorreta. Nada foi excluído.'
    : 'A verificação de segurança da sessão expirou. Atualize a página e tente novamente. Nada foi excluído.';
  if (e.status === 401 && semSessao) return 'E-mail, usuário ou senha inválidos. Nada foi excluído.';
  if (e.status === 401) return 'Sua sessão expirou. Entre novamente para excluir a conta. Nada foi excluído por este pedido.';
  if (e.status === 429) return 'Muitas tentativas. Aguarde 15 minutos. Nada foi excluído.';
  return mensagemErro(e);
}

export async function abrirExclusaoConta(modais: ModalController, semSessao?: DeleteAccountModalComponent['semSessao']) {
  const estado = { enviando: false };
  const modal = await modais.create({ component: DeleteAccountModalComponent, componentProps: { estado, semSessao },
    cssClass: 'hipatec-modal', canDismiss: async () => !estado.enviando });
  await modal.present();
  return modal.onDidDismiss();
}
