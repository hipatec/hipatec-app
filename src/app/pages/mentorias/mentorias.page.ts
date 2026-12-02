import { situacaoVagasMentoria } from '../../services/mentoria-apresentacao';
import { ModalShellComponent } from '../../components/modal-shell/modal-shell.component';
import { ListaPosicaoDirective } from '../../components/content-form-modal/lista-posicao.directive';
import { confirmarAcao } from '../../services/feedback.service';
import { Component, ElementRef, HostListener, OnInit, OnDestroy, ViewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule, IonModal } from '@ionic/angular';
import { AlertController, ModalController } from '@ionic/angular/standalone';
import { MentoriasService, Mentoria } from '../../services/mentorias.service';
import { FeedbackService } from '../../services/feedback.service';
import { EventosListaComponent } from '../../components/eventos-lista/eventos-lista.component';
import { EventosService, Evento } from '../../services/eventos.service';
import { Subscription, firstValueFrom, forkJoin, timeout, finalize, Observable } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { abrirModalEvento, podePublicarEvento } from '../../components/event-form-modal/event-form-modal.component';
import { addIcons } from 'ionicons';
import { refreshOutline, calendarOutline, chevronBackOutline, chevronForwardOutline, createOutline, videocamOutline, personOutline, peopleOutline } from 'ionicons/icons';

const FORMATADOR_ENCONTRO = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

interface ItemAgenda {
  chave: string;
  titulo: string;
  data: string;
  tipo: string;
  evento?: Evento;
  mentoria?: Mentoria;
}

@Component({
  selector: 'app-mentorias',
  templateUrl: './mentorias.page.html',
  styleUrls: ['./mentorias.page.scss'],
  imports: [ModalShellComponent, ListaPosicaoDirective, RouterLink, IonicModule, CommonModule, FormsModule, EventosListaComponent],
  standalone: true
})

export class MentoriasPage implements OnInit, OnDestroy {
 readonly situacaoVagas = situacaoVagasMentoria;
 readonly iconeAtualizar = refreshOutline;

  public userRole = '';
  @ViewChild('detalhesModal') private detalhesModal?: IonModal;
  @ViewChild('botaoEvento') private botaoEvento?: ElementRef<HTMLButtonElement>;
  private sessaoCarregada = false;
  private eventoSolicitadoPelaRota = false;
  private modalEventoAberto = false;
  private edicaoSolicitada: string | null = null;
  carregandoEdicao = false;

  public minhasMentorias: Mentoria[] = [];
  public mentoriasDisponiveis: Mentoria[] = [];
  erroMentorias = '';
  carregandoMentorias = false;
  operando = false;
  erroParticipacao = '';

  public mesAtual = new Date().getMonth();
  public anoAtual = new Date().getFullYear();
  eventos: Evento[] = [];
  carregandoEventos = false;
  erroEventos = '';
  avisoEvento = '';
  private consultaEventos?: Subscription;
  private mesDosEventos?: string;
  private consultaRota?: Subscription;
  private mesDaRota?: string | null;
  private consultaMentorias?: Subscription;

  paginaAgenda = 1;
  paginaOportunidades = 1;
  paginaSemData = 1;
  cardsPorPagina = window.matchMedia('(max-width: 720px)').matches ? 1 : 3;
  detalhes?: ItemAgenda;
  semDataAberto = false;
  private retornoPosicionado = false;

  @HostListener('window:resize') aoRedimensionar() {
    this.cardsPorPagina = window.matchMedia('(max-width: 720px)').matches ? 1 : 3;
    this.ajustarPaginas();
  }
  private itemEvento(e: Evento): ItemAgenda {
    return { chave: 'evento-' + e.id, titulo: e.titulo, data: e.data, tipo: 'Evento', evento: e };
  }
  private itemMentoria(m: Mentoria): ItemAgenda {
    return { chave: 'mentoria-' + m.id, titulo: m.titulo, data: this.dataCivil(m.encontro) ?? '', tipo: 'Mentoria', mentoria: m };
  }
  get itensDoMes(): ItemAgenda[] {
    return [...this.eventos.filter(e => this.dataCivil(e.data)?.slice(0, 7) === this.mesSelecionado).map(e => this.itemEvento(e)),
      ...this.minhasNoMes.map(m => this.itemMentoria(m))]
      .sort((a, b) => a.data.localeCompare(b.data) || a.chave.localeCompare(b.chave));
  }
  get oportunidadesDoMes(): ItemAgenda[] {
    return [...this.disponiveisNoMes.map(m => this.itemMentoria(m)),
      ...this.eventos.filter(e => this.podeEstudar && this.dataCivil(e.data)?.slice(0, 7) === this.mesSelecionado && !e.meu && !e.participacao && e.aceitaInscricao === true).map(e => this.itemEvento(e))];
  }
  get itensSemData() { return [...this.minhasSemData, ...this.disponiveisSemData].map(m => this.itemMentoria(m)); }
  get totalPaginasAgenda() { return Math.max(1, Math.ceil(this.itensDoMes.length / 3)); }
  get totalPaginasOportunidades() { return Math.max(1, Math.ceil(this.oportunidadesDoMes.length / this.cardsPorPagina)); }
  get totalPaginasSemData() { return Math.max(1, Math.ceil(this.itensSemData.length / this.cardsPorPagina)); }
  get agendaPaginada() { return this.itensDoMes.slice((this.paginaAgenda - 1) * 3, this.paginaAgenda * 3); }
  get oportunidadesPaginadas() { return this.oportunidadesDoMes.slice((this.paginaOportunidades - 1) * this.cardsPorPagina, this.paginaOportunidades * this.cardsPorPagina); }
  get semDataPaginados() { return this.itensSemData.slice((this.paginaSemData - 1) * this.cardsPorPagina, this.paginaSemData * this.cardsPorPagina); }
  get carregandoAgenda() { return this.carregandoEventos || this.carregandoMentorias; }
  private ajustarPaginas() {
    if (this.carregandoAgenda) return;
    this.paginaAgenda = Math.min(this.paginaAgenda, this.totalPaginasAgenda);
    this.paginaOportunidades = Math.min(this.paginaOportunidades, this.totalPaginasOportunidades);
    this.paginaSemData = Math.min(this.paginaSemData, this.totalPaginasSemData);
  }
  private posicionarRetorno() {
    if (this.retornoPosicionado || this.carregandoEventos || this.carregandoMentorias) return;
    const fragmento = this.router.parseUrl(this.router.url).fragment;
    if (!fragmento) return;
    const agenda = this.itensDoMes.findIndex(i => i.chave === fragmento);
    const oportunidades = this.oportunidadesDoMes.findIndex(i => i.chave === fragmento);
    const semData = this.itensSemData.findIndex(i => i.chave === fragmento);
    if (agenda >= 0) this.paginaAgenda = Math.floor(agenda / 3) + 1;
    if (oportunidades >= 0) this.paginaOportunidades = Math.floor(oportunidades / this.cardsPorPagina) + 1;
    if (semData >= 0) { this.semDataAberto = true; this.paginaSemData = Math.floor(semData / this.cardsPorPagina) + 1; }
    this.retornoPosicionado = agenda >= 0 || oportunidades >= 0 || semData >= 0;
  }
  private resetarPaginas() { this.paginaAgenda = this.paginaOportunidades = this.paginaSemData = 1; }
  trackItem(_index: number, item: ItemAgenda) { return item.chave; }
  rotuloItem(item: ItemAgenda) {
    const e = item.evento, m = item.mentoria;
    const participacao = e?.participacao ?? m?.participacao;
    const vinculo = e?.meu || m?.minha ? 'Você organiza'
      : participacao === 'ATIVA' ? 'Inscrita'
      : participacao === 'CANCELADA' || participacao === 'CANCELADA_PELO_EVENTO' ? 'Inscrição cancelada'
      : participacao === 'ENCERRADA' || participacao === 'CONCLUIDA' ? 'Participação encerrada' : '';
    const estado = e ? (e.estado === 'CANCELADO' ? 'Evento cancelado'
      : e.visibilidade === 'PRIVADO' ? 'Evento ativo'
      : e.aceitaInscricao ? 'Inscrições abertas'
      : e.modoCapacidade === 'SEM_LIMITE' ? 'Inscrições encerradas'
      : e.modoCapacidade === 'FECHADA' || e.capacidade === 0 ? 'Inscrições fechadas'
      : e.capacidade != null && (e.participantes ?? 0) >= e.capacidade ? 'Lotado' : 'Inscrições encerradas')
      : m?.estado === 'ENCERRADA' ? 'Mentoria encerrada'
      : m && this.encontroPassado(m) ? 'Encontro passado'
      : m?.capacidade != null && (m.participantes ?? 0) >= m.capacidade ? 'Sem vagas' : 'Mentoria aberta';
    return [vinculo, estado].filter(Boolean).join(' · ');
  }
  verDetalhes(item: ItemAgenda) { this.detalhes = item; }
  get eventoEmDetalhe() { return this.eventos.find(e => e.id === this.detalhes?.evento?.id); }
  get mentoriaEmDetalhe() {
    return [...this.minhasMentorias, ...this.mentoriasDisponiveis].find(m => m.id === this.detalhes?.mentoria?.id);
  }

  get diasDoMes(): Array<number | null> {
    const primeiroDia = new Date(this.anoAtual, this.mesAtual, 1).getDay();
    const deslocamento = (primeiroDia + 6) % 7;
    const totalDias = new Date(this.anoAtual, this.mesAtual + 1, 0).getDate();
    return [...Array(deslocamento).fill(null), ...Array.from({ length: totalDias }, (_, index) => index + 1), ...Array(42 - deslocamento - totalDias).fill(null)];
  }

  get diasComEvento(): number[] {
    return [...new Set(this.itensDoMes.map(item => Number(item.data.slice(8, 10))))];
  }

  get mentoriasEmAndamento(): number {
    return this.minhasMentorias.filter(item => item.participacao === 'ATIVA').length;
  }

  get tituloDoMes(): string {
    const titulo = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(this.anoAtual, this.mesAtual, 1));
    return titulo.charAt(0).toUpperCase() + titulo.slice(1);
  }

  mudarMes(direcao: number) {
    const proximoMes = new Date(this.anoAtual, this.mesAtual + direcao, 1);
    this.mesAtual = proximoMes.getMonth();
    this.anoAtual = proximoMes.getFullYear();
    this.resetarPaginas();
    this.registrarMes();
    if (this.sessaoCarregada) this.carregarEventos();
  }

  constructor(
    private modalCtrl: ModalController,
    private mentoriasService: MentoriasService,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private alertCtrl: AlertController,
    private feedback: FeedbackService,
    private eventosService: EventosService
  ) {
    addIcons({ calendarOutline, chevronBackOutline, chevronForwardOutline, createOutline, videocamOutline, personOutline, peopleOutline });
  }

  goToAprendizado() {
    this.router.navigate(['/aprendizado']);
  }
  get mesSelecionado() { return `${this.anoAtual}-${String(this.mesAtual + 1).padStart(2,'0')}`; }
  private registrarMes() { void this.router.navigate([], {relativeTo:this.route,queryParams:{mes:this.mesSelecionado},queryParamsHandling:'merge',replaceUrl:true}); }
  origemMentoria(m: Mentoria) { return '/painel?mes='+this.mesSelecionado+'#mentoria-'+m.id; }
  ngOnInit() {
    // Entrada pela rota legada /calendario/eventos/novo (redireciona para /painel?evento=novo).
    this.consultaRota = this.route.queryParamMap.subscribe(params => {
      const anterior = this.mesSelecionado;
      const mes=params.get('mes'); if(mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) { this.anoAtual=Number(mes.slice(0,4));this.mesAtual=Number(mes.slice(5))-1; }
      else if (this.mesDaRota != null) { const hoje = new Date(); this.anoAtual = hoje.getFullYear(); this.mesAtual = hoje.getMonth(); }
      this.mesDaRota = mes;
      if (anterior !== this.mesSelecionado) this.resetarPaginas();
      if (this.sessaoCarregada && anterior !== this.mesSelecionado) this.carregarEventos();
      this.edicaoSolicitada = params.get('editarEvento');
      this.eventoSolicitadoPelaRota = !this.edicaoSolicitada && params.get('evento') === 'novo';
      this.abrirEventoSolicitado();
    });
    this.authService.sessao().subscribe({
      next: sessao => {
        this.userRole = sessao.role;
        this.sessaoCarregada = true;
        this.loadMentorias();
        this.carregarEventos();
        this.abrirEventoSolicitado();
      },
      error: () => { this.userRole = ''; }
    });
  }

  /** Os campos dependem do papel: só abre pela rota depois que a sessão responder. */
  private abrirEventoSolicitado() {
    if (this.edicaoSolicitada && this.sessaoCarregada && !this.carregandoEdicao && !this.modalEventoAberto) {
      this.editarEvento(Number(this.edicaoSolicitada)); return;
    }
    if (this.eventoSolicitadoPelaRota && this.sessaoCarregada) this.abrirEvento();
  }

  async editarEvento(id: number) {
    if (this.carregandoEdicao || this.modalEventoAberto) return;
    this.carregandoEdicao = true;
    try {
      if (!Number.isSafeInteger(id) || id < 1) throw new Error('Identificador inválido');
      const evento = await firstValueFrom(this.eventosService.recuperar(id).pipe(timeout(15000)));
      if (!evento.meu) { this.feedback.atencao('Somente quem criou o evento pode editá-lo.'); return; }
      await this.abrirEvento(evento);
    } catch {
      this.feedback.atencao('Não foi possível abrir este evento para edição. Atualize a lista e tente novamente.');
    } finally {
      if (this.edicaoSolicitada) {
        this.edicaoSolicitada = null;
        await this.router.navigate([], { relativeTo: this.route, queryParams: { editarEvento: null }, queryParamsHandling: 'merge', preserveFragment: true, replaceUrl: true });
      }
      this.carregandoEdicao = false;
    }
  }

  async abrirEvento(evento?: Evento) {
    if (this.modalEventoAberto) return;
    this.modalEventoAberto = true;
    const origem = document.activeElement as HTMLElement | null;
    try {
      const modal = await abrirModalEvento(this.modalCtrl, this.alertCtrl, podePublicarEvento(this.userRole), evento);
      const resultado = await modal.onDidDismiss<Evento>();
      if (resultado.role === 'saved' && resultado.data) {
        if (resultado.data.data.slice(0, 7) !== this.mesSelecionado && this.detalhes) {
          await this.detalhesModal?.dismiss();
          this.detalhes = undefined;
          this.botaoEvento?.nativeElement.focus();
        }
        this.anoAtual = Number(resultado.data.data.slice(0, 4));
        this.mesAtual = Number(resultado.data.data.slice(5, 7)) - 1;
        this.registrarMes();
        this.feedback.sucesso('Evento salvo.');
        this.carregarEventos();
      }
    } finally {
      this.modalEventoAberto = false;
    }
    if (this.eventoSolicitadoPelaRota) {
      this.eventoSolicitadoPelaRota = false;
      // Troca a entrada do histórico (sem voltar nem empilhar): fechar não reabre o modal.
      await this.router.navigate([], { relativeTo: this.route, queryParams: { evento: null }, queryParamsHandling: 'merge', preserveFragment: true, replaceUrl: true });
    }
    const ativo = document.activeElement;
    if (!ativo || ativo === document.body) {
      const alvo = origem && origem !== document.body && origem.isConnected ? origem : this.botaoEvento?.nativeElement;
      alvo?.focus();
    }
  }

  carregarEventos() {
    this.consultaEventos?.unsubscribe();
    this.carregandoEventos = true;
    this.erroEventos = '';
    // Troca de mês invalida a lista; refresh/mutação do mesmo mês mantém itens e foco.
    if (this.mesDosEventos !== this.mesSelecionado) { this.eventos = []; this.resetarPaginas(); }
    this.mesDosEventos = this.mesSelecionado;
    const mes = String(this.mesAtual + 1).padStart(2, '0');
    const ultimo = new Date(this.anoAtual, this.mesAtual + 1, 0).getDate();
    this.consultaEventos = this.eventosService.listar(`${this.anoAtual}-${mes}-01`, `${this.anoAtual}-${mes}-${ultimo}`).pipe(timeout(15000)).subscribe({
      next: eventos => {
        this.eventos = eventos;
        this.carregandoEventos = false;
        this.ajustarPaginas();
        this.posicionarRetorno();
        if (this.avisoEvento) this.avisoEvento = 'Evento salvo. Agenda atualizada.';
      },
      error: () => {
        this.carregandoEventos = false;
        this.erroEventos = 'Não foi possível carregar os eventos. Tente novamente.';
        this.ajustarPaginas();
        if (this.avisoEvento) this.avisoEvento = 'Evento salvo. A atualização da agenda falhou; tente carregar novamente.';
      }
    });
  }

  ionViewWillEnter() {
    if (!this.sessaoCarregada) return;
    this.retornoPosicionado = false;
    this.consultaEventos?.unsubscribe(); this.consultaMentorias?.unsubscribe();
    this.carregandoEventos = this.carregandoMentorias = false;
    this.resetarPaginas();
    this.minhasMentorias = []; this.mentoriasDisponiveis = []; this.eventos = [];
    this.authService.sessao().subscribe({ next: sessao => {
      this.userRole = sessao.role; this.loadMentorias(); this.carregarEventos();
    }, error: () => { this.userRole = ''; this.erroMentorias = 'Sessão indisponível. Entre novamente.'; } });
  }
  ngOnDestroy() { this.consultaRota?.unsubscribe(); this.consultaEventos?.unsubscribe(); this.consultaMentorias?.unsubscribe(); }

  private dataCivil(valor?: string | null): string | null {
    const data = valor?.slice(0, 10);
    if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return null;
    const instante = new Date(`${data}T12:00:00Z`);
    return Number.isNaN(instante.getTime()) || instante.toISOString().slice(0, 10) !== data ? null : data;
  }
  dataValida(m: Mentoria) { return this.dataCivil(m.encontro) !== null; }
  mentoriaNoMes(m: Mentoria) {
    return this.dataCivil(m.encontro)?.slice(0, 7) === `${this.anoAtual}-${String(this.mesAtual + 1).padStart(2, '0')}`;
  }
  private get podeEstudar() { return this.userRole === 'estudantes' || this.userRole === 'mentoras'; }
  private encontroPassado(m: Mentoria) {
    const data = this.dataCivil(m.encontro);
    if (!data) return false; // Sem data não recebe um instante inventado.
    // O contrato de encontro é LocalDateTime em America/Sao_Paulo (MentoriaService).
    const agora = FORMATADOR_ENCONTRO.format(new Date()).replace(' ', 'T');
    return m.encontro!.length === 10 ? data < agora.slice(0, 10) : m.encontro! <= agora;
  }
  private get oportunidades() {
    return this.mentoriasDisponiveis.filter(m => this.podeEstudar && !m.minha && !m.participacao
      && !this.minhasMentorias.some(x => x.id === m.id) && m.estado === 'ABERTA'
      && m.capacidade != null && m.participantes != null && m.participantes < m.capacidade && !this.encontroPassado(m));
  }
  get minhasNoMes() { return this.minhasMentorias.filter(m => this.mentoriaNoMes(m)); }
  get disponiveisNoMes() { return this.oportunidades.filter(m => this.mentoriaNoMes(m)); }
  get minhasSemData() { return this.minhasMentorias.filter(m => !this.dataCivil(m.encontro)); }
  get disponiveisSemData() { return this.oportunidades.filter(m => !this.dataCivil(m.encontro)); }
  rotuloParticipacao(m: Mentoria) {
    return ({ ATIVA: 'Inscrita', CANCELADA: 'Inscrição cancelada', ENCERRADA: 'Inscrita', CONCLUIDA: 'Inscrita' } as Record<string, string>)[m.participacao ?? ''] ?? 'Sem inscrição';
  }
  get matriculas() { return this.minhasMentorias.filter(m => m.participacao === 'ATIVA' || m.participacao === 'ENCERRADA' || m.participacao === 'CONCLUIDA').length; }
  loadMentorias() {
    this.consultaMentorias?.unsubscribe();
    this.carregandoMentorias = true; this.erroMentorias = '';
    this.consultaMentorias = forkJoin({ minhas: this.mentoriasService.minhas(), catalogo: this.mentoriasService.getAll() }).pipe(timeout(15000)).subscribe({
      next: ({ minhas, catalogo }) => {
        // /minhas permanece a lista da gestão para mentoras; participações vêm do catálogo autorizado.
        this.minhasMentorias = [...minhas, ...catalogo.filter(m => m.participacao && !minhas.some(x => x.id === m.id))];
        this.mentoriasDisponiveis = catalogo; this.carregandoMentorias = false; this.ajustarPaginas(); this.erroParticipacao = ''; this.posicionarRetorno();
      },
      error: () => { this.carregandoMentorias = false; this.erroMentorias = 'Não foi possível carregar as mentorias. Tente novamente.'; this.ajustarPaginas(); }
    });
  }
  private executar(pedido: Observable<Mentoria>) {
    if (this.operando) return;
    this.operando = true; this.erroParticipacao = '';
    pedido.pipe(timeout(15000), finalize(() => this.operando = false)).subscribe({
      next: m => { this.minhasMentorias=this.minhasMentorias.map(x=>x.id===m.id ? m : x); this.mentoriasDisponiveis=this.mentoriasDisponiveis.map(x=>x.id===m.id ? m : x); this.ajustarPaginas(); this.feedback.sucesso(m.participacao === 'ATIVA' ? 'Inscrição confirmada.' : 'Inscrição cancelada.'); setTimeout(()=>document.getElementById('mentoria-'+m.id)?.focus({preventScroll:true})); },
      error: () => { this.erroParticipacao = 'Não foi possível confirmar a alteração. Atualize a lista para conferir o estado antes de tentar novamente.'; }
    });
  }
  abrirMentoria(m: Mentoria) { void this.router.navigate(['/explorar/mentorias', m.id],{queryParams:{origem:this.origemMentoria(m)}}); }
  async participarMentoria(m: Mentoria, status: 'ATIVA' | 'CANCELADA') {
    if (this.operando) return;
    if (status === 'CANCELADA' && !await confirmarAcao(this.alertCtrl, 'Cancelar inscrição?', 'O cancelamento é definitivo. Você não poderá se inscrever novamente nesta mentoria.', 'Cancelar inscrição', 'Manter inscrição')) return;
    this.executar(this.mentoriasService.participar(m.id!, status));
  }
  eventoAtualizado(e: Evento) {
    // Cancela GET antigo antes de reler: uma resposta anterior não desfaz a mutação confirmada.
    this.consultaEventos?.unsubscribe();
    this.eventos = this.eventos.map(item => item.id === e.id ? e : item);
    this.ajustarPaginas();
    this.carregarEventos();
  }

}
