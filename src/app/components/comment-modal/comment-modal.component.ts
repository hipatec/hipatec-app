import { CommentImagePickerComponent } from '../comment-image/comment-image.component';
import { ComposerFocusDirective } from '../content-form-modal/composer-focus.directive';
import { IdentidadeAtual } from '../../services/identidade-atual';
import { IntencaoSocial } from '../../services/intencao-social';
import { FeedbackService, confirmarAcao } from '../../services/feedback.service';
import { alvoInteracao } from '../../services/repost-context';
import { PostContentComponent } from '../post-content/post-content.component';
import { Component, Input, OnDestroy, OnInit, AfterViewInit, ElementRef, inject } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { AlertController, ModalController } from '@ionic/angular/standalone';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { addIcons } from 'ionicons';
import { close, imageOutline } from 'ionicons/icons';
import { PostsService, Comentario, mensagemErro, LIMITE_COMENTARIO } from '../../services/posts.service';
import { catchError, finalize, of, Subscription, switchMap } from 'rxjs';
import { AvatarComponent } from '../avatar/avatar.component';

@Component({
  selector: 'app-comment-modal',
  templateUrl: './comment-modal.component.html',
  styleUrls: ['./comment-modal.component.scss'],
  standalone: true,
  providers: [IdentidadeAtual],
  imports: [CommentImagePickerComponent, ComposerFocusDirective, PostContentComponent, IonicModule, CommonModule, FormsModule, AvatarComponent]
})
export class CommentModalComponent implements OnInit, OnDestroy, AfterViewInit {
  readonly tituloId = `comment-title-${crypto.randomUUID()}`;
  private readonly overlayId = `comment-${crypto.randomUUID()}`;
  private host: ElementRef<HTMLElement> = inject(ElementRef);
  private alertas = inject(AlertController);
  private feedback = inject(FeedbackService);
  ngAfterViewInit() {
    const modal = this.host.nativeElement.closest('ion-modal');
    modal?.setAttribute('aria-labelledby', this.tituloId);
    if (modal) modal.canDismiss = async (_data: unknown, role?: string) => {
      if (this.enviando || this.preparandoImagem || this.intencao.pendente) return false;
      if (role === 'saved' || (!this.texto && !this.imagem)) return true;
      const texto = this.texto, imagem = this.imagem;
      const descartar = await confirmarAcao(this.alertas, 'Descartar comentário?',
        'O texto e a imagem deste rascunho serão descartados.', 'Descartar', 'Continuar escrevendo');
      const podeFechar = descartar && this.texto === texto && this.imagem === imagem && !this.enviando && !this.preparandoImagem && !this.intencao.pendente;
      if (!podeFechar) this.host.nativeElement.querySelector<HTMLTextAreaElement>('textarea')?.focus();
      return podeFechar;
    };
  }
  private cargaInicial?: Subscription;
  private envio?: Subscription;
  @Input() postSelecionado: any;
  @Input() modoRepost = false;

  public iconeFechar = close;
  public iconeImagem = imageOutline;
  imagem?: File;
  private imagemEnviada?: File;
  public texto = '';
  readonly limiteTexto = LIMITE_COMENTARIO;
  readonly intencao = new IntencaoSocial();
  public erro = '';
  public erroCarregamento = '';
  public comentarios: Comentario[] = [];
  public carregando = true;
  public enviando = false;
  preparandoImagem = false;
  readonly identidade = inject(IdentidadeAtual);
  get usuarioAtualNome() { return this.identidade.nome || 'Usuário'; }
  get usuarioAtualFoto() { return this.identidade.foto; }

  constructor(
    private modalController: ModalController,
    private postsService: PostsService
  ) { addIcons({ close, imageOutline }); }

  get postId(): string | number | undefined {
    return alvoInteracao(this.postSelecionado);
  }

  get autorNome(): string {
    return this.postSelecionado?.autor || this.postSelecionado?.repostOriginal?.autor || 'Usuário';
  }

  get autorFoto(): string {
    if (this.postSelecionado?.repostComComentario) {
      return this.postSelecionado.avatar || this.postSelecionado.autorFoto || '';
    }
    return this.postSelecionado?.avatar || this.postSelecionado?.autorFoto || this.postSelecionado?.repostOriginal?.autorFoto || '';
  }

  get textoPost(): string {
    return this.postSelecionado?.conteudo || '';
  }

  ngOnInit() {
    this.identidade.iniciar();
    if (this.modoRepost) {
      this.carregando = false;
      return;
    }
    const id = this.postId;
    if (!id) {
      this.carregando = false;
      return;
    }
    this.cargaInicial = this.postsService.getComentarios(id).subscribe({
      next: comentarios => this.reconciliarComentarios(comentarios),
      error: erro => { this.erroCarregamento = mensagemErro(erro); this.carregando = false; }
    });
  }

  ngOnDestroy() {
    this.cargaInicial?.unsubscribe();
    this.envio?.unsubscribe();
  }

  private reconciliarComentarios(comentarios: Comentario[]) {
    this.comentarios = comentarios;
    this.postSelecionado.comentarios = this.postSelecionado.commentsCount = comentarios.length;
    if (this.postSelecionado.repostOriginal) {
      this.postSelecionado.repostOriginal.comentarios = this.postSelecionado.repostOriginal.commentsCount = comentarios.length;
    }
    this.carregando = false;
    this.erroCarregamento = '';
  }

  fechar() {
    void this.dispensar(undefined, 'cancel');
  }

  private async dispensar(data: unknown, role: string) {
    const id = this.host.nativeElement.closest('ion-modal')?.id || this.overlayId;
    try { await this.modalController.dismiss(data, role, id); }
    catch (erro) {
      if (erro === 'overlay does not exist') return;
      this.feedback.atencao('Não foi possível fechar a janela. O resultado do envio foi preservado.');
    }
  }

  enviar(repetirOriginal = false) {
    const texto = this.texto.trim();
    const id = this.postId;
    if ((!texto && !this.intencao.pendente) || !id || this.enviando || this.preparandoImagem) return;
    if (!this.intencao.pendente && this.texto.length > this.limiteTexto) { this.erro = `Use até ${this.limiteTexto} caracteres.`; return; }
    this.erro = ''; this.enviando = true;
    const chave = this.intencao.id;
    const imagem = this.imagem;
    if (!this.intencao.pendente) this.imagemEnviada = imagem;
    const pedido = repetirOriginal ? this.intencao.repetir() : this.intencao.enviar(texto,
      () => this.modoRepost ? this.postsService.repostar(this.postSelecionado, texto, chave)
        : this.postsService.addComentario(id, texto, chave, undefined, imagem),
      () => this.postsService.consultarIntencao(chave, this.modoRepost ? undefined : id));
    this.envio = pedido.pipe(
      switchMap(resultado => {
        if (!resultado.confirmada) { this.erro = this.intencao.mensagem; return of(null); }
        if (this.texto.trim() === resultado.texto && this.imagem === this.imagemEnviada) {
          this.texto = ''; this.imagem = undefined;
          this.feedback.sucesso(this.modoRepost ? 'Publicação compartilhada.' : 'Comentário enviado.');
        }
        else this.feedback.sucesso('Envio anterior confirmado. Rascunho atual preservado.');
        if (this.modoRepost) {
          if (!this.texto) { this.enviando = false; void this.dispensar({ posted: true }, 'saved'); }
          return of(null);
        }
        this.cargaInicial?.unsubscribe();
        return this.postsService.confirmarInteracoes(this.postSelecionado).pipe(
          catchError(() => {
            this.erro = 'Comentário enviado. Não foi possível confirmar as interações. Atualize para conferir.';
            return of(null);
          }),
          switchMap(() => this.postsService.getComentarios(id).pipe(
            catchError(erro => { this.erroCarregamento = mensagemErro(erro); return of(null); })
          ))
        );
      }),
      finalize(() => { this.enviando = false; })
    ).subscribe({
      next: comentarios => {
        this.carregando = false;
        if (comentarios) this.reconciliarComentarios(comentarios);
      },
      error: erro => { this.erro = this.intencao.pendente ? this.intencao.mensagem : mensagemErro(erro); }
    });
  }

  getArroba() {
    if (!this.postSelecionado || !this.postSelecionado.autor) return '';
    return '@' + this.postSelecionado.autor.replace(/\s+/g, '').toLowerCase();
  }
}
