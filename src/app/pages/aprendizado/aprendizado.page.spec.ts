import { FeedbackService } from '../../services/feedback.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AprendizadoPage, andamento } from './aprendizado.page';
import { CursoDetalhe } from '../../services/cursos.service';

describe('AprendizadoPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AprendizadoPage, IonicModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
  });

  it('não mistura descoberta ou criação com inscrições', () => {
    const fixture = TestBed.createComponent(AprendizadoPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.suggestions-section')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/aprendizado/cursos/novo"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/explorar"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Explorar no menu do perfil');
  });

  it('abre o detalhe do curso sem anunciar inscrição antes da confirmação', () => {
    const page = TestBed.createComponent(AprendizadoPage).componentInstance;
    const navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    page.continuar({ id: 7, titulo: 'Curso', tipo: 'Curso', descricao: '', progresso: 0, mentora: '', proximaAtividade: '', acao: 'Começar' });
    expect(navegar).toHaveBeenCalledOnceWith(['/aprendizado/cursos', 7], {queryParams:{origem:'/aprendizado?atividade=Todas%20as%20atividades&pagina=1&tamanho=12#curso-7'}});
    expect(TestBed.inject(FeedbackService).avisos().map(a => a.mensagem).join(' ')).toBe('');
  });

  it('exibe o estado vazio quando não há atividades reais carregadas', () => {
    const fixture = TestBed.createComponent(AprendizadoPage);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Meu aprendizado');
    expect(fixture.nativeElement.textContent).toContain('Suas atividades');
    expect(fixture.nativeElement.textContent).toContain('Você ainda não possui atividades de aprendizado cadastradas.');
    expect(fixture.componentInstance.itens.length).toBe(0);
  });

  it('filtra atividades em andamento e concluídas', () => {
    const fixture = TestBed.createComponent(AprendizadoPage);
    const page = fixture.componentInstance;

    page.alterarFiltroAtividade('Concluídas');
    expect(page.atividadesPaginadas.length).toBe(0);
    page.alterarFiltroAtividade('Em andamento');
    expect(page.atividadesPaginadas.length).toBe(0);
  });

  it('carrega somente inscrições reais em Meu aprendizado sem buscar catálogo ou mentorias', () => {
    const page = TestBed.createComponent(AprendizadoPage).componentInstance;
    page.carregarCatalogo();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url.endsWith('/cursos/minhas')).flush([{ id: 7, titulo: 'Inscrito', descricao: '', totalAulas: 2, concluidas: 1, publicado: true }]);
    http.expectOne(r => r.url.endsWith('/perfil')).flush([]);
    expect(page.itens.length).toBe(1); expect(page.itens[0].titulo).toBe('Inscrito'); expect(page.itens[0].progresso).toBe(.5);
    http.expectNone(r => r.url.endsWith('/cursos') || r.url.endsWith('/mentorias')); http.verify();
  });

  it('não mostra vazio nem métricas fictícias durante carga ou erro', () => {
    const fixture = TestBed.createComponent(AprendizadoPage);
    const p = fixture.componentInstance; p.carregandoCatalogo = true; fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.feed-state')).toBeNull();
    expect(fixture.nativeElement.querySelector('.activity-toolbar')).toBeNull();
    p.carregandoCatalogo = false; p.erroCatalogo = 'Falha'; fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.feed-state')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Tentar novamente');
  });

  it('situação do card vem do progresso real: próxima aula, concluído, indisponível e sem aulas', () => {
    const base = { id: 7, titulo: 'C', descricao: '', instituicao: '', formato: '', requisicaoId: '', versao: 1, publicado: true, dona: false, inscrita: true,
      totalAulas: 2, concluidas: 1, continuarAulaId: 12, modulos: [{ titulo: 'M', aulas: [{ id: 11, titulo: 'Primeira', texto: '', link: null }, { id: 12, titulo: 'Segunda', texto: '', link: null }] }] } as CursoDetalhe;
    expect(andamento(base)).toEqual({ proximaAtividade: '1 de 2 aulas · Próxima: Segunda', acao: 'Continuar' });
    expect(andamento({ ...base, concluidas: 0, continuarAulaId: 11 })).toEqual({ proximaAtividade: '0 de 2 aulas · Próxima: Primeira', acao: 'Começar' });
    expect(andamento({ ...base, concluidas: 2, continuarAulaId: 11 })).toEqual({ proximaAtividade: 'Curso concluído · 2 de 2 aulas', acao: 'Revisar' });
    expect(andamento({ ...base, publicado: false }).acao).toBe('Ver curso');
    expect(andamento({ ...base, publicado: false }).proximaAtividade).toContain('progresso foi mantido');
    expect(andamento({ ...base, totalAulas: 0, concluidas: 0, modulos: [] }).proximaAtividade).toBe('Este curso ainda não tem aulas');
  });

  it('card de inscrição mostra a próxima aula, contadores reais e a ação certa', () => {
    const fixture = TestBed.createComponent(AprendizadoPage); const page = fixture.componentInstance;
    page.carregarCatalogo();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url.endsWith('/cursos/minhas')).flush([
      { id: 7, titulo: 'Em curso', descricao: '', totalAulas: 2, concluidas: 1, publicado: true, continuarAulaId: 12, modulos: [{ titulo: 'M', aulas: [{ id: 11, titulo: 'Primeira' }, { id: 12, titulo: 'Segunda' }] }] },
      { id: 8, titulo: 'Terminado', descricao: '', totalAulas: 1, concluidas: 1, publicado: true, continuarAulaId: 21, modulos: [{ titulo: 'M', aulas: [{ id: 21, titulo: 'Única' }] }] }]);
    http.expectOne(r => r.url.endsWith('/perfil')).flush([]);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.activity-toolbar')?.textContent).toContain('2 cursos inscritos');
    expect(el.querySelector('.activity-toolbar')?.textContent).toContain('1 em andamento');
    expect(el.querySelector('.activity-toolbar')?.textContent).toContain('1 concluído');
    expect(Array.from(el.querySelectorAll('.next-activity')).map(e => e.textContent!.trim())).toEqual(['1 de 2 aulas · Próxima: Segunda', 'Curso concluído · 1 de 1 aulas']);
    expect(Array.from(el.querySelectorAll('.continue-button')).map(e => e.textContent!.trim())).toEqual(['Continuar', 'Revisar']);
    expect(el.querySelector('.eyebrow')).toBeNull();
    http.verify();
  });

});
