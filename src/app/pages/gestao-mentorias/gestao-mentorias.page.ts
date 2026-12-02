import { situacaoVagasMentoria } from '../../services/mentoria-apresentacao';
import { TituloPaginaService } from '../../services/titulo-pagina.service';
import { CapaImagemComponent } from '../../components/capa-conteudo/capa-imagem.component';
import { addIcons } from 'ionicons';
import { bookOutline, peopleOutline } from 'ionicons/icons';
import { CapaEditorComponent, CapaEstado } from '../../components/capa-conteudo/capa-editor.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { origemLista, rotuloOrigem } from '../../services/origem-lista';
import { ListaPosicaoDirective } from '../../components/content-form-modal/lista-posicao.directive';
import { ActivatedRoute, NavigationCancellationCode, NavigationCancel, NavigationEnd, NavigationError, Router, RouterLink } from '@angular/router';
import { CursosService } from '../../services/cursos.service';
import { agoraEmSaoPaulo, LIMITES_MEET, LINK_MEET, Mentoria, MentoriasService } from '../../services/mentorias.service';
import { AuthService } from '../../services/auth.service';
import { mensagemErro } from '../../services/posts.service';
import { FeedbackNoticeComponent } from '../../components/feedback-notice/feedback-notice.component';
import { forkJoin, timeout, finalize, Subscription } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { abrirModalConteudo, ContentKind } from '../../components/content-form-modal/open-content-modal';
import { Component, OnDestroy, ViewChild, inject } from '@angular/core';
import { FeedbackService, confirmarAcao } from '../../services/feedback.service';
import { CommonModule } from '@angular/common';
import { IonicModule, IonPopover } from '@ionic/angular';
import { AlertController, ModalController } from '@ionic/angular/standalone';

@Component({ selector: 'app-gestao-mentorias', templateUrl: './gestao-mentorias.page.html', styleUrls: ['./gestao-mentorias.page.scss'], standalone: true, imports: [CapaImagemComponent, CapaEditorComponent, ListaPosicaoDirective, FeedbackNoticeComponent, IonicModule, CommonModule, FormsModule, RouterLink] })
export class GestaoMentoriasPage implements OnDestroy {
 readonly situacaoVagas = situacaoVagasMentoria;
 private tituloPagina = inject(TituloPaginaService);
  capaOcupada = false;
  rascunhos: string[] = [];
  @ViewChild(CapaEditorComponent) editorCapa?: CapaEditorComponent;
  capaPendente(tipo: 'conflito' | 'incerta') {
    this.conflito = true; this.baseNova = undefined;
    this.erro = tipo === 'conflito' ? 'Capa recusada por conflito. Seus campos foram mantidos. Confira a versão salva.'
      : 'Resultado da capa incerto. Seus campos foram mantidos. Confira a versão salva antes de continuar.';
  }
  capaAtualizada(estado: CapaEstado) {
    if (this.edicao) Object.assign(this.edicao, estado);
  }

  @ViewChild('creationPopover') creationPopover?: IonPopover;
  creationOpen = false;
  creationEvent?: Event;
  private creationTrigger?: HTMLElement;
  conteudos: Array<Mentoria & { tipo: string; publicado?: boolean }> = [];
  edicao?: Mentoria;
  salvando = false;
  erro = '';
  carregando = false;

  conflito = false;
  baseNova?: Mentoria;
  private saindo = false;
  editorCriado?: string;
  private edicaoDaRota?: number;
  private leitura?: Subscription;
  private escrita?: Subscription;
  private sessao: Subscription;
  private identidade?: string;
 private descarteAutorizado = false;
  private navegacaoCriada?: Subscription;
  private contentModal?: Promise<HTMLIonModalElement>;

  private feedback = inject(FeedbackService);
  constructor(private modals: ModalController, private alerts: AlertController, private cursos: CursosService,
    private mentorias: MentoriasService, private auth: AuthService, private route: ActivatedRoute, private router: Router) {
    addIcons({ bookOutline, peopleOutline });
    this.router.events.pipe(takeUntilDestroyed()).subscribe(event => {
      // Um redirect pertence à mesma saída autorizada; recusa/erro exige nova decisão.
      if (event instanceof NavigationEnd || event instanceof NavigationError ||
          (event instanceof NavigationCancel && event.code !== NavigationCancellationCode.Redirect)) this.descarteAutorizado = false;
    });
    this.sessao = auth.sessaoAtual$.subscribe(sessao => {
      const identidade = sessao ? sessao.role + ':' + sessao.id : undefined;
      if (!sessao || (this.identidade && identidade !== this.identidade)) {
        this.leitura?.unsubscribe(); this.escrita?.unsubscribe(); this.conteudos = []; this.baseNova = undefined;
        if (sessao && identidade !== this.identidade) { this.edicao = undefined; this.original = undefined; this.rascunhos = []; this.conflito = false; }
      }
      if (identidade) this.identidade = identidade;
    });
  }

  get retornoGestao() { return origemLista(this.route.snapshot.queryParamMap?.get('origem'), '/gestao-mentorias'); }
  get rotuloRetorno() { return rotuloOrigem(this.retornoGestao); }
  get destinoGestao() { return this.router.parseUrl(this.retornoGestao); }
  get modoEditor() { return !!this.route.snapshot.data['editarMentoria']; }
  ionViewWillEnter() { this.editorCriado = undefined; this.saindo = false; this.edicaoDaRota = undefined; this.carregar(); }
  async ionViewDidEnter() {
    const kind = this.route.snapshot.queryParamMap.get('criar');
    if (kind !== 'course' && kind !== 'mentoring') return;
    await this.openContent(new MouseEvent('click'), kind);
    if (!this.saindo) await this.router.navigate([], { relativeTo: this.route, queryParams: { criar: null }, queryParamsHandling: 'merge', preserveFragment: true, replaceUrl: true });
  }
  conferirVersaoSalva() {
    if (this.capaOcupada || this.salvando || this.carregando) return;
    if (this.edicao) this.conflito = true;
    this.carregar();
  }
  carregar() {
    if (this.capaOcupada) return;
    this.baseNova = undefined;
    this.leitura?.unsubscribe();
    if (this.modoEditor) {
      const titulo = this.tituloPagina.carregar(this.route);
      this.carregando = true; this.erro = '';
      this.leitura = this.mentorias.conteudo(Number(this.route.snapshot.paramMap.get('id'))).pipe(timeout(15000), finalize(() => this.carregando = false)).subscribe({
        next: item => {
          if (!item.minha) { titulo(); this.edicao = undefined; this.erro = 'Mentoria indisponível para edição nesta conta.'; return; }
          titulo(item.titulo);
          if (this.conflito && this.edicao) this.baseNova = item; else this.editar(item);
        }, error: () => { titulo(); this.erro = 'Não foi possível carregar a mentoria. Tente novamente.'; }
      }); return;
    }
    this.carregando = true; this.erro = '';
    this.leitura = forkJoin({ sessao: this.auth.sessao(), cursos: this.cursos.getAll(), mentorias: this.mentorias.minhas() }).pipe(timeout(15000)).subscribe({
      next: ({ sessao, cursos, mentorias }) => {
        this.conteudos = [...cursos.map(c => ({ ...c, tipo: 'Curso' })), ...mentorias.map(m => ({ ...m, tipo: 'Mentoria' }))]
          .filter(c => sessao.role === 'mentoras' && c.idMentora === sessao.id);
        const idEdicao = Number(this.route.snapshot.queryParamMap.get('editarMentoria'));
        if (idEdicao && !this.edicao && this.edicaoDaRota !== idEdicao) {
          this.edicaoDaRota = idEdicao;
          const item = mentorias.find(m => m.id === idEdicao && m.minha);
          if (item) void this.router.navigate(['/gestao-mentorias/mentorias', item.id, 'editar'], { replaceUrl: true }); else this.erro = 'Mentoria indisponível para edição nesta conta.';
        }
        if (this.conflito && this.edicao) this.baseNova = mentorias.find(m => m.id === this.edicao?.id);
        this.carregando = false;
      },
      error: erro => { this.carregando = false; this.erro = mensagemErro(erro); }
    });
  }

  readonly limitesMeet = LIMITES_MEET;
  private encontroOriginal = '';
  private original?: Mentoria;
  private baseEdicao = '';
  private estadoEditavel(e: Mentoria): string {
    // null/vazio e segundos zero do datetime-local representam a mesma edição.
    return JSON.stringify({ titulo: e.titulo ?? '', descricao: e.descricao ?? '', area: e.area ?? '', formato: e.formato ?? '', capacidade: e.capacidade ?? null,
      encontro: (e.encontro ?? '').replace(/^(.*T\d{2}:\d{2}):00(?:\.0+)?$/, '$1'), linkEncontro: e.linkEncontro?.trim() ?? '', linkGravacao: e.linkGravacao?.trim() ?? '' });
  }
  get temAlteracoes() { return !!this.edicao && this.estadoEditavel(this.edicao) !== this.baseEdicao; }
  editar(item: Mentoria) { this.baseEdicao = this.estadoEditavel(item); this.descarteAutorizado = false; this.edicao = { ...item }; this.original = item; this.encontroOriginal = (item.encontro ?? '').slice(0, 16); this.erro = ''; this.conflito = false; this.baseNova = undefined; }
  get presencial() { return this.edicao?.formato === 'Presencial'; }
  ehMeet(link?: string | null) { return !!link && LINK_MEET.test(link); }
  /** Link do contrato anterior (qualquer HTTPS), mantido sem alteração: o servidor aceita enquanto link e formato não mudarem. */
  get linkLegado() {
    const link = (this.edicao?.linkEncontro ?? '').trim();
    return !!link && !this.ehMeet(link) && link === this.original?.linkEncontro && this.edicao?.formato === this.original?.formato;
  }
  get agora() { return agoraEmSaoPaulo(); }
  /** Mesmas regras do servidor, para explicar o motivo antes do envio. */
  get problemaEncontro(): string {
    const e = this.edicao;
    if (!e) return '';
    const link = this.presencial ? '' : (e.linkEncontro ?? '').trim();
    const encontro = (e.encontro ?? '').slice(0, 16);
    if (link && !this.linkLegado && !LINK_MEET.test(link)) return 'Use o link de uma reunião do Google Meet, como https://meet.google.com/abc-defg-hij, sem parâmetros.';
    // Só um registro anterior que já estava sem data mantém link sem data; apagar a data é sempre recusado.
    if (link && !encontro && !(this.linkLegado && !this.encontroOriginal)) return 'Informe a data e o horário do encontro junto com o link.';
    // Encontro já registrado pode ficar no passado; um horário novo precisa ser futuro.
    if (encontro && encontro !== this.encontroOriginal && encontro <= agoraEmSaoPaulo()) return 'Escolha uma data e um horário futuros para o encontro (horário de Brasília).';
    return '';
  }
  reconciliar() {
    if (!this.baseNova || !this.edicao || this.salvando || this.capaOcupada || this.carregando) return;
    const e = this.edicao;
    this.rascunhos.push(`Título: ${e.titulo}\n\nDescrição: ${e.descricao || ''}\n\nÁrea: ${e.area || ''}\nFormato: ${e.formato || ''}\nCapacidade: ${e.capacidade ?? ''}\nEncontro: ${e.encontro || ''}\nLink do encontro: ${e.linkEncontro || ''}\nGravação: ${e.linkGravacao || ''}`);
    this.editar(this.baseNova);
    this.editorCapa?.confirmarReleitura();
  }
  salvar() {
    if (this.capaOcupada) { this.feedback.atencao('Aguarde a confirmação da capa antes de salvar.'); return; }
    if (!this.edicao || this.salvando || this.conflito || this.problemaEncontro) return;
    this.salvando = true; this.erro = '';
    const e = this.edicao;
    this.escrita = this.mentorias.editar({ ...e, encontro: e.encontro || null, linkEncontro: this.presencial ? null : e.linkEncontro?.trim() || null,
      linkGravacao: e.linkGravacao?.trim() || null }).pipe(timeout(15000), finalize(() => this.salvando = false)).subscribe({
      next: () => { this.edicao = undefined; this.carregar(); this.feedback.sucesso('Mentoria atualizada.'); },
      error: erro => { this.conflito = erro?.status === 409; this.erro = erro?.status === 400
        ? 'O servidor recusou a data ou os links. Seus campos foram mantidos; revise o encontro e tente novamente.'
        : 'Não foi possível confirmar a edição. Seus campos foram mantidos. Atualize a lista e confira a versão salva antes de editar novamente.'; }
    });
  }
  async encerrar(item: Mentoria) {
    const alerta = await this.alerts.create({ header: 'Encerrar mentoria?', message: 'Novas inscrições serão fechadas. As participantes manterão acesso à gravação. Não é possível reabrir.',
      buttons: [{ text: 'Manter mentoria aberta', role: 'cancel' }, { text: 'Encerrar', handler: () => {
        if (this.salvando) return;
        this.salvando = true; this.erro = '';
        this.escrita = this.mentorias.encerrar(item.id!).pipe(timeout(15000), finalize(() => this.salvando = false)).subscribe({
          next: () => { this.feedback.sucesso('Mentoria encerrada.'); this.carregar(); }, error: () => this.erro = 'Encerramento não confirmado. Atualize a lista para conferir antes de tentar novamente.'
        });
      } }] });
    await alerta.present();
  }

  async openContent(event: MouseEvent, kind: ContentKind): Promise<void> {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (this.contentModal) return;
    this.editorCriado = undefined;
    this.navegacaoCriada?.unsubscribe();
    this.saindo = false;
    // Wait for the popover to restore focus before Ionic captures the modal trigger.
    this.contentModal = (async () => {
      await this.creationPopover?.dismiss();
      this.creationTrigger?.focus();
      return abrirModalConteudo(this.modals, this.alerts, kind);
    })();
    try {
      const modal = await this.contentModal;
      // willDismiss antecede a resolução de dismiss; o guard não deve dispensar o mesmo overlay outra vez.
      void modal.onWillDismiss().then(resultado => {
        if (resultado.role === 'saved') {
          this.saindo = true;
          if (Number.isSafeInteger(resultado.data?.id) && resultado.data.id > 0)
            this.editorCriado = `/gestao-mentorias/${kind === 'course' ? 'cursos' : 'mentorias'}/${resultado.data.id}/editar`;
          this.navegacaoCriada = this.router.events.subscribe(evento => {
            if (evento instanceof NavigationEnd || evento instanceof NavigationCancel || evento instanceof NavigationError) {
              this.navegacaoCriada?.unsubscribe();
              if (!(evento instanceof NavigationEnd)) {
                this.saindo = false;
                this.carregar();
              }
            }
          });
        }
      });
      const resultado = await modal.onDidDismiss();
      if (resultado.role !== 'saved') this.carregar();
      if (resultado.role === 'saved') this.feedback.sucesso('Conteúdo criado.');
    } finally {
      this.contentModal = undefined;
    }
  }

  async cancelarEdicao() {
    // O Router executa canDeactivate; não descartar antes de solicitar a navegação.
    if (this.modoEditor) await this.router.navigateByUrl(this.retornoGestao);
    else if (await this.canLeave()) { this.edicao = undefined; this.rascunhos = []; this.baseNova = undefined; this.conflito = false; this.descarteAutorizado = false; }
  }
  async canLeave(): Promise<boolean> {
    if (this.capaOcupada) { this.feedback.atencao('Aguarde a confirmação da capa antes de sair.'); return false; }
    const modal = await this.contentModal;
    if (this.saindo) return true;
    if (this.salvando) return false;
    if (this.editorCapa?.incerta || this.editorCapa?.conflito) { this.feedback.atencao('Confira a versão salva da capa antes de sair.'); return false; }
    if ((this.temAlteracoes || this.editorCapa?.arquivo || this.conflito) && !this.descarteAutorizado && !await confirmarAcao(this.alerts, 'Sair da edição?', 'As alterações não salvas serão descartadas.', 'Sair sem salvar')) return false;
    this.descarteAutorizado = this.temAlteracoes || !!this.editorCapa?.arquivo || this.conflito;
    // O rascunho só é descartado ao sair; guards de destino podem recusar.
    if (!modal) return true;
    this.saindo = true;
    const fechou = await modal.dismiss(undefined, 'navigation');
    if (!fechou) this.saindo = false;
    return fechou;
  }

  toggleCreation(event: Event): void {
    this.creationTrigger = event.currentTarget as HTMLElement;
    this.creationEvent = event;
    this.creationOpen = !this.creationOpen;
  }

  creationDismissed(): void {
    this.creationOpen = false;
    this.creationTrigger?.focus({ preventScroll: true });
  }

  focusCreationLink(event: Event): void {
    // Ionic finishes revealing the overlay after didPresent; focus on the next frame.
    requestAnimationFrame(() => {
      if (this.creationOpen) {
        (event.target as HTMLElement).querySelector<HTMLAnchorElement>('.content-create-menu a')?.focus();
      }
    });
  }

  ionViewWillLeave(): void {
    this.edicao = undefined; this.rascunhos = []; this.baseNova = undefined; this.conflito = false;
    this.leitura?.unsubscribe();
    this.closeCreation();
  }

  ngOnDestroy(): void {
    this.edicao = undefined; this.rascunhos = []; this.baseNova = undefined; this.conflito = false;
    this.sessao.unsubscribe(); this.escrita?.unsubscribe();
    this.navegacaoCriada?.unsubscribe();
    this.leitura?.unsubscribe();
    this.closeCreation();
  }

  private closeCreation(): void {
    this.creationOpen = false;
    void this.creationPopover?.dismiss();
  }
}
