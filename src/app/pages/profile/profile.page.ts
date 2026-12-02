import { origemPublicacao } from '../../services/retorno-social';
import { ListaPosicaoDirective } from '../../components/content-form-modal/lista-posicao.directive';
import { OnDestroy } from '@angular/core';
import { apresentarPost } from '../../services/post-apresentacao';
import { abrirDenuncia } from '../../components/content-form-modal/report-modal.component';
import { confirmarAcao } from '../../services/feedback.service';
import { AlertController, ModalController } from '@ionic/angular/standalone';
import { alvoInteracao } from '../../services/repost-context';
import { PostContentComponent } from '../../components/post-content/post-content.component';
import { inject } from '@angular/core';
import { FeedbackService } from '../../services/feedback.service';
import { HostListener, Component } from '@angular/core';
import { Router } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonContent, IonicModule } from '@ionic/angular';
import { EstudanteService } from '../../services/estudante.service';
import { MentoraService } from '../../services/mentora.service';
import { PerfilService } from '../../services/perfil.service';
import { EditProfileModalComponent } from '../../components/edit-profile-modal/edit-profile-modal.component';
import { abrirModalPublicacao } from '../../components/create-post-modal/create-post-modal.component';
import { CommentModalComponent } from '../../components/comment-modal/comment-modal.component';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { PostAuthorHeaderComponent } from '../../components/post-author-header/post-author-header.component';
import { PostActionsComponent } from '../../components/post-actions/post-actions.component';
import { PostsService, mensagemErro } from '../../services/posts.service';
import { AuthService, Sessao } from '../../services/auth.service';
import { Conta, mesmaConta, perfilDaSessao, rotaDoAutor } from '../../services/perfil-identidade';
import { close, pencil, trash, repeatOutline } from 'ionicons/icons';
import { addIcons } from 'ionicons';
import { TimeoutError, catchError, forkJoin, of, timeout } from 'rxjs';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  styleUrls: ['./profile.page.scss'],
  standalone: true,
  imports: [ListaPosicaoDirective, PostContentComponent,
    IonicModule,
    CommonModule, 
    FormsModule,
    EditProfileModalComponent,
    AvatarComponent,
    PostAuthorHeaderComponent,
    PostActionsComponent
  ]
})
export class ProfilePage implements OnDestroy {
  private alertas = inject(AlertController);

  erroSalvarPerfil = '';
  private feedback = inject(FeedbackService);
  showEditModal = false;
  selectedPfpFile?: File;
  selectedBackgroundFile?: File;
  isSaving = false;

  constructor(
    private estudanteService: EstudanteService, 
    private mentoraService: MentoraService, 
    private perfilService: PerfilService,
    private postsService: PostsService,
    private authService: AuthService,
    private route: ActivatedRoute,
    private modalController: ModalController,
    private router: Router
  ) {
    addIcons({ close, pencil, trash, repeatOutline });
  }
  isPublicProfile = false;
  /** Conta (papel + ID de conta) do perfil exibido: usada em GET/PUT /perfil/{role}/{id}. */
  userRole: string | null = null;
  userId = 0;
  /** Identidade autenticada de quem está vendo a página e o ID de perfil correspondente. */
  private sessao: Sessao | null = null;
  private perfilSessaoId: number | null = null;
  private perfisDisponiveis: any[] = [];
  perfil: any;
  carregandoPerfil = false;
  erroPerfil = '';
  posts: any[] = [];
  reposts: any[] = [];
  carregandoPosts = false;
  erroPosts: string | null = null;
  seguindoPerfil: boolean | null = null;
  erroSeguimento = '';
  alterandoSeguimento = false;
  profileTab: 'posts' | 'reposts' = 'posts';

  private leituraPerfil = 0;
  private leituraPosts = 0;
  private interacoesDuranteLeitura = new Map<string, any>();

  ionViewWillLeave() { this.leituraPerfil++; this.leituraPosts++; }
  ngOnDestroy() { this.ionViewWillLeave(); }

  ionViewWillEnter() {
    const leitura = ++this.leituraPerfil;
    this.leituraPosts++;
    this.perfil = undefined;
    this.carregandoPerfil = true;
    this.erroPerfil = '';
    this.posts = [];
    this.reposts = [];
    this.erroPosts = null;
    this.seguindoPerfil = null;
    this.erroSeguimento = '';
    this.alterandoSeguimento = false;
    this.profileTab = this.route.snapshot.queryParamMap?.get('aba') === 'reposts' ? 'reposts' : 'posts';
    this.showEditModal = false;
    this.perfilSessaoId = null;
    // Parâmetro :id da rota é ID de CONTA do papel informado (contrato de GET /perfil/{role}/{id}).
    const role = this.route.snapshot.paramMap.get('role') as Conta['role'] | null;
    const contaId = Number(this.route.snapshot.paramMap.get('id'));
    const rotaPublica = Boolean(role && contaId);
    // Até a sessão confirmar a identidade, uma rota com parâmetros é tratada como perfil de terceiros.
    this.isPublicProfile = rotaPublica;

    this.authService.sessao().pipe(timeout(15000)).subscribe({ next: sessao => {
      if (leitura !== this.leituraPerfil) return;
      this.sessao = sessao;
      const alvo: Conta | null = rotaPublica ? { role: role!, id: contaId } : sessao;
      if (!alvo) {
        this.userRole = null;
        this.userId = 0;
        this.carregandoPerfil = false;
        this.erroPerfil = 'Não foi possível carregar sua sessão. Entre novamente.';
        return;
      }
      this.isPublicProfile = !mesmaConta(alvo, sessao);
      this.userRole = alvo.role;
      this.userId = alvo.id;
      this.perfilService.getPerfil(alvo.role, alvo.id).subscribe({ next: perfil => {
        if (leitura !== this.leituraPerfil) return;
        this.carregandoPerfil = false;
        this.perfil = perfil;
        const perfilId = Number(perfil.id);
        if (this.isPublicProfile) {
          this.verificarSeguimento();
        } else {
          localStorage.setItem('perfil', String(perfilId));
        }
        this.loadPosts(perfilId);
      }, error: () => {
        if (leitura !== this.leituraPerfil) return;
        this.carregandoPerfil = false;
        this.erroPerfil = 'Não foi possível carregar este perfil.';
      }});
    }, error: erro => {
      if (leitura !== this.leituraPerfil) return;
      this.carregandoPerfil = false;
      if (erro.status === 401) { this.sessao = null; this.userRole = null; this.userId = 0; }
      this.erroPerfil = erro.status === 401 ? 'Sua sessão expirou. Entre novamente.'
        : 'Não foi possível verificar sua sessão. Tente novamente.';
    } });
  }

  private loadPosts(perfilId: number) {
    const leitura = ++this.leituraPosts;
    this.interacoesDuranteLeitura.clear();
    this.carregandoPosts = true;
    this.erroPosts = null;
    forkJoin({
      posts: this.postsService.getPostsPerfil(perfilId),
      perfis: this.perfilService.getPerfis(),
      republicados: this.postsService.getRepublicados(perfilId)
    }).subscribe({
      next: ({ posts, perfis, republicados }) => {
        if (leitura !== this.leituraPosts) return;
        this.perfisDisponiveis = perfis;
        this.perfilSessaoId = perfilDaSessao(perfis, this.sessao)?.id ?? null;
        this.aplicarAvatarDoFeed(posts);
        this.posts = posts.map(post => this.mapPost(post, perfis));
        this.reposts = republicados.map(post => this.mapPost(post, perfis));
        for (const post of [...this.posts, ...this.reposts]) for (const estado of this.interacoesDuranteLeitura.values()) this.postsService.aplicarInteracoes(post, estado);
        this.carregandoPosts = false;
      },
      error: error => {
        if (leitura !== this.leituraPosts) return;
        console.error('Erro ao carregar posts do perfil:', error);
        this.posts = [];
        this.reposts = [];
        this.carregandoPosts = false;
        this.erroPosts = 'Não foi possível carregar as publicações deste perfil.';
      }
    });
  }

  recarregarPosts() {
    const perfilId = Number(this.perfil?.id);
    if (perfilId) this.loadPosts(perfilId);
  }

  private aplicarAvatarDoFeed(posts: any[]) {
    if (this.perfil?.pfp) return;
    const avatar = posts.find(post => typeof post.autorFoto === 'string' && post.autorFoto.trim())?.autorFoto;
    if (avatar) this.perfil = { ...this.perfil, pfp: avatar };
  }


  private mapPost(post: any, perfis: any[] = []): any {
    return apresentarPost(post, perfis);
  }


  @HostListener('window:hipatec-post-updated', ['$event'])
  atualizarInteracoes(event: CustomEvent) {
    this.interacoesDuranteLeitura.set(String(event.detail.id), event.detail);
    for (const post of [...this.posts, ...this.reposts]) this.postsService.aplicarInteracoes(post, event.detail);
  }

  toggleCurtida(post: any) { this.postsService.alternarCurtida(post); }

  async abrirModalPost() {
    const modal = await abrirModalPublicacao(this.modalController, this.alertas);
    await modal.onDidDismiss();
    this.recarregarPosts();
  }

  isOwnPost(post: any): boolean {
    return this.isPostOwner(post);
  }

  abrirPerfilAutor(post: any, event: Event) {
    event.stopPropagation();
    // autorId é ID de perfil; a rota precisa da conta (papel + ID) do autor.
    const rota = rotaDoAutor(post?.autorId, this.perfisDisponiveis, this.sessao);
    if (rota) this.router.navigate(rota);
  }

  abrirPublicacao(post: any, event?: Event) {
    const target = event?.target as HTMLElement | null;
    if (target?.closest('button, a, [role="button"]')) return;
    if (!post?.id) return;
    this.router.navigate(['/post', post.id], { state: { origem: origemPublicacao(this.router.url, post.id, this.profileTab) } });
  }

  async abrirComentario(post: any) {
    const modal = await this.modalController.create({
      component: CommentModalComponent,
      cssClass: 'custom-modal-comment',
      componentProps: { postSelecionado: post }
    });
    await modal.present();
  }

  recuperarInteracoes(post: any) { this.postsService.recuperarInteracoes(post); }

  async repostar(post: any, comComentario = false) {
    if (post.repostPendente) return;
    let comentario = '';
    if (comComentario) {
      const modal = await this.modalController.create({ component: CommentModalComponent,
        cssClass: 'custom-modal-comment custom-modal-repost', componentProps: { postSelecionado: post, modoRepost: true } });
      await modal.present();
      await modal.onDidDismiss();
      this.recarregarPosts();
      return;
    }
    post.repostPendente = true;
    this.postsService.repostar(post, comentario).subscribe({
      next: () => { post.repostPendente = false; this.recarregarPosts(); },
      error: erro => { post.repostPendente = false; this.feedback.erro(mensagemErro(erro)); }
    });
  }
  /** Dono = perfil da sessão autenticada, não o perfil exibido. */
  isPostOwner(post: any): boolean {
    return this.perfilSessaoId !== null && Number(post?.autorId) === this.perfilSessaoId;
  }

  canEditPost(post: any): boolean {
    return this.isPostOwner(post);
  }

  canDeletePost(post: any): boolean { return this.canEditPost(post); }

  async denunciarPost(post: any) {
    const resultado = await abrirDenuncia(this.modalController, post.id);
    if (resultado.role === 'saved') this.feedback.sucesso(`Denúncia ${resultado.data?.protocolo} registrada para análise manual.`);
  }

  async editarPost(post: any) {
    const modal = await abrirModalPublicacao(this.modalController, this.alertas, post);
    const resultado = await modal.onDidDismiss();
    if (resultado.role === 'saved') this.recarregarPosts();
  }

  async excluirPost(post: any) {
    if (post.excluindo || !await confirmarAcao(this.alertas, 'Excluir publicação?',
      'A publicação e suas interações serão removidas. Esta ação não pode ser desfeita.', 'Excluir')) return;
    post.excluindo = true;
    this.postsService.excluir(post.id).subscribe({
      next: () => { this.feedback.sucesso('Publicação excluída.'); this.recarregarPosts(); },
      error: erro => { post.excluindo = false; this.feedback.erro(mensagemErro(erro)); }
    });
  }

  verificarSeguimento() {
    if (!this.isPublicProfile || !this.perfil?.id || this.alterandoSeguimento) return;
    this.alterandoSeguimento = true;
    this.erroSeguimento = '';
    const entrada = this.leituraPerfil;
    this.perfilService.statusSeguimento(Number(this.perfil.id)).subscribe({
      next: status => { if (entrada !== this.leituraPerfil) return; this.seguindoPerfil = status.seguindo; this.alterandoSeguimento = false; },
      error: () => {
        if (entrada !== this.leituraPerfil) return;
        this.seguindoPerfil = null;
        this.alterandoSeguimento = false;
        this.erroSeguimento = 'Não foi possível consultar o seguimento. Use Verificar para tentar novamente.';
      }
    });
  }

  alternarSeguimento() {
    if (!this.isPublicProfile || !this.sessao || !this.perfil?.id || this.alterandoSeguimento) return;
    if (this.seguindoPerfil === null) { this.verificarSeguimento(); return; }
    this.alterandoSeguimento = true;
    const entrada = this.leituraPerfil;
    const perfilId = Number(this.perfil.id);
    const request = this.seguindoPerfil
      ? this.perfilService.deixarDeSeguir(perfilId)
      : this.perfilService.seguir(perfilId);
    request.subscribe({
      next: status => {
        if (entrada !== this.leituraPerfil) return;
        this.seguindoPerfil = status.seguindo;
        this.perfilService.getPerfil(this.userRole!, this.userId).subscribe({
          next: perfil => { if (entrada !== this.leituraPerfil) return; this.perfil = perfil; this.alterandoSeguimento = false; this.erroSeguimento = ''; },
          error: () => { if (entrada !== this.leituraPerfil) return; this.alterandoSeguimento = false; this.erroSeguimento = 'Seguimento enviado; não foi possível atualizar os totais. Recarregue o perfil.'; }
        });
      },
      error: () => { if (entrada !== this.leituraPerfil) return; this.alterandoSeguimento = false; this.seguindoPerfil = null; this.erroSeguimento = 'Alteração não confirmada. Use Verificar para consultar o seguimento antes de tentar novamente.'; }
    });
  }

  editProfile() {
    this.erroSalvarPerfil = '';
    this.showEditModal = true;
  }

  onProfileSaved(updated: any) {
    this.perfil = updated || this.perfil;
    this.showEditModal = false;
  }

  salvarFromModal(payload: { perfil: any; pfpFile?: File | null; backgroundFile?: File | null }) {
    if (this.isSaving) return;
    
    this.selectedPfpFile = payload.pfpFile || undefined;
    this.selectedBackgroundFile = payload.backgroundFile || undefined;

    const formData = new FormData();

    // Adicionar campos obrigatórios
    formData.append('nome', payload.perfil.nome || '');
    formData.append('usuario', payload.perfil.usuario || '');
    formData.append('biografia', payload.perfil.biografia || '');

    // Adicionar foto de perfil se selecionada
    if (this.selectedPfpFile) {
      formData.append('pfp', this.selectedPfpFile, this.selectedPfpFile.name);
    }

    // Adicionar imagem de fundo se selecionada
    if (this.selectedBackgroundFile) {
      formData.append('background', this.selectedBackgroundFile, this.selectedBackgroundFile.name);
    }

    // O servidor recusa (409) se o perfil mudou desde esta versão: um envio antigo que termine depois não sobrescreve o novo.
    if (this.perfil?.versao) formData.append('versaoBase', this.perfil.versao);

    if (this.isSaving) return;
    this.erroSalvarPerfil = '';
    this.isSaving = true;
    const antes = { pfp: this.perfil?.pfp, background: this.perfil?.background };

    this.perfilService
      .updatePerfil(
        this.userRole || '',
        this.userId,
        formData
      )
      // Sem resposta, o editor não pode ficar preso em "Salvando…" (canDismiss bloqueia enquanto salva).
      .pipe(timeout(SALVAR_PERFIL_PRAZO_MS))
      .subscribe({
        next: (perfil: any) => this.aplicarPerfilSalvo(perfil),
        error: (err) => {
          // Prazo local, conexão caída ou gateway (502/504) não provam falha: o servidor pode ter gravado.
          if (err instanceof TimeoutError || [0, 502, 504].includes(err?.status)) return this.conferirGravacao(payload, antes);
          if (err?.status === 409) return this.atualizarVersaoAposConflito();
          this.erroSalvarPerfil = err?.status >= 500
            ? 'A alteração pode ter sido salva. Confira seu perfil antes de tentar novamente. Seus dados foram mantidos.'
            : 'Não foi possível atualizar o perfil. Seus dados foram mantidos; tente novamente.';
          this.isSaving = false;
        }
      });
  }

  /** Resultado incerto: relê o perfil antes de dizer o que aconteceu. */
  private conferirGravacao(payload: { perfil: any; pfpFile?: File | null; backgroundFile?: File | null }, antes: any) {
    const texto = (v: unknown) => String(v ?? '').trim();
    this.perfilService.getPerfil(this.userRole || '', this.userId).pipe(timeout(RELER_PERFIL_PRAZO_MS)).subscribe({
      next: (lido: any) => {
        const textoGravado = ['nome', 'usuario', 'biografia'].every(k => texto(lido?.[k]) === texto(payload.perfil[k]));
        const comArquivo = !!(payload.pfpFile || payload.backgroundFile);
        // Texto igual ao enviado é o estado desejado, venha de onde vier. Arquivo não: uma URL nova pode ser de outra gravação.
        if (textoGravado && !comArquivo) return this.aplicarPerfilSalvo(lido);
        const imagemMudou = (!!payload.pfpFile && !!lido?.pfp && lido.pfp !== antes.pfp)
          || (!!payload.backgroundFile && !!lido?.background && lido.background !== antes.background);
        this.sincronizarBase(lido);
        this.erroSalvarPerfil = textoGravado && imagemMudou
          ? 'Sem confirmação do servidor: a imagem do seu perfil mudou, mas não é possível confirmar que é a que você enviou agora. Confira seu perfil; seus arquivos continuam aqui se precisar enviar de novo.'
          : 'Sem confirmação do servidor, e a alteração ainda não aparece no seu perfil. Seus dados continuam aqui; tente salvar novamente.';
        this.isSaving = false;
      },
      error: () => {
        this.erroSalvarPerfil = 'Não houve resposta clara do servidor. A alteração pode ter sido gravada: confira seu perfil antes de tentar de novo. Seus dados continuam aqui.';
        this.isSaving = false;
      }
    });
  }

  /**
   * Alinha a base local (versão, foto, fundo e textos exibidos) ao estado relido do servidor SEM trocar o objeto:
   * o editor só se restaura quando a referência muda, então texto digitado, arquivos e prévias ficam.
   * Sem isso, a próxima comparação usaria foto/fundo antigos e confundiria outra gravação com o envio atual.
   */
  private sincronizarBase(lido: any) {
    if (this.perfil && lido) Object.assign(this.perfil, lido);
  }

  /** 409: outra gravação venceu. Sincroniza a base com o servidor e mantém o editor. */
  private atualizarVersaoAposConflito() {
    this.perfilService.getPerfil(this.userRole || '', this.userId).pipe(timeout(RELER_PERFIL_PRAZO_MS)).subscribe({
      next: (lido: any) => {
        this.sincronizarBase(lido);
        this.erroSalvarPerfil = 'Seu perfil foi alterado por outro envio (talvez um anterior que terminou depois). Seus dados continuam aqui: confira e salve de novo para mantê-los.';
        this.isSaving = false;
      },
      error: () => {
        this.erroSalvarPerfil = 'Seu perfil foi alterado por outro envio e não foi possível relê-lo agora. Recarregue a página antes de salvar de novo.';
        this.isSaving = false;
      }
    });
  }

  private aplicarPerfilSalvo(perfil: any) {
    this.feedback.sucesso('Perfil atualizado.');
    this.erroSalvarPerfil = '';
    this.perfil = {
      ...this.perfil,
      ...perfil,
      pfp: perfil.pfp || this.perfil?.pfp,
      background: perfil.background || this.perfil?.background
    };
    localStorage.setItem('pfpPerfil', this.perfil.pfp || '');
    localStorage.setItem('perfilNome', this.perfil.nome || this.perfil.usuario || '');
    window.dispatchEvent(new CustomEvent('hipatec-profile-updated', {
      detail: { nome: this.perfil.nome, usuario: this.perfil.usuario, pfp: this.perfil.pfp }
    }));
    this.showEditModal = false;
    this.isSaving = false;
  }
}

const SALVAR_PERFIL_PRAZO_MS = 45000;
const RELER_PERFIL_PRAZO_MS = 15000;
