import { CapaImagemComponent } from '../../components/capa-conteudo/capa-imagem.component';
import { BuscaCatalogoService } from '../../services/busca-catalogo.service';
import { ListaPosicaoDirective } from '../../components/content-form-modal/lista-posicao.directive';
import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonButton, IonContent, IonSearchbar } from '@ionic/angular/standalone';
import { forkJoin, Subscription, timeout } from 'rxjs';
import { CursosService } from '../../services/cursos.service';
import { MentoriasService, Mentoria } from '../../services/mentorias.service';
import { PerfilService } from '../../services/perfil.service';
import { mensagemErro } from '../../services/posts.service';
import { FeedbackNoticeComponent } from '../../components/feedback-notice/feedback-notice.component';

@Component({ selector: 'app-explorar', standalone: true,
  imports: [CapaImagemComponent, ListaPosicaoDirective, CommonModule, FormsModule, IonButton, IonContent, IonSearchbar, FeedbackNoticeComponent],
  templateUrl: './explorar.page.html', styleUrls: ['./explorar.page.scss'] })
export class ExplorarPage {
  sugestoes: Array<{ id?: number; titulo: string; descricao: string; tipo: string; mentora: string; mentoria?: Mentoria; capaRevisao?: string | null; formato?: string; totalAulas?: number }> = [];
  filtroSugestao = 'Todos'; paginaSugestoes = 1; erroCatalogo = ''; carregandoCatalogo = false;
  private memoria = inject(BuscaCatalogoService);
  get busca() { return this.memoria.busca; }
  set busca(valor: string) { this.memoria.busca = valor; }
  private filtrosUrl() { return { tipo: this.filtroSugestao, pagina: this.paginaSugestoes }; }
  private registrarFiltros() { void this.router.navigate([], { queryParams: this.filtrosUrl(), replaceUrl: true }); }
  avisoBusca = '';
  private normalizar(valor: string) { return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim().replace(/\s+/g, ' '); }
  alterarBusca(valor: string) { this.busca = valor; this.paginaSugestoes = 1; this.avisoBusca = ''; this.registrarFiltros(); }
  limparBusca() { this.alterarBusca(''); this.avisoBusca = 'Pesquisa limpa.'; }
  private leitura?: Subscription;
  constructor(private cursos: CursosService, private mentorias: MentoriasService, private perfis: PerfilService, private router: Router) {}
  ionViewWillEnter() { const q=this.router.parseUrl(this.router.url).queryParams; this.filtroSugestao=['Todos','Curso','Mentoria'].includes(q['tipo']) ? q['tipo'] : 'Todos'; this.paginaSugestoes=/^[1-9]\d{0,3}$/.test(q['pagina']) ? Number(q['pagina']) : 1; this.carregarCatalogo(); }
  ionViewWillLeave() { this.leitura?.unsubscribe(); }
  carregarCatalogo() {
    this.leitura?.unsubscribe(); this.carregandoCatalogo = true; this.erroCatalogo = ''; this.sugestoes = [];
    this.leitura = forkJoin({ cursos: this.cursos.getAll(), mentorias: this.mentorias.getAll(), perfis: this.perfis.getPerfis() }).pipe(timeout(15000)).subscribe({
      next: ({ cursos, mentorias, perfis }) => {
        this.sugestoes = [...cursos.filter(c => c.publicado).map(c => ({ ...c, tipo: 'Curso', mentoria: undefined as Mentoria | undefined })), ...mentorias.map(m => ({ ...m, tipo: 'Mentoria', mentoria: m }))]
          .map(c => ({ id: c.id, capaRevisao: c.capaRevisao, formato: c.formato, totalAulas: 'totalAulas' in c ? c.totalAulas : undefined, titulo: c.titulo, descricao: c.descricao || '', tipo: c.tipo, mentoria: c.mentoria, mentora: perfis.find(p => p.id_mentora === c.idMentora)?.usuario || 'Mentora' }));
        this.paginaSugestoes = Math.min(this.paginaSugestoes, this.totalPaginasSugestoes);
        this.carregandoCatalogo = false;
      }, error: e => { this.carregandoCatalogo = false; this.erroCatalogo = mensagemErro(e); }
    });
  }
  get sugestoesFiltradas() {
    const termo = this.normalizar(this.busca);
    return this.sugestoes.filter(s => (this.filtroSugestao === 'Todos' || s.tipo === this.filtroSugestao)
      && this.normalizar(`${s.titulo} ${s.descricao} ${s.mentora}`).includes(termo));
  }
  get sugestoesPaginadas() { return this.sugestoesFiltradas.slice((this.paginaSugestoes - 1) * 12, this.paginaSugestoes * 12); }
  get totalPaginasSugestoes() { return Math.max(1, Math.ceil(this.sugestoesFiltradas.length / 12)); }
  alterarFiltroSugestao(valor: string) { this.filtroSugestao = valor; this.paginaSugestoes = 1; this.registrarFiltros(); }
  mudarPagina(direcao: number) { this.paginaSugestoes = Math.min(this.totalPaginasSugestoes, Math.max(1, this.paginaSugestoes + direcao)); this.registrarFiltros(); }
  inscrever(item: { id?: number; tipo: string }) {
    if (!item.id) return;
    const origem=this.router.serializeUrl(this.router.createUrlTree(['/explorar'], {queryParams:this.filtrosUrl(),fragment:(item.tipo === 'Curso' ? 'curso-' : 'mentoria-')+item.id}));
    void this.router.navigate([item.tipo === 'Curso' ? '/explorar/cursos' : '/explorar/mentorias', item.id], {queryParams:{origem}});
  }
}
