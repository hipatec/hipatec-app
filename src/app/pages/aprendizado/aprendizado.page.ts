import { CapaImagemComponent } from '../../components/capa-conteudo/capa-imagem.component';
import { ListaPosicaoDirective } from '../../components/content-form-modal/lista-posicao.directive';
import { CursosService, CursoResumo } from '../../services/cursos.service';
import { PerfilService } from '../../services/perfil.service';
import { mensagemErro } from '../../services/posts.service';
import { forkJoin, Subscription, timeout } from 'rxjs';
import { FeedbackNoticeComponent } from '../../components/feedback-notice/feedback-notice.component';
import { Router } from '@angular/router';
import { Component, inject } from '@angular/core';
import { FeedbackService } from '../../services/feedback.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { bookOutline, checkmarkCircleOutline, timeOutline, calendarOutline } from 'ionicons/icons';

interface AprendizadoItem {
  capaRevisao?: string | null;
  id?: number;
  titulo: string;
  descricao: string;
  progresso: number;
  disponivel?: boolean;
  tipo: string;
  mentora: string;
  proximaAtividade: string;
  acao: string;
}

/** Situação e ação do card a partir do progresso real devolvido pelo servidor (nunca presumido). */
export function andamento(c: CursoResumo): { proximaAtividade: string; acao: string } {
  if (!c.publicado) return { proximaAtividade: 'Temporariamente indisponível · seu progresso foi mantido', acao: 'Ver curso' };
  if (!c.totalAulas) return { proximaAtividade: 'Este curso ainda não tem aulas', acao: 'Ver curso' };
  if (c.concluidas >= c.totalAulas) return { proximaAtividade: `Curso concluído · ${c.totalAulas} de ${c.totalAulas} aulas`, acao: 'Revisar' };
  const proxima = (c.modulos ?? []).reduce<CursoResumo['modulos'][number]['aulas']>((t, m) => t.concat(m.aulas), []).find(a => a.id === c.continuarAulaId)?.titulo;
  return { proximaAtividade: `${c.concluidas} de ${c.totalAulas} aulas${proxima ? ' · Próxima: ' + proxima : ''}`, acao: c.concluidas ? 'Continuar' : 'Começar' };
}

@Component({
  selector: 'app-aprendizado',
  templateUrl: './aprendizado.page.html',
  styleUrls: ['./aprendizado.page.scss'],
  standalone: true,
  imports: [CapaImagemComponent, ListaPosicaoDirective, FeedbackNoticeComponent, IonicModule, CommonModule, FormsModule]
})
export class AprendizadoPage {
  private feedback = inject(FeedbackService);
  itens: AprendizadoItem[] = [];
  private leitura?: Subscription;

  itensPorPagina = 12;
  filtroAtividade = 'Todas as atividades';
  paginaAtividades = 1;

  erroCatalogo = '';
  carregandoCatalogo = false;

  constructor(private cursos: CursosService, private perfis: PerfilService, private router: Router) {
    addIcons({ bookOutline, checkmarkCircleOutline, timeOutline, calendarOutline });
  }

  ionViewWillEnter() { const q=this.router.parseUrl(this.router.url).queryParams; this.filtroAtividade=['Em andamento','Concluídas'].includes(q['atividade']) ? q['atividade'] : 'Todas as atividades'; this.paginaAtividades=/^[1-9]\d{0,3}$/.test(q['pagina']) ? Number(q['pagina']) : 1; this.itensPorPagina=[6,12,24,48].includes(+q['tamanho']) ? +q['tamanho'] : 12; this.carregarCatalogo(); }
  private filtrosUrl() { return {atividade:this.filtroAtividade,pagina:this.paginaAtividades,tamanho:this.itensPorPagina}; }
  private registrarFiltros() { void this.router.navigate([], {queryParams:this.filtrosUrl(),replaceUrl:true}); }
  carregarCatalogo() {
    this.leitura?.unsubscribe();
    this.carregandoCatalogo = true; this.erroCatalogo = '';
    this.leitura = forkJoin({ minhas: this.cursos.minhas(), perfis: this.perfis.getPerfis() }).pipe(timeout(15000)).subscribe({
      next: ({ minhas, perfis }) => {
        this.itens = minhas.map(c => ({ id: c.id, capaRevisao: c.capaRevisao, titulo: c.titulo, descricao: c.descricao,
          progresso: c.totalAulas ? c.concluidas / c.totalAulas : 0, disponivel: c.publicado, tipo: 'Curso',
          mentora: perfis.find(p => p.id_mentora === c.idMentora)?.usuario || 'Mentora', ...andamento(c) }));
        this.paginaAtividades = Math.min(this.paginaAtividades, this.totalPaginasAtividades);
        this.carregandoCatalogo = false;
      },
      error: erro => { this.carregandoCatalogo = false; this.erroCatalogo = mensagemErro(erro); }
    });
  }

  get itensFiltrados() {
    if (this.filtroAtividade === 'Em andamento') return this.itens.filter(item => item.progresso < 1);
    if (this.filtroAtividade === 'Concluídas') return this.itens.filter(item => item.progresso === 1);
    return this.itens;
  }

  get atividadesPaginadas() {
    const inicio = (this.paginaAtividades - 1) * this.itensPorPagina;
    return this.itensFiltrados.slice(inicio, inicio + this.itensPorPagina);
  }

  get totalPaginasAtividades() { return Math.max(1, Math.ceil(this.itensFiltrados.length / this.itensPorPagina)); }

  alterarFiltroAtividade(valor: string) {
    this.filtroAtividade = valor;
    this.paginaAtividades = 1; this.registrarFiltros();
  }

  alterarItensPorPagina(valor: string) {
    this.itensPorPagina = Number(valor);
    this.paginaAtividades = 1; this.registrarFiltros();
  }

  mudarPagina(direcao: number) {
    this.paginaAtividades = Math.min(this.totalPaginasAtividades, Math.max(1, this.paginaAtividades + direcao)); this.registrarFiltros();
  }
  ionViewWillLeave() { this.leitura?.unsubscribe(); }
  get emAndamento() { return this.itens.filter(item => item.progresso < 1).length; }
  get concluidos() { return this.itens.filter(item => item.progresso === 1).length; }
  get percentualConcluido() {
    if (this.itens.length === 0) return 0;
    return Math.round(this.itens.reduce((total, item) => total + item.progresso, 0) / this.itens.length * 100);
  }

  continuar(item: AprendizadoItem) {
    if (item.id) { const origem=this.router.serializeUrl(this.router.createUrlTree(['/aprendizado'],{queryParams:this.filtrosUrl(),fragment:'curso-'+item.id})); void this.router.navigate(['/aprendizado/cursos', item.id],{queryParams:{origem}}); }
    else this.feedback.atencao('Este curso não está disponível. Atualize a lista e tente novamente.');
  }

}
