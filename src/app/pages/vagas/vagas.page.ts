import { AfterViewInit, Component, inject, ViewChild, OnDestroy } from '@angular/core';
import { FeedbackService } from '../../services/feedback.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonButton, IonContent, IonIcon, IonModal, IonSearchbar } from '@ionic/angular/standalone';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { addIcons } from 'ionicons';
import { briefcaseOutline, locationOutline, funnelOutline, timeOutline, openOutline, businessOutline, schoolOutline, languageOutline, calendarOutline } from 'ionicons/icons';

import { ModalShellComponent } from '../../components/modal-shell/modal-shell.component';
import { candidaturaExterna } from '../../services/vaga-url';
import { VagaRegistro, VagasService } from '../../services/vagas.service';
import { LocalidadesService } from '../../services/localidades.service';
import { Subscription, finalize } from 'rxjs';

interface Vaga {
  id?: number;
  url?: string | null;
  editavel?: boolean;
  empresa: string;
  titulo: string;
  descricao: string;
  modalidade: string;
  local: string;
  pais: string;
  estado: string;
  cidade: string;
  area: string;
  formacao: string;
  senioridade: string;
  idiomas: string;
  contrato: string;
  publicada: string;
  tags: string[];
}

@Component({
  selector: 'app-vagas',
  templateUrl: './vagas.page.html',
  styleUrls: ['./vagas.page.scss'],
  standalone: true,
  imports: [IonButton, IonContent, IonIcon, IonModal, IonSearchbar, ModalShellComponent, CommonModule, FormsModule, RouterLink]
})
export class VagasPage implements AfterViewInit, OnDestroy {
  readonly iconeExterno = openOutline;
  @ViewChild(IonSearchbar) buscaInput!: IonSearchbar;
  private feedback = inject(FeedbackService);
  private api = inject(VagasService);
  private localidades = inject(LocalidadesService);
  private router = inject(Router);
  private pedido?: Subscription;
  loading = false;
  erro = '';
  ionViewWillEnter() { this.carregar(); }
  carregar() {
    this.pedido?.unsubscribe(); this.loading = true; this.erro = '';
    this.pedido = this.api.listar().pipe(finalize(() => this.loading = false)).subscribe({
      next: vagas => this.vagas = vagas.map(v => ({ ...v,
        empresa: v.empresa || '', descricao: v.descricao || '', area: v.area || '',
        cidade: v.cidade || '', local: [v.cidade, v.estado, v.pais, v.local].filter(Boolean).join(' · '),
        publicada: v.publicadaEm, tags: [] })),
      error: () => this.erro = 'Não foi possível carregar as vagas.'
    });
  }
  ngOnDestroy() { this.pedido?.unsubscribe(); this.limparDetalhe(); }
  ionViewWillLeave() { this.detalheAberto = false; this.limparDetalhe(); }
  opcoesLocalidade(campo: 'pais' | 'estado' | 'cidade') {
    return this.localidades.nomes(this.vagas.filter(v =>
      (campo === 'pais' || this.pais === 'Todos' || v.pais === this.pais) &&
      (campo !== 'cidade' || this.estado === 'Todos' || v.estado === this.estado)), campo);
  }
  opcoes(campo: keyof Vaga) { return this.localidades.nomes(this.vagas, campo); }
  mudarPais() { this.estado = 'Todos'; this.cidade = 'Todas'; }
  mudarEstado() { this.cidade = 'Todas'; }
  busca = '';
  cargo = 'Todos';
  area = 'Todas';
  pais = 'Todos';
  estado = 'Todos';
  cidade = 'Todas';
  formacao = 'Todas';
  senioridade = 'Todas';
  idioma = 'Todos';
  modalidade = 'Todas';
  contrato = 'Todos';
  vagas: Vaga[] = [];
  candidatura(url: unknown) { return candidaturaExterna(url); }
  temCandidatura(url: unknown): boolean { return candidaturaExterna(url) !== null; }
  userRole = '';

  constructor(private authService: AuthService) {
    addIcons({ briefcaseOutline, locationOutline, funnelOutline, timeOutline, openOutline, businessOutline, schoolOutline, languageOutline, calendarOutline });
    this.authService.sessao().subscribe({ next: sessao => this.userRole = sessao.role, error: () => this.userRole = '' });
  }

  async ngAfterViewInit(): Promise<void> {
    // Esta versão do Ionic não transfere aria-labelledby ao input interno.
    const input = await this.buscaInput.getInputElement();
    input.id = 'vaga-busca-input';
    input.setAttribute('aria-labelledby', 'vaga-busca-label');
  }

  get podePublicarVaga(): boolean {
    return ['mentoras', 'administradores', 'administrador'].includes(this.userRole);
  }

  get vagasFiltradas(): Vaga[] {
    const termo = this.busca.trim().toLowerCase();
    return this.vagas.filter(vaga => {
      const correspondeBusca = !termo || [vaga.empresa, vaga.titulo, vaga.descricao, vaga.area, vaga.cidade, ...vaga.tags]
        .join(' ').toLowerCase().includes(termo);
      const correspondeCargo = this.cargo === 'Todos' || vaga.titulo === this.cargo;
      const correspondeArea = this.area === 'Todas' || vaga.area === this.area;
      const correspondePais = this.pais === 'Todos' || vaga.pais === this.pais;
      const correspondeEstado = this.estado === 'Todos' || vaga.estado === this.estado;
      const correspondeCidade = this.cidade === 'Todas' || vaga.cidade === this.cidade;
      const correspondeFormacao = this.formacao === 'Todas' || vaga.formacao === this.formacao;
      const correspondeSenioridade = this.senioridade === 'Todas' || vaga.senioridade === this.senioridade;
      const correspondeIdioma = this.idioma === 'Todos' || vaga.idiomas === this.idioma;
      const correspondeModalidade = this.modalidade === 'Todas' || vaga.modalidade === this.modalidade;
      const correspondeContrato = this.contrato === 'Todos' || vaga.contrato === this.contrato;
      return correspondeBusca && correspondeCargo && correspondeArea && correspondePais && correspondeEstado && correspondeCidade
        && correspondeFormacao && correspondeSenioridade && correspondeIdioma && correspondeModalidade && correspondeContrato;
    }).sort((a, b) => this.idadeEmHoras(a.publicada) - this.idadeEmHoras(b.publicada));
  }

  private idadeEmHoras(publicada: string): number {
    if (publicada.includes('T')) return (Date.now() - Date.parse(publicada)) / 3600000;
    const quantidade = Number.parseInt(publicada, 10);
    return publicada.includes('h') ? quantidade : quantidade * 24;
  }

  limparFiltros() {
    this.busca = '';
    this.cargo = 'Todos';
    this.area = 'Todas';
    this.pais = 'Todos';
    this.estado = 'Todos';
    this.cidade = 'Todas';
    this.formacao = 'Todas';
    this.senioridade = 'Todas';
    this.idioma = 'Todos';
    this.modalidade = 'Todas';
    this.contrato = 'Todos';
    this.feedback.info('Filtros e busca limpos.');
  }

  editar(vaga: Vaga) { if (vaga.editavel && vaga.id) void this.router.navigate(['/vagas', vaga.id, 'editar']); }

  detalheAberto = false;
  detalheCarregando = false;
  detalheErro = '';
  detalhe?: VagaRegistro;
  private detalheId?: number;
  private pedidoDetalhe?: Subscription;
  private origemDetalhe?: HTMLElement;

  abrirVaga(vaga: Vaga, event?: Event) {
    this.origemDetalhe = (event?.currentTarget instanceof HTMLElement ? event.currentTarget : document.activeElement) as HTMLElement;
    this.detalheId = vaga.id;
    this.detalheAberto = true;
    this.carregarDetalhe();
  }

  carregarDetalhe() {
    this.limparDetalhe();
    this.detalheErro = '';
    const id = this.detalheId;
    if (!id || !Number.isInteger(id) || id < 1) {
      this.detalheErro = 'Não foi possível identificar esta vaga. Feche os detalhes e atualize a lista.';
      return;
    }
    this.detalheCarregando = true;
    this.pedidoDetalhe = this.api.recuperar(id).subscribe({
      next: vaga => {
        this.detalheCarregando = false;
        this.detalhe = vaga;
      },
      error: erro => {
        this.detalhe = undefined;
        this.detalheCarregando = false;
        this.detalheErro = erro.status === 404 ? 'Esta vaga não está mais disponível.' :
          erro.status === 403 ? 'Você não tem permissão para acessar esta vaga.' :
          'Não foi possível carregar os detalhes da vaga. Tente novamente.';
      }
    });
  }

  limparDetalhe() {
    this.pedidoDetalhe?.unsubscribe();
    this.detalhe = undefined;
    this.detalheCarregando = false;
  }

  aoFecharDetalhe() {
    this.detalheAberto = false;
    this.limparDetalhe();
  }

  restaurarFocoDetalhe() {
    // O Ionic remove a inércia da página após emitir didDismiss.
    const origem = this.origemDetalhe;
    setTimeout(() => {
      if (!this.detalheAberto && origem?.isConnected) origem.focus({ preventScroll: true });
    });
  }

  // Preserva os ícones hidratados mesmo quando o getter recria os objetos.
  identificarMetadado(_indice: number, item: { rotulo: string }): string { return item.rotulo; }

  get candidaturaDetalhe() { return candidaturaExterna(this.detalhe?.url); }

  get metadadosDetalhe() {
    const v = this.detalhe;
    if (!v) return [];
    return [
      { rotulo: 'Empresa', valor: v.empresa, icone: 'business-outline' },
      { rotulo: 'Modalidade', valor: v.modalidade, icone: 'briefcase-outline' },
      { rotulo: 'Localização', valor: [v.cidade, v.estado, v.pais, v.local].filter(Boolean).join(' · '), icone: 'location-outline' },
      { rotulo: 'Área', valor: v.area, icone: 'briefcase-outline' },
      { rotulo: 'Formação', valor: v.formacao, icone: 'school-outline' },
      { rotulo: 'Senioridade', valor: v.senioridade, icone: 'briefcase-outline' },
      { rotulo: 'Idiomas', valor: v.idiomas, icone: 'language-outline' },
      { rotulo: 'Contrato', valor: v.contrato, icone: 'briefcase-outline' }
    ].filter(item => item.valor?.trim());
  }

  get dataPublicacaoDetalhe(): string | null {
    const data = this.detalhe?.publicadaEm;
    return data && /^\d{4}-\d{2}-\d{2}(T|$)/.test(data) && Number.isFinite(Date.parse(data)) ? data : null;
  }

}
