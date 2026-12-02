import { CommentImagePickerComponent, CommentImageComponent } from '../../components/comment-image/comment-image.component';
import { AfterViewChecked, OnDestroy } from '@angular/core';
import { apresentarPost, tempoPublicacao } from '../../services/post-apresentacao';
import { IntencaoSocial } from '../../services/intencao-social';
import { abrirDenuncia } from '../../components/content-form-modal/report-modal.component';
import { CommentModalComponent } from '../../components/comment-modal/comment-modal.component';
import { abrirModalPublicacao } from '../../components/create-post-modal/create-post-modal.component';
import { FeedbackService, confirmarAcao } from '../../services/feedback.service';
import { AlertController, ModalController } from '@ionic/angular/standalone';
import { alvoInteracao } from '../../services/repost-context';
import { PostContentComponent } from '../../components/post-content/post-content.component';
import { CommonModule } from '@angular/common';
import { retornoSocial } from '../../services/retorno-social';
import { ComposerFocusDirective } from '../../components/content-form-modal/composer-focus.directive';
import { Component, inject, ElementRef, HostListener, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { IonicModule, IonContent } from '@ionic/angular';
import { catchError, forkJoin, of, timeout } from 'rxjs';
import { Comentario, PostsService, mensagemErro, LIMITE_COMENTARIO } from '../../services/posts.service';
import { Perfil, PerfilService } from '../../services/perfil.service';
import { AuthService, Sessao } from '../../services/auth.service';
import { perfilDaSessao, rotaDoAutor } from '../../services/perfil-identidade';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { PostAuthorHeaderComponent } from '../../components/post-author-header/post-author-header.component';
import { PostActionsComponent } from '../../components/post-actions/post-actions.component';

import { agruparConversa, ComentarioConversa } from './conversa-compacta';

interface ContextoConversa { chave: string | null; scroll: number; foco?: string; }

@Component({
  selector: 'app-post-detail',
  standalone: true,
  imports: [CommentImagePickerComponent, CommentImageComponent, ComposerFocusDirective, PostContentComponent, CommonModule, FormsModule, IonicModule, AvatarComponent, PostAuthorHeaderComponent, PostActionsComponent],
  templateUrl: './post-detail.page.html',
  styleUrls: ['./post-detail.page.scss']
})
export class PostDetailPage implements OnInit, OnDestroy, AfterViewChecked {
  private modais = inject(ModalController);
  private alertas = inject(AlertController);
  private feedback = inject(FeedbackService);
  @ViewChild('composer') private composer?: ElementRef<HTMLTextAreaElement>;

  post: any;
  @ViewChild(IonContent) private conteudo?: IonContent;
  @ViewChild('tituloComentarios') private tituloComentarios?: ElementRef<HTMLElement>;
  private registros: Comentario[] = [];
  private grupo = agruparConversa([]);
  private selecionado: string | null = null;
  private historico: ContextoConversa[] = [];
  private restaurar?: { contexto?: ContextoConversa; elemento: HTMLElement };
  private navegacao = 0;
  private paiEnvio: string | null = null;
  private revelarPai: string | null | undefined;
  get comentarios() { return this.registros; }
  set comentarios(valor: Comentario[]) {
    this.registros = valor;
    this.grupo = agruparConversa(valor);
    if (this.selecionado && !this.contextoConversa) {
      this.selecionado = null;
      this.historico = [];
    }
  }
  get historicoConversa() { return this.historico[this.historico.length - 1]?.chave != null; }
  get contextoConversa() { return this.grupo.todos.find(c => c.chave === this.selecionado); }
  get conversa() {
    const contexto = this.contextoConversa;
    return contexto ? [contexto, ...contexto.filhos] : this.grupo.principais;
  }
  async abrirConversa(comentario: ComentarioConversa) {
    if (!comentario.filhos.length || comentario.chave === this.selecionado) return;
    const versao = ++this.navegacao;
    const elemento = await this.conteudo?.getScrollElement();
    if (!elemento || versao !== this.navegacao || !this.conversa.includes(comentario)) return;
    this.historico.push({ chave: this.selecionado, scroll: elemento.scrollTop, foco: comentario.chave });
    this.selecionado = comentario.chave;
    this.menuComentarioAberto = null;
    this.restaurar = { elemento };
  }
  voltarConversa() {
    this.navegacao++;
    const contexto = this.historico.pop();
    if (!contexto) return;
    this.selecionado = contexto.chave;
    if (this.selecionado && !this.contextoConversa) { this.selecionado = null; this.historico = []; }
    this.menuComentarioAberto = null;
    void this.prepararRestauracao(contexto);
  }
  private async prepararRestauracao(contexto?: ContextoConversa) {
    const versao = ++this.navegacao;
    const elemento = await this.conteudo?.getScrollElement();
    if (elemento && versao === this.navegacao) this.restaurar = { elemento, contexto };
  }
  ngAfterViewChecked() {
    if (!this.restaurar) return;
    const { elemento, contexto } = this.restaurar;
    this.restaurar = undefined;
    const titulo = this.tituloComentarios?.nativeElement;
    const botoes = titulo?.parentElement?.querySelectorAll<HTMLButtonElement>('[data-conversa]');
    const foco = contexto && Array.from(botoes ?? []).find(b => b.dataset['conversa'] === contexto.foco);
    (foco || titulo)?.focus({ preventScroll: true });
    if (contexto) elemento.scrollTop = contexto.scroll;
    else titulo?.scrollIntoView({ block: 'start' });
  }
  private async revelarResposta(paiId: string | null) {
    const versao = ++this.navegacao;
    const elemento = await this.conteudo?.getScrollElement();
    if (!elemento || versao !== this.navegacao) return;
    const pai = this.grupo.todos.find(c => c.chave === `id:${paiId}`);
    if (pai && pai.chave !== this.selecionado) {
      this.historico.push({ chave: this.selecionado, scroll: elemento.scrollTop, foco: pai.chave });
      this.selecionado = pai.chave;
    } else if (!pai) { this.selecionado = null; this.historico = []; }
    this.restaurar = { elemento };
  }
  tentarComentarios() {
    const id = alvoInteracao(this.post);
    if (id && !this.carregandoComentarios) this.carregarComentarios(id);
  }
  imagem?: File;
  private imagemEnviada?: File;
  texto = '';
  readonly limiteTexto = LIMITE_COMENTARIO;
  identificarComentario(_indice: number, comentario: ComentarioConversa) { return comentario.chave; }
  private alvoRascunho?: Comentario;
  private postRascunhoId?: string;
  confirmandoDestino = false;
  get comentarioAlvo() { return this.comentarios.find(c => c.id === this.respondendoA) || this.alvoRascunho; }
  get avisoDestino() {
    if (this.postRascunhoId && String(alvoInteracao(this.post)) !== this.postRascunhoId)
      return 'Este rascunho pertence à publicação anterior. Volte a ela para continuar ou descarte o rascunho.';
    if (this.respondendoA !== null && !this.carregandoComentarios && !this.comentarios.some(c => c.id === this.respondendoA))
      return 'O comentário de destino não está disponível. Seu rascunho foi mantido. Tente carregar os comentários novamente ou cancele a resposta.';
    return '';
  }
  readonly intencaoComentario = new IntencaoSocial();
  carregando = true;
  carregandoComentarios = true;
  enviando = false;
  preparandoImagem = false;
  erro = '';
  erroCarregamento = '';
  erroComentario = '';
  respondendoA: string | number | null = null;
  menuComentarioAberto: string | number | null = null;
  /** Identidade autenticada e lista de perfis: resolvem dono do post (ID de perfil) e conta do autor. */
  private sessao: Sessao | null = null;
  private perfis: Perfil[] = [];
  private perfilSessaoId: number | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private postsService: PostsService,
    private perfilService: PerfilService,
    private authService: AuthService
  ) {
    const navigation=this.router.getCurrentNavigation();
    // Link direto, reload e histórico externo não concedem uma origem social.
    this.origem = navigation?.previousNavigation && navigation.trigger === 'imperative'
      ? retornoSocial(navigation.extras.state?.['origem']) : '/home';
  }
  readonly origem: string;
  get rotuloVoltar() { return this.origem.startsWith('/profile') ? 'Voltar para Perfil' : 'Voltar para Home'; }

  private primeiraEntrada = true;
  ionViewWillEnter() {
    if (this.primeiraEntrada) { this.primeiraEntrada = false; return; }
    this.ngOnInit();
  }

  private leituraPost = 0;
  private interacoesDuranteLeitura = new Map<string, any>();
  private leituraComentarios = 0;

  ionViewWillLeave() { this.leituraPost++; this.leituraComentarios++; this.navegacao++; this.restaurar = undefined; }
  ngOnDestroy() { this.ionViewWillLeave(); }

  ngOnInit() {
    // Recarregar a lista/rota não pode transformar uma resposta em comentário principal.
    if (this.texto || this.imagem || this.intencaoComentario.pendente) {
      this.alvoRascunho = this.comentarioAlvo;
      const anterior = alvoInteracao(this.post);
      if (anterior != null) this.postRascunhoId ??= String(anterior);
    } else {
      this.respondendoA = null; this.alvoRascunho = undefined; this.postRascunhoId = undefined;
    }
    this.selecionado = null;
    this.historico = [];
    this.revelarPai = undefined;
    this.navegacao++;
    this.restaurar = undefined;
    this.carregandoComentarios = true;
    this.erroCarregamento = '';
    const leitura = ++this.leituraPost;
    this.interacoesDuranteLeitura.clear();
    this.leituraComentarios++;
    this.carregando = true;
    this.erro = '';
    const id = this.route.snapshot.paramMap.get('id');
    this.post = undefined;
    this.comentarios = [];
    if (!id) {
      this.carregandoComentarios = false;
      this.erro = 'Publicação não encontrada.';
      this.carregando = false;
      return;
    }

    forkJoin({ posts: this.postsService.getPosts(), identidade: this.identidade() }).subscribe({
      next: ({ posts, identidade }) => {
        if (leitura !== this.leituraPost) return;
        this.aplicarIdentidade(identidade);
        const perfis = identidade.perfis;
        const encontrada: any = posts.find(item => String(item.id) === id);
        if (!encontrada) {
          this.erro = 'Publicação não encontrada.';
          this.carregandoComentarios = false;
        } else {
          this.post = apresentarPost(encontrada, perfis);
          for (const estado of this.interacoesDuranteLeitura.values()) this.postsService.aplicarInteracoes(this.post, estado);
          const alvo = alvoInteracao(this.post);
          if (alvo) this.carregarComentarios(String(alvo));
          else this.carregandoComentarios = false;
        }
        this.carregando = false;
      },
      error: () => {
        if (leitura !== this.leituraPost) return;
        this.carregandoComentarios = false;
        this.erro = 'Não foi possível carregar esta publicação.';
        this.carregando = false;
      }
    });
  }

  private identidade() {
    return forkJoin({
      sessao: this.authService.sessao().pipe(timeout(15000), catchError(() => of(null))),
      perfis: this.perfilService.getPerfis()
    });
  }

  private aplicarIdentidade({ sessao, perfis }: { sessao: Sessao | null; perfis: Perfil[] }) {
    this.sessao = sessao;
    this.perfis = perfis;
    this.perfilSessaoId = perfilDaSessao(perfis, sessao)?.id ?? null;
  }

  carregarComentarios(id: string | number) {
    const leitura = ++this.leituraComentarios;
    const post = this.post;
    this.carregandoComentarios = true;
    this.erroCarregamento = '';
    this.postsService.getComentarios(id).subscribe({
      next: comentarios => {
        if (leitura !== this.leituraComentarios || post !== this.post) return;
        const contextoAnterior = this.selecionado;
        this.comentarios = comentarios;
        if (this.revelarPai !== undefined) {
          void this.revelarResposta(this.revelarPai);
          this.revelarPai = undefined;
        } else if (contextoAnterior && !this.selecionado) void this.prepararRestauracao();

        this.post.comentarios = this.post.commentsCount = comentarios.length;
        if (this.post.repostOriginal) {
          this.post.repostOriginal.comentarios = this.post.repostOriginal.commentsCount = comentarios.length;
        }
        this.carregandoComentarios = false;
        this.erroCarregamento = '';
      },
      error: erro => { if (leitura !== this.leituraComentarios || post !== this.post) return; this.erroCarregamento = mensagemErro(erro); this.carregandoComentarios = false; }
    });
  }

  enviarComentario(repetirOriginal = false) {
    const texto = this.texto.trim();
    const id = alvoInteracao(this.post);
    if ((!texto && !this.intencaoComentario.pendente) || !id || this.enviando || this.preparandoImagem || this.confirmandoDestino) return;
    if (this.avisoDestino && !this.intencaoComentario.pendente) { this.erroComentario = this.avisoDestino; return; }
    if (!this.intencaoComentario.pendente && this.texto.length > this.limiteTexto) { this.erroComentario = `Use até ${this.limiteTexto} caracteres.`; return; }
    const imagem = this.imagem;
    if (!this.intencaoComentario.pendente) this.imagemEnviada = imagem;
    const pai = this.respondendoA == null ? null : String(this.respondendoA);
    if (!this.intencaoComentario.pendente) this.paiEnvio = pai;
    const post = this.post;
    const entrada = this.leituraPost;
    const requisicao = this.intencaoComentario.id;
    this.erroComentario = '';
    this.enviando = true;
    const pedido = repetirOriginal ? this.intencaoComentario.repetir() : this.intencaoComentario.enviar(texto,
      () => this.postsService.addComentario(id, texto, requisicao, pai, imagem),
      () => this.postsService.consultarIntencao(requisicao, id));
    pedido.subscribe({
      next: resultado => {
        this.enviando = false;
        if (!resultado.confirmada) { this.erroComentario = this.intencaoComentario.mensagem; return; }
        if (this.texto.trim() === resultado.texto && this.imagem === this.imagemEnviada && (this.respondendoA == null ? null : String(this.respondendoA)) === this.paiEnvio) { this.texto = ''; this.imagem = undefined; this.respondendoA = null; this.alvoRascunho = undefined; this.postRascunhoId = undefined; this.feedback.sucesso(this.paiEnvio ? 'Resposta enviada.' : 'Comentário enviado.'); }
        else this.feedback.sucesso('Comentário anterior confirmado. Rascunho atual preservado.');
        if (entrada !== this.leituraPost || post !== this.post) {
          if (String(alvoInteracao(this.post)) === String(id)) this.carregarComentarios(id);
          return;
        }
        this.enviando = false;
        this.revelarPai = this.paiEnvio;
        this.postsService.confirmarInteracoes(post).subscribe({ error: erro => { if (entrada === this.leituraPost && post === this.post) this.erroComentario = 'Comentário enviado. Não foi possível atualizar as interações. Tente carregar os comentários novamente.'; } });
        this.carregarComentarios(id);
      },
      error: erro => { this.enviando = false; if (entrada !== this.leituraPost || post !== this.post) return; this.erroComentario = this.intencaoComentario.pendente ? this.intencaoComentario.mensagem : mensagemErro(erro); }
    });
  }

  @HostListener('document:click', ['$event'])
  fecharMenusAoClicarFora(event: Event) {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.comment-menu-button, .comment-menu')) return;
    this.menuComentarioAberto = null;
  }

  @HostListener('document:keydown.escape')
  fecharMenuComentario() {
    this.menuComentarioAberto = null;
  }

  @HostListener('window:hipatec-post-updated', ['$event'])
  atualizarInteracoes(event: CustomEvent) {
    this.interacoesDuranteLeitura.set(String(event.detail.id), event.detail);
    if (this.post) this.postsService.aplicarInteracoes(this.post, event.detail);
  }

  toggleCurtida() { this.postsService.alternarCurtida(this.post); }

  focarComposer() {
    this.composer?.nativeElement.focus();
  }

  async voltar() {
    if (this.enviando || this.preparandoImagem || this.intencaoComentario.pendente) { this.feedback.atencao('Confira o envio do comentário antes de sair.'); return; }
    if ((this.texto.trim() || this.imagem) && !await confirmarAcao(this.alertas, 'Sair da publicação?', 'Seu rascunho de comentário será descartado.', 'Sair sem enviar')) return;
    if (await this.router.navigateByUrl(this.origem)) { this.texto = ''; this.imagem = undefined; }
  }

  abrirPerfilAutor(event: Event) {
    event.stopPropagation();
    // autorId é ID de perfil; a rota precisa da conta (papel + ID) do autor.
    const rota = rotaDoAutor(this.post?.autorId || this.post?.repostOriginal?.autorId, this.perfis, this.sessao);
    if (rota) this.router.navigate(rota);
  }

  ehDonoPost(): boolean {
    return this.perfilSessaoId !== null
      && Number(this.post?.autorId || this.post?.repostOriginal?.autorId) === this.perfilSessaoId;
  }

  async editarPublicacao() {
    const modal = await abrirModalPublicacao(this.modais, this.alertas, this.post);
    if ((await modal.onDidDismiss()).role === 'saved') this.ngOnInit();
  }
  async excluirPublicacao() {
    if (!await confirmarAcao(this.alertas, 'Excluir publicação?', 'A publicação e suas interações serão removidas.', 'Excluir')) return;
    this.postsService.excluir(this.post.id).subscribe({
      next: () => { this.feedback.sucesso('Publicação excluída.'); void this.router.navigate(['/home']); },
      error: erro => { this.feedback.erro(mensagemErro(erro)); }
    });
  }

  alternarMenuComentario(id: string | number | undefined, event: Event) {
    event.stopPropagation();
    if (id === undefined) return;
    this.menuComentarioAberto = this.menuComentarioAberto === id ? null : id;
  }

  recuperarInteracoes(post: any) { this.postsService.recuperarInteracoes(post); }

  async repostar(comComentario = false) {
    if (this.post.repostPendente) return;
    if (comComentario) {
      const modal = await this.modais.create({ component: CommentModalComponent,
        cssClass: 'custom-modal-comment custom-modal-repost', componentProps: { postSelecionado: this.post, modoRepost: true } });
      await modal.present();
      await modal.onDidDismiss();
      this.ngOnInit();
      return;
    }
    this.post.repostPendente = true;
    this.postsService.repostar(this.post).subscribe({
      next: () => this.ngOnInit(),
      error: erro => { this.post.repostPendente = false; this.feedback.erro(mensagemErro(erro)); }
    });
  }

  async denunciarComentario(comentario?: Comentario) {
    this.menuComentarioAberto = null;
    const id = comentario ? alvoInteracao(this.post) : this.post.id;
    if (!id) return;
    const resultado = await abrirDenuncia(this.modais, id, comentario?.id);
    if (resultado.role === 'saved') this.feedback.sucesso(`Denúncia ${resultado.data?.protocolo} registrada para análise manual.`);
  }

  alternarResposta(id: string | number) {
    if (this.perfilSessaoId === null || !this.comentarios.some(c => c.id === id)) return;
    return this.mudarDestino(id);
  }

  cancelarResposta() { return this.mudarDestino(null); }

  private async mudarDestino(id: string | number | null) {
    if (this.enviando || this.preparandoImagem || this.intencaoComentario.pendente || this.confirmandoDestino) return;
    if (id === this.respondendoA && !this.avisoDestino) { this.focarComposer(); return; }
    const texto = this.texto, imagem = this.imagem, post = this.post;
    if (texto || imagem) {
      this.confirmandoDestino = true;
      let descartar = false;
      try {
        descartar = await confirmarAcao(this.alertas, 'Descartar rascunho?',
          'O texto e a imagem deste rascunho serão descartados antes de mudar o destino.', 'Descartar rascunho', 'Continuar escrevendo');
      } finally { this.confirmandoDestino = false; }
      // Uma resposta tardia do diálogo não descarta um rascunho que mudou enquanto estava aberto.
      if (!descartar || this.texto !== texto || this.imagem !== imagem || this.post !== post
          || this.enviando || this.preparandoImagem || this.intencaoComentario.pendente) { this.focarComposer(); return; }
    }
    if (id !== null && !this.comentarios.some(c => c.id === id)) { this.focarComposer(); return; }
    this.texto = ''; this.imagem = undefined; this.erroComentario = '';
    this.respondendoA = id;
    this.alvoRascunho = this.comentarios.find(c => c.id === id);
    this.postRascunhoId = id === null ? undefined : String(alvoInteracao(this.post));
    this.focarComposer();
  }

  podeResponder(comentario: Comentario) {
    return this.perfilSessaoId !== null && !!comentario.id && !this.enviando && !this.preparandoImagem && !this.intencaoComentario.pendente;
  }

  formatarTempo(timestamp?: number) { return tempoPublicacao(timestamp); }
}
