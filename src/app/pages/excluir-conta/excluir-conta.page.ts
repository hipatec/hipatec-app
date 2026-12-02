import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonLabel, IonSegment, IonSegmentButton } from '@ionic/angular/standalone';
import { ModalController } from '@ionic/angular/standalone';
import { abrirExclusaoConta } from '../../components/content-form-modal/delete-account-modal.component';
import { FeedbackService } from '../../services/feedback.service';

/** Autoexclusão para quem não consegue sessão (mentora pendente/recusada/revogada). Fora do login; reautentica no diálogo. */
@Component({
  selector: 'app-excluir-conta', standalone: true, imports: [FormsModule, RouterLink, IonContent, IonSegment, IonSegmentButton, IonLabel],
  styleUrls: ['../login/login.page.scss'],
  templateUrl: './excluir-conta.page.html'
})
export class ExcluirContaPage {
  private modais = inject(ModalController);
  private router = inject(Router);
  private feedback = inject(FeedbackService);
  role: 'estudantes' | 'mentoras' = 'mentoras';
  email = '';
  tentou = false;

  async abrir() {
    this.tentou = true;
    const email = this.email.trim();
    if (!email) { document.getElementById('exclusao-identificador')?.focus(); return; }
    // Só 2xx/410 do servidor fecham como excluída; o diálogo trata senha, EXCLUIR, prazo e erros.
    if ((await abrirExclusaoConta(this.modais, { role: this.role, email })).role !== 'deleted') return;
    this.feedback.limpar();
    void this.router.navigateByUrl('/login?conta=excluida', { replaceUrl: true });
  }
}
