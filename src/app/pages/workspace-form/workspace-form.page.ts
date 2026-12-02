import { PasswordFieldComponent } from '../../components/password-field/password-field.component';
import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnDestroy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { HttpClient } from '@angular/common/http';
import { FeedbackService } from '../../services/feedback.service';
import { AuthService } from '../../services/auth.service';

import { Observable, Subscription, finalize } from 'rxjs';
import { LocalidadesService, LocalidadeOpcao } from '../../services/localidades.service';
import { candidaturaExterna } from '../../services/vaga-url';
import { VagasService } from '../../services/vagas.service';

type Localidade = 'pais' | 'estado' | 'cidade';
type FormMode = 'course' | 'mentoring' | 'job' | 'event';

interface FieldConfig {
  key: string;
  label: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  options?: string[];
}

@Component({
  selector: 'app-workspace-form',
  standalone: true,
  imports: [PasswordFieldComponent, CommonModule, FormsModule, IonicModule, RouterLink],
  templateUrl: './workspace-form.page.html',
  styleUrls: ['./workspace-form.page.scss']
})
export class WorkspaceFormPage implements OnDestroy {
  errosLocalidade: Record<string, string> = {};
  carregandoLocalidade: Record<string, boolean> = {};
  private pedidosLocalidade: Partial<Record<Localidade, Subscription>> = {};
  private localidades = inject(LocalidadesService);
  private vagasApi = inject(VagasService);
  private paises: LocalidadeOpcao[] = [];
  private regioes: LocalidadeOpcao[] = [];
  manual: Record<string, boolean> = {};
  private jobId: number | null = null;
  private registro?: Subscription;
  private escrita?: Subscription;
  podeEditar = true;
  loading = false;
  saving = false;
  mode: FormMode = 'job';
  editing = false;
  saved = false;
  formError = '';
  erroUrl = false;
  private elemento: ElementRef<HTMLElement> = inject(ElementRef);
  optionsByField: Record<string, string[]> = {};
  userRole = '';
  form: Record<string, string> = {};

  private readonly configs: Record<FormMode, { title: string; subtitle: string; back: string; fields: FieldConfig[] }> = {
    course: {
      title: 'Adicionar curso',
      subtitle: 'Cadastre um curso para organizar seu próximo passo de aprendizado.',
      back: '/aprendizado',
      fields: [
        { key: 'titulo', label: 'Nome do curso', placeholder: 'Ex.: Introdução à pesquisa social', required: true },
        { key: 'instituicao', label: 'Instituição', placeholder: 'Nome da instituição' },
        { key: 'formato', label: 'Formato', type: 'select', options: ['Online', 'Presencial', 'Híbrido'], required: true },
        { key: 'descricao', label: 'Descrição', type: 'textarea', placeholder: 'Descreva o conteúdo e o objetivo do curso.' }
      ]
    },
    mentoring: {
      title: 'Adicionar mentoria',
      subtitle: 'Crie uma oportunidade de mentoria para a comunidade.',
      back: '/painel',
      fields: [
        { key: 'titulo', label: 'Título da mentoria', placeholder: 'Ex.: Carreira em tecnologia', required: true },
        { key: 'area', label: 'Área', placeholder: 'Ex.: Produto, dados, comunicação' },
        { key: 'formato', label: 'Formato', type: 'select', options: ['Online', 'Presencial', 'Híbrido'], required: true },
        { key: 'descricao', label: 'Descrição', type: 'textarea', placeholder: 'Explique para quem é a mentoria e o que será desenvolvido.' }
      ]
    },
    job: {
      title: 'Adicionar vaga',
      subtitle: 'Publique uma oportunidade clara e acessível para a comunidade.',
      back: '/vagas',
      fields: [
        { key: 'titulo', label: 'Título da vaga', placeholder: 'Ex.: Analista de projetos', required: true },
        { key: 'empresa', label: 'Empresa ou organização', placeholder: 'Nome da organização', required: true },
        { key: 'area', label: 'Área', placeholder: 'Ex.: Tecnologia, educação, comunicação' },
        { key: 'pais', label: 'País', type: 'select', required: true },
        { key: 'estado', label: 'Estado / Região (opcional)', type: 'select' },
        { key: 'cidade', label: 'Cidade', type: 'select', required: true },
        { key: 'formacao', label: 'Formação', type: 'select', options: ['Não informado', 'Ensino fundamental', 'Ensino médio', 'Curso técnico', 'Ensino superior incompleto', 'Ensino superior completo', 'Pós-graduação', 'Mestrado', 'Doutorado', 'Outra'] },
        { key: 'senioridade', label: 'Senioridade', type: 'select', options: ['Estágio', 'Júnior', 'Pleno', 'Sênior', 'Liderança'] },
        { key: 'idiomas', label: 'Idiomas', placeholder: 'Ex.: Português, Inglês' },
        { key: 'modalidade', label: 'Modalidade', type: 'select', options: ['Presencial', 'Híbrido', 'Remoto'] },
        { key: 'contrato', label: 'Tipo de contrato', type: 'select', options: ['CLT', 'PJ', 'Estágio', 'Temporário', 'Freelance'] },
        { key: 'url', label: 'Link para candidatura (opcional)', type: 'textarea', placeholder: 'https://carreiras.empresa.com/vaga' },
        { key: 'descricao', label: 'Descrição', type: 'textarea', required: true, placeholder: 'Descreva responsabilidades, requisitos e benefícios.' }
      ]
    },
    event: { title: 'Editar evento', subtitle: 'Abra o evento pelo painel.', back: '/painel', fields: [] }
  };

  constructor(private route: ActivatedRoute, private router: Router, private http: HttpClient, private authService: AuthService, private feedback: FeedbackService) {
    this.authService.sessao().subscribe({ next: sessao => this.userRole = sessao.role, error: () => this.userRole = '' });
    this.route.data.subscribe(data => {
      this.mode = (data['mode'] || 'job') as FormMode;
      if (this.mode === 'job') this.carregarPaises();
    });
    this.editing = this.route.snapshot.routeConfig?.path?.includes(':id') ?? false;
    if (this.mode === 'job' && this.editing) {
      this.jobId = Number(this.route.snapshot.paramMap.get('id'));
      this.loading = true;
      this.podeEditar = false;
      this.registro = this.vagasApi.recuperar(this.jobId).pipe(finalize(() => this.loading = false)).subscribe({
        next: vaga => {
          for (const field of this.config.fields) this.form[field.key] = String(vaga[field.key as keyof typeof vaga] ?? '');
          this.form['localizacao'] = vaga.local || '';
          this.podeEditar = vaga.editavel;
          if (!vaga.editavel) this.formError = 'Esta vaga não pertence à sua conta e não pode ser editada.';
          this.carregarPaises();
        },
        error: () => this.formError = 'Não foi possível carregar a vaga. Reabra a edição para tentar novamente.'
      });
    }
  }

  get config() { return this.configs[this.mode]; }

  get podePublicarConteudo(): boolean {
    return ['mentoras', 'administradores', 'administrador'].includes(this.userRole);
  }

  campoVisivel(field: FieldConfig): boolean {
    if (this.mode !== 'event' || this.podePublicarConteudo) return true;
    return ['titulo', 'data', 'descricao'].includes(field.key);
  }

  localidade(key: string): boolean { return ['pais', 'estado', 'cidade'].includes(key); }

  optionsFor(field: FieldConfig): string[] {
    const options = this.optionsByField[field.key] || field.options || [];
    const value = this.form[field.key];
    return value && !options.includes(value) ? [value, ...options] : options;
  }

  alternarManual(key: string) { this.manual[key] = !this.manual[key]; }

  onFieldChange(key: string, value: string) {
    this.saved = false;
    if (key === 'url' && this.erroUrl) { this.erroUrl = false; this.formError = ''; }
    if (this.mode !== 'job') return;
    if (key === 'pais') {
      this.cancelarLocalidade('estado'); this.cancelarLocalidade('cidade');
      this.form['estado'] = ''; this.form['cidade'] = '';
      this.optionsByField['estado'] = []; this.optionsByField['cidade'] = []; this.regioes = [];
      this.carregarEstados();
    }
    if (key === 'estado') {
      this.cancelarLocalidade('cidade'); this.form['cidade'] = '';
      this.optionsByField['cidade'] = []; this.carregarCidades();
    }
  }

  private cancelarLocalidade(etapa: Localidade) {
    this.pedidosLocalidade[etapa]?.unsubscribe();
    this.carregandoLocalidade[etapa] = false;
    this.errosLocalidade[etapa] = '';
  }

  ngOnDestroy() {
    for (const pedido of Object.values(this.pedidosLocalidade)) pedido?.unsubscribe();
    this.registro?.unsubscribe(); this.escrita?.unsubscribe();
  }

  repetirLocalidade(etapa: string) {
    if (etapa === 'pais') this.carregarPaises();
    if (etapa === 'estado') this.carregarEstados();
    if (etapa === 'cidade') this.carregarCidades();
  }

  private carregarLocalidade<T>(etapa: Localidade, pedido: Observable<T>, aplicar: (itens: T) => void) {
    this.cancelarLocalidade(etapa);
    this.carregandoLocalidade[etapa] = true;
    this.pedidosLocalidade[etapa] = pedido.pipe(finalize(() => this.carregandoLocalidade[etapa] = false)).subscribe({
      next: aplicar,
      error: () => this.errosLocalidade[etapa] = 'Não foi possível carregar as opções. Você pode digitar ou tentar novamente.'
    });
  }

  private carregarPaises() {
    this.carregarLocalidade('pais', this.localidades.paises(), paises => {
      this.paises = paises;
      this.optionsByField['pais'] = paises.map(p => p.name).sort((a, b) => a.localeCompare(b, 'pt'));
      this.carregarEstados();
    });
  }

  private carregarEstados() {
    const country = this.paises.find(p => p.name === this.form['pais'])?.code;
    if (!country) return;
    this.carregarLocalidade('estado', this.localidades.regioes(country), regioes => {
      this.regioes = regioes;
      this.optionsByField['estado'] = regioes.filter(r => r.code !== '_').map(r => r.name);
      this.carregarCidades();
    });
  }

  private carregarCidades() {
    const country = this.paises.find(p => p.name === this.form['pais'])?.code;
    const region = this.regioes.find(r => r.name === this.form['estado'])?.code || '';
    if (!country || (country === 'BR' && !region)) return;
    // Sem correspondência não atribuir cidades de uma região diferente ao nome manual.
    if (!region && (this.form['estado'] || !this.regioes.some(r => r.code === '_'))) return;
    this.carregarLocalidade('cidade', this.localidades.cidades(country, region), cidades => {
      this.optionsByField['cidade'] = cidades;
    });
  }

  save() {
    this.formError = '';
    this.erroUrl = false;
    if (this.mode === 'event') { this.formError = 'Abra o evento pelo painel para editar. Nenhuma alteração foi salva aqui.'; return; }
    if (this.mode === 'job') {
      if (this.saving || this.loading || !this.podeEditar || !this.podePublicarConteudo) return;
      if (this.form['url'] && !candidaturaExterna(this.form['url'])) {
        this.erroUrl = true;
        this.elemento.nativeElement.querySelector<HTMLTextAreaElement>('#url')?.focus();
        this.formError = 'Informe um link HTTPS completo com domínio público, sem espaços ou credenciais, de até 1000 caracteres, ou deixe vazio.';
        return;
      }
      this.saving = true;
      this.escrita = this.vagasApi.salvar(this.jobId, this.form).pipe(finalize(() => this.saving = false)).subscribe({
        next: () => { this.saved = true; this.feedback.info('Vaga salva no servidor.'); void this.router.navigateByUrl('/vagas'); },
        error: () => this.formError = 'Não foi possível salvar. Revise os campos e tente novamente; seus dados foram mantidos.'
      });
      return;
    }
    this.saved = true; this.feedback.info('Rascunho salvo apenas neste navegador. Não foi enviado ao servidor.');
    const key = `hipatec-draft-${this.mode}`;
    localStorage.setItem(key, JSON.stringify(this.form));
    window.setTimeout(() => this.router.navigateByUrl(this.config.back), 500);
  }

  cancelar() { this.router.navigateByUrl(this.config.back); }
}
