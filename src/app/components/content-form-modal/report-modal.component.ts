import { Component, Input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ModalController } from '@ionic/angular/standalone';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';
import { FeedbackNoticeComponent } from '../feedback-notice/feedback-notice.component';
import { ContentModalFocusDirective } from './content-modal-focus.directive';
import { PostsService, mensagemErro } from '../../services/posts.service';
@Component({ selector: 'app-report-modal', standalone: true,
  imports: [FormsModule, ModalShellComponent, FeedbackNoticeComponent, ContentModalFocusDirective],
  styleUrls: ['./content-form-modal.scss'],
  templateUrl: './report-modal.component.html' })
export class ReportModalComponent {
  @Input() postId!: string | number;
  @Input() comentarioId?: string;
  @Input() estado = { enviando: false };
  motivo = ''; erro = '';
  constructor(private posts: PostsService, private modais: ModalController) {}
  fechar() { if (!this.estado.enviando) void this.modais.dismiss(undefined, 'cancel'); }
  enviar() {
    if (!this.motivo || this.estado.enviando) return;
    this.estado.enviando = true; this.erro = '';
    this.posts.denunciar(this.postId, this.motivo, this.comentarioId).subscribe({
      next: resultado => { this.estado.enviando = false; void this.modais.dismiss(resultado, 'saved'); },
      error: erro => {
        this.estado.enviando = false;
        this.erro = erro.status === 0 || erro.name === 'TimeoutError'
          ? 'A denúncia pode ter sido registrada. Enviar de novo com o mesmo motivo é seguro e não cria duplicata.'
          : mensagemErro(erro);
      }
    });
  }
}
export async function abrirDenuncia(modais: ModalController, postId: string | number, comentarioId?: string) {
  const estado = { enviando: false };
  const modal = await modais.create({ component: ReportModalComponent, componentProps: { postId, comentarioId, estado },
    cssClass: 'hipatec-modal', canDismiss: async () => !estado.enviando });
  await modal.present();
  return modal.onDidDismiss<{ protocolo: number }>();
}
