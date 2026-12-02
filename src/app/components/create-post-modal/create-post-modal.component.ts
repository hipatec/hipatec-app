import { ComposerFocusDirective } from '../content-form-modal/composer-focus.directive';
import { IdentidadeAtual } from '../../services/identidade-atual';
import { map } from 'rxjs';
import { IntencaoSocial } from '../../services/intencao-social';
import { FeedbackService, confirmarAcao } from '../../services/feedback.service';
import { Component, Input, OnInit, OnDestroy, ElementRef, inject } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { AlertController, ModalController } from '@ionic/angular/standalone';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { attachOutline } from 'ionicons/icons';
import { PostsService, mensagemErro, LIMITE_COMENTARIO } from '../../services/posts.service';
import { AvatarComponent } from '../avatar/avatar.component';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';
import { ContentModalFocusDirective } from '../content-form-modal/content-modal-focus.directive';

@Component({
  selector: 'app-create-post-modal',
  templateUrl: './create-post-modal.component.html',
  styleUrls: ['./create-post-modal.component.scss'],
  standalone: true,
  providers: [IdentidadeAtual],
  imports: [ComposerFocusDirective, CommonModule, IonicModule, FormsModule, AvatarComponent, ModalShellComponent, ContentModalFocusDirective]
})

export class CreatePostModalComponent implements OnInit, OnDestroy {
  private host = inject(ElementRef<HTMLElement>);
  private readonly overlayId = `publication-${crypto.randomUUID()}`;
  private get ownOverlayId() { return this.host.nativeElement.closest('ion-modal')?.id || this.overlayId; }
  @Input() post?: { id: string | number; conteudo: string; versao?: number; repostOriginalId?: string | number | null };
  get limiteTexto() { return this.post?.repostOriginalId != null ? LIMITE_COMENTARIO : 5000; }
  imagem?: File;
  previewImagem = '';
  erroImagem = '';
  private imagemEnviada?: File;
  readonly intencao = new IntencaoSocial();
  get requisicaoId() { return this.intencao.id; }
  private textoInicial = '';
  ngOnInit() {
    this.identidade.iniciar();
    this.textoInicial = this.post?.conteudo ?? '';
    if (this.post) this.conteudo = this.textoInicial;
    this.atualizarAlterado();
  }
  atualizarAlterado() { this.estado.alterado = this.conteudo !== this.textoInicial || !!this.imagem; }
  selecionarImagem(event: Event) {
    if (this.isSubmitting) return;
    const input = event.target as HTMLInputElement;
    const arquivo = input.files?.[0];
    input.value = '';
    if (!arquivo) return;
    if (!['image/png', 'image/jpeg'].includes(arquivo.type) || arquivo.size === 0 || arquivo.size > 5 * 1024 * 1024) {
      this.erroImagem = 'Escolha uma imagem PNG ou JPEG de até 5 MiB.';
      return;
    }
    this.liberarPreview();
    this.imagem = arquivo;
    this.previewImagem = URL.createObjectURL(arquivo);
    this.erroImagem = '';
    this.atualizarAlterado();
  }
  removerImagem() {
    if (this.isSubmitting) return;
    this.liberarPreview();
    this.imagem = undefined;
    this.erroImagem = '';
    this.atualizarAlterado();
    document.getElementById('publicacao-anexar')?.focus();
  }
  private liberarPreview() {
    if (this.previewImagem) URL.revokeObjectURL(this.previewImagem);
    this.previewImagem = '';
  }
  ngOnDestroy() { this.liberarPreview(); }
  @Input() estado = { alterado: false, salvando: false };
  erro = '';
  erroConteudo = '';
  private feedback = inject(FeedbackService);
  public iconeImagem = attachOutline;
  // Foto real em cache ou iniciais; nunca uma foto de demonstração.
  readonly identidade = inject(IdentidadeAtual);
  get pfp() { return this.identidade.foto; }
  get nome() { return this.identidade.nome; }
  public conteudo: string = '';
  public isSubmitting: boolean = false;

  constructor(private modalController: ModalController, private postsService: PostsService) {}

  fechar() {
    if (!this.isSubmitting) void this.dispensar(undefined, 'cancel');
  }

  private async dispensar(data: unknown, role: string) {
    try { await this.modalController.dismiss(data, role, this.ownOverlayId); }
    catch (erro) {
      if (erro === 'overlay does not exist') return; // Already removed; the acknowledged success stays visible.
      this.feedback.atencao('Não foi possível fechar a janela. O resultado do envio foi preservado.');
    }
  }

  postar(repetirOriginal = false) {
    if (this.isSubmitting) return;
    this.erro = ''; this.erroConteudo = '';
    if (!this.conteudo.trim() && !this.intencao.pendente) {
      this.erroConteudo = 'Digite algo para publicar.';
      document.getElementById('publicacao-conteudo')?.focus();
      return;
    }

    if (!this.intencao.pendente && this.conteudo.length > this.limiteTexto) {
      this.erroConteudo = `Use até ${this.limiteTexto} caracteres.`;
      document.getElementById('publicacao-conteudo')?.focus();
      return;
    }

    this.isSubmitting = this.estado.salvando = true;

    const payload = {
      conteudo: this.conteudo.trim(), requisicaoId: this.requisicaoId
    };

    const multipart = new FormData();
    multipart.append('conteudo', payload.conteudo); multipart.append('requisicaoId', this.requisicaoId);
    if (this.imagem) multipart.append('imagem', this.imagem);
    if (!this.intencao.pendente) this.imagemEnviada = this.imagem;
    const chave = this.requisicaoId;
    const imagem = this.imagem;
    const pedido = this.post ? this.postsService.editar(this.post.id, payload.conteudo, this.post.versao ?? 0).pipe(map(() => ({ texto: payload.conteudo, confirmada: true })))
      : repetirOriginal ? this.intencao.repetir() : this.intencao.enviar(payload.conteudo,
        () => this.postsService.createPost(imagem ? multipart : payload),
        () => this.postsService.consultarIntencao(chave));
    pedido.subscribe({
      next: async resultado => {
        this.estado.salvando = false;
        if (!this.post && resultado && (!resultado.confirmada || this.conteudo.trim() !== resultado.texto || this.imagem !== this.imagemEnviada)) {
          this.isSubmitting = false;
          this.erro = resultado.confirmada ? '' : this.intencao.mensagem;
          if (resultado.confirmada) this.feedback.sucesso('Publicação anterior confirmada. Rascunho atual preservado.');
          this.atualizarAlterado();
          return;
        }
        this.estado.alterado = false;
        this.isSubmitting = false;
        this.feedback.sucesso(this.post ? 'Publicação atualizada.' : 'Publicação criada.');
        await this.dispensar({ posted: true }, 'saved');
      },
      error: (err) => {
        this.erro = this.intencao.pendente ? this.intencao.mensagem : mensagemErro(err);
        this.isSubmitting = this.estado.salvando = false;
      }
    });
  }
}

export async function abrirModalPublicacao(modais: ModalController, alertas: AlertController, post?: { id: string | number; conteudo: string; versao?: number; repostOriginalId?: string | number | null }) {
  const estado = { alterado: false, salvando: false };
  const modal = await modais.create({ component: CreatePostModalComponent, componentProps: { estado, post },
    cssClass: 'custom-modal-post',
    canDismiss: async () => !estado.salvando && (!estado.alterado || await confirmarAcao(alertas,
      'Descartar publicação?', 'As alterações desta publicação serão perdidas.', 'Descartar'))
  });
  await modal.present();
  return modal;
}
