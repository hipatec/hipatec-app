import { Router } from '@angular/router';
import { IntencaoConteudo } from '../../services/intencao-conteudo';
import { FeedbackService } from '../../services/feedback.service';
import { Observable, finalize, map } from 'rxjs';
import { MentoriasService, MentoriaCreate } from '../../services/mentorias.service';
import { mensagemErro } from '../../services/posts.service';
import { FeedbackNoticeComponent } from '../feedback-notice/feedback-notice.component';
import { ContentModalFocusDirective } from './content-modal-focus.directive';
import { Component, Input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ModalController } from '@ionic/angular/standalone';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';

@Component({
  selector: 'app-mentoring-form-modal',
  standalone: true,
  imports: [FeedbackNoticeComponent, FormsModule, ModalShellComponent, ContentModalFocusDirective],
  templateUrl: './mentoring-form-modal.component.html',
  styleUrls: ['./content-form-modal.scss']
})
export class MentoringFormModalComponent {
  @Input() estado = { alterado: false, enviando: false };
  readonly form = { titulo: '', area: '', formato: '', descricao: '' };
  private readonly inicial = JSON.stringify(this.form);

  private criadoId?: number;
  private modalFechado = false;
  private abrindoEditor = false;
  private confirmarRegistro<T extends { id?: number }>(item: T | null, ausentePermitido = false): T | null {
    if (item === null && ausentePermitido) return null;
    if (!Number.isSafeInteger(item?.id) || !item || item.id! <= 0) throw new Error('Criação sem identificação confirmada.');
    this.criadoId = item.id; return item;
  }
  tituloTocado = false;
  erro = '';
  readonly intencao: IntencaoConteudo<MentoriaCreate>;
  get requisicaoId() { return this.intencao.id; }
  get valido() { return this.form.titulo.trim().length > 0 && this.form.titulo.length <= 160
    && ['Online', 'Presencial', 'Híbrido'].includes(this.form.formato) && this.form.descricao.length <= 4000
    && this.form.area.length <= 160; }
  constructor(private modalController: ModalController, private service: MentoriasService, private feedback: FeedbackService, private router: Router) {
    this.intencao = new IntencaoConteudo<MentoriaCreate>(dados => service.create(dados).pipe(map(item => this.confirmarRegistro(item))), id => service.intencao(id).pipe(map(item => this.confirmarRegistro(item, true))));
  }
  salvar() {
    if (this.criadoId) { void this.abrirEditor(); return; }
    if ((!this.valido && !this.intencao.pendente) || this.estado.enviando) return;
    this.executar(this.intencao.salvar({ ...this.form, requisicaoId: this.requisicaoId }));
  }
  repetirOriginal() { if (this.criadoId) { void this.abrirEditor(); return; } if (!this.estado.enviando) this.executar(this.intencao.repetir()); }
  private executar(pedido: Observable<boolean>) {
    this.erro = ''; this.estado.enviando = true;
    pedido.pipe(finalize(() => this.estado.enviando = false)).subscribe({
      next: confirmada => {
        if (!confirmada) { this.erro = 'Envio ainda não localizado. Verifique novamente ou repita explicitamente o envio original. Seu rascunho foi mantido.'; return; }
        const { requisicaoId: chave, ...original } = this.intencao.original!;
        if (JSON.stringify(original) === JSON.stringify(this.form)) {
          this.estado.alterado = false; this.estado.enviando = false;
          void this.abrirEditor();
        } else {
          this.feedback.sucesso('Conteúdo já criado. As alterações atuais não foram salvas. Clique em Salvar para abrir o editor, sem criar outro conteúdo.');
        }
      },
      error: e => this.erro = this.intencao.pendente
        ? 'Não foi possível confirmar o envio anterior. Verifique antes de salvar o rascunho atual.' : mensagemErro(e)
    });
  }

  private async abrirEditor() {
    if (!this.criadoId || this.abrindoEditor) return;
    this.abrindoEditor = true; this.erro = '';
    const destino = ['/gestao-mentorias/mentorias', this.criadoId, 'editar'];
    try {
      this.estado.alterado = false; this.estado.enviando = false;
      if (!this.modalFechado) this.modalFechado = await this.modalController.dismiss({ id: this.criadoId }, 'saved');
      if (!this.modalFechado || !await this.router.navigate(destino)) throw new Error('Editor não aberto');
    } catch {
      this.erro = this.modalFechado
        ? 'Conteúdo criado. Não foi possível abrir o editor. Use “Abrir editor do conteúdo criado” na gestão para continuar.'
        : 'Conteúdo criado. Não foi possível fechar o formulário para abrir o editor. Clique em Salvar novamente para continuar, sem criar outro conteúdo.';
      this.feedback.atencao(this.erro, true);
    } finally { this.abrindoEditor = false; }
  }

  atualizarAlterado() { this.estado.alterado = JSON.stringify(this.form) !== this.inicial; }
  cancelar() { if (this.estado.enviando) return; void this.modalController.dismiss(undefined, 'cancel'); }
}
