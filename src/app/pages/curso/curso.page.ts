import { CourseOptionsComponent } from '../../components/course-options/course-options.component';
import { TituloPaginaService } from '../../services/titulo-pagina.service';
import { CapaEditorComponent, CapaEstado } from '../../components/capa-conteudo/capa-editor.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { inject as injectOrigem } from '@angular/core';
import { Router as RouterOrigem } from '@angular/router';
import { origemLista, rotuloOrigem } from '../../services/origem-lista';
import { MaterialViewerComponent } from '../../components/material-viewer/material-viewer.component';
import { Component, ElementRef, ViewChild, ViewChildren, QueryList, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, NavigationCancel, NavigationCancellationCode, NavigationEnd, NavigationError, Router, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
// Versão standalone: registra <ion-alert>; a de '@ionic/angular' espera para sempre um elemento que este app nunca define.
import { AlertController } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { checkmarkCircle, ellipseOutline, chevronBackOutline, chevronForwardOutline, chevronDownOutline, listOutline } from 'ionicons/icons';
import { Subscription, finalize, timeout } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { CursosService, CursoDetalhe, ModuloCurso, AulaCurso } from '../../services/cursos.service';
import { mensagemErro } from '../../services/posts.service';
import { FeedbackService, confirmarAcao } from '../../services/feedback.service';
import { FeedbackNoticeComponent } from '../../components/feedback-notice/feedback-notice.component';

import { AulaCamposComponent } from '../../components/aula-campos/aula-campos.component';
import { conteudoAulaDisponivel, linkAulaSeguro, materialExternoLegado } from '../../services/conteudo-aula';

/** Programa ao lado do conteúdo a partir desta largura; abaixo, recolhível acima da aula. */
const PROGRAMA_LATERAL = '(min-width: 900px)';

@Component({ selector: 'app-curso', standalone: true, imports: [CourseOptionsComponent, CapaEditorComponent, CommonModule, FormsModule, RouterLink, IonicModule, FeedbackNoticeComponent, AulaCamposComponent, MaterialViewerComponent],
 templateUrl: './curso.page.html', styleUrls: ['./curso.page.scss'] })
export class CursoPage implements OnDestroy {
 private tituloPagina = injectOrigem(TituloPaginaService);
  capaOcupada = false;
  @ViewChildren(AulaCamposComponent) camposAulas?: QueryList<AulaCamposComponent>;
  get materialPendente() { return this.camposAulas?.some(c => c.pendente) ?? false; }
  conflito = false;
  baseNova?: CursoDetalhe;
  rascunhos: string[] = [];
  @ViewChild(CapaEditorComponent) editorCapa?: CapaEditorComponent;
  capaPendente(tipo: 'conflito' | 'incerta') {
    this.conflito = true; this.baseNova = undefined;
    this.erro = tipo === 'conflito' ? 'Capa recusada por conflito. Seus campos foram mantidos. Confira a versão salva.'
      : 'Resultado da capa incerto. Seus campos foram mantidos. Confira a versão salva antes de continuar.';
  }
  reconciliar() {
    if (!this.baseNova || !this.edicao || this.ocupado || this.capaOcupada || this.materialPendente || this.carregando) return;
    const e = this.edicao;
    this.rascunhos.push([`Título: ${e.titulo}`, `Descrição: ${e.descricao}`, `Publicado: ${e.publicado ? 'Sim' : 'Não'}`,
      ...e.modulos.map(m => [`Módulo: ${m.titulo}`, ...m.aulas.map(a => `Aula: ${a.titulo}\nTipo: ${a.tipo || 'Texto'}\nTexto: ${a.texto || ''}\nMaterial: ${a.link || ''}`)].join('\n\n'))].join('\n\n'));
    this.edicao = structuredClone(this.baseNova); this.curso = this.baseNova; this.baseEdicao = this.estadoEditavel(this.baseNova);
    this.baseNova = undefined; this.conflito = false; this.erro = '';
    this.editorCapa?.confirmarReleitura();
  }
  capaAtualizada(estado: CapaEstado) {
    if (this.edicao) Object.assign(this.edicao, estado);
    if (this.curso) Object.assign(this.curso, estado);
  }

 private routerOrigem = injectOrigem(RouterOrigem);
 get destinoOrigem() { return this.routerOrigem.parseUrl(this.origem); }
 get origem() { return origemLista(this.route.snapshot.queryParamMap?.get('origem'), this.modoGestao ? '/gestao-mentorias' : '/aprendizado'); }
 get rotuloRetorno() { return rotuloOrigem(this.origem); }

 curso?: CursoDetalhe; edicao?: CursoDetalhe; aulaId?: number; erro = ''; ocupado = false; carregando = false;
 acessoNegado = false; cancelada = false;
 private focarApresentacao = false;
 @ViewChild('apresentacao') set apresentacao(el: ElementRef<HTMLAnchorElement> | undefined) {
  if (el && this.focarApresentacao) setTimeout(()=>{ if (el.nativeElement.isConnected) el.nativeElement.focus(); this.focarApresentacao=false; });
 }
 materialPronto = false;
 conteudoConferido = false;
 linkSeguro = linkAulaSeguro;
 materialExternoLegado = materialExternoLegado;
 get conteudoDisponivel() { return !!this.aula && conteudoAulaDisponivel(this.aula); }
 get podeConcluir() { return (!(this.aula?.tipo === 'PDF' || this.aula?.tipo === 'VIDEO') || (this.aula && materialExternoLegado(this.aula)) || this.materialPronto) && this.conteudoDisponivel && (!this.aula.link?.trim() || this.conteudoConferido); }
 get motivoConclusao() {
   if (!this.conteudoDisponivel) return 'O conteúdo precisa estar disponível antes de concluir a aula.';
   if (this.aula && ['PDF', 'VIDEO'].includes(this.aula.tipo || '') && !materialExternoLegado(this.aula) && !this.materialPronto) return 'Abra o material e aguarde o carregamento antes de confirmar o estudo.';
   return 'Confirme que conseguiu acessar e estudar o material para concluir a aula.';
 }
 continuarAula() {
   if (!this.podeEstudar || !this.aula) return;
   this.tituloAula?.nativeElement.scrollIntoView({block: 'start'});
   this.tituloAula?.nativeElement.focus({preventScroll: true});
 }
 get edicaoValida() { return this.edicao?.modulos.every(m => m.aulas.every(conteudoAulaDisponivel)) ?? false; }
 programaAberto = matchMedia(PROGRAMA_LATERAL).matches;
 @ViewChild('tituloAula') tituloAula?: ElementRef<HTMLElement>;
 private feedback = inject(FeedbackService);
 private router = inject(Router);
 private auth = inject(AuthService);
 private leitura?: Subscription; private escrita?: Subscription; private sessao?: Subscription;
 private identidade?: string;
 private descarteAutorizado = false;
 perderAcesso() { this.limparLeitura(); this.acessoNegado = true; this.erro = 'Seu acesso ao conteúdo mudou. Confira sua inscrição na apresentação do curso.'; }
 private limparLeitura() { this.leitura?.unsubscribe(); this.curso = undefined; this.aulaId = undefined; this.materialPronto = false; this.conteudoConferido = false; }
 ionViewWillLeave() { this.edicao = undefined; this.rascunhos = []; this.baseNova = undefined; this.conflito = false; this.limparLeitura(); this.escrita?.unsubscribe(); }
 ngOnDestroy() { this.ionViewWillLeave(); this.sessao?.unsubscribe(); }
 get podeCancelarInscricao() { return !!this.curso?.inscrita && !this.curso.dona && !this.modoGestao; }
 async cancelarInscricao() {
   const curso = this.curso;
   if (!curso || !this.podeCancelarInscricao || this.materialPendente || this.ocupado || !await confirmarAcao(this.alerts, 'Cancelar inscrição?', 'Você perderá o acesso ao conteúdo. Seu progresso será mantido.', 'Cancelar inscrição', 'Manter inscrição')) return;
   if (this.curso !== curso) return;
   const id = curso.id; this.limparLeitura(); this.erro = ''; this.ocupado = true;
   this.escrita = this.cursos.cancelar(id).pipe(timeout(15000), finalize(() => this.ocupado = false)).subscribe({
     next: () => { this.focarApresentacao = true; this.cancelada = true; this.feedback.sucesso('Inscrição cancelada. Seu progresso foi mantido.'); },
     error: () => { this.acessoNegado = true; this.erro = 'Não foi possível confirmar o cancelamento. Confira sua inscrição na apresentação do curso.'; }
   });
 }
 constructor(private cursos: CursosService, private route: ActivatedRoute, private alerts: AlertController) {
    this.router.events.pipe(takeUntilDestroyed()).subscribe(event => {
      // Um redirect pertence à mesma saída autorizada; recusa/erro exige nova decisão.
      if (event instanceof NavigationEnd || event instanceof NavigationError ||
          (event instanceof NavigationCancel && event.code !== NavigationCancellationCode.Redirect)) this.descarteAutorizado = false;
    });
   this.sessao = this.auth.sessaoAtual$.subscribe(sessao => {
     const identidade = sessao ? sessao.role + ':' + sessao.id : undefined;
     if (!sessao || (this.identidade && identidade !== this.identidade)) {
       this.limparLeitura(); this.escrita?.unsubscribe(); this.baseNova = undefined;
       // Expiração preserva o rascunho até a decisão de canDeactivate; outra identidade nunca o recebe.
       if (sessao && identidade !== this.identidade) { this.edicao = undefined; this.rascunhos = []; this.baseNova = undefined; this.conflito = false; }
     }
     if (identidade) this.identidade = identidade;
   });
   addIcons({ checkmarkCircle, ellipseOutline, chevronBackOutline, chevronForwardOutline, chevronDownOutline, listOutline });
 }
 get routeId() { return Number(this.route.snapshot.paramMap.get('id')); }
 get modoGestao() { return !!this.route.snapshot.data['editar']; }
 ionViewWillEnter() { this.carregar(); }
 carregar() {
   if (this.ocupado || this.capaOcupada || this.materialPendente) return;
   this.baseNova = undefined;
   const titulo = this.tituloPagina.carregar(this.route);
   this.limparLeitura(); this.carregando = true; this.erro = ''; this.acessoNegado = false; this.cancelada = false; this.curso = undefined;
   this.leitura = this.cursos.detalhe(Number(this.route.snapshot.paramMap.get('id'))).pipe(timeout(15000), finalize(() => this.carregando = false)).subscribe({
     next: c => { if (this.modoGestao && !c.dona) { titulo(); this.erro = 'Este curso não pertence à sua conta.'; return; } titulo(c.titulo); this.curso = c; this.aulaId = c.continuarAulaId ?? undefined;
       if (this.conflito && this.edicao) this.baseNova = c;
       if (this.route.snapshot.data['editar'] && c.dona && !this.edicao) this.editar(); }, error: e => { titulo(); if (e.status === 403) this.perderAcesso(); else { this.acessoNegado = e.status === 401; this.erro = mensagemErro(e); } } });
 }
 /** Aulas na ordem do programa (módulo, depois aula), como o servidor entrega. */
 get aulas() { return this.curso?.modulos.reduce<AulaCurso[]>((t, m) => t.concat(m.aulas), []) ?? []; }
 get indice() { return this.aulas.findIndex(a => a.id === this.aulaId); }
 get aula() { return this.aulas[this.indice]; }
 get moduloAtual() { return this.curso?.modulos.find(m => m.aulas.some(a => a.id === this.aulaId)); }
 get podeEstudar() { const c = this.curso; return !!c && (c.dona || (c.inscrita && c.publicado)); }
 concluidasNo(m: ModuloCurso) { return m.aulas.filter(a => a.concluida).length; }
 abrirAula(id: number | undefined) {
   if (id === undefined || !this.podeEstudar) return;
   this.aulaId = id; this.conteudoConferido = false; this.materialPronto = false;
   // No celular o programa ocupa a tela: fecha e leva a leitura (e o foco) para a aula escolhida.
   if (!matchMedia(PROGRAMA_LATERAL).matches) this.programaAberto = false;
   setTimeout(() => this.tituloAula?.nativeElement.focus());
 }
 private chaves = new WeakMap<object, number>(); private proximaChave = 0;
 /** Nome de controle estável por item: com nomes por índice, reordenar fazia dois ngModel dividirem o mesmo controle do NgForm. */
 chave(item: object) { let k = this.chaves.get(item); if (k === undefined) this.chaves.set(item, k = ++this.proximaChave); return k; }
 private baseEdicao = '';
 private estadoEditavel(c: CursoDetalhe): string {
   // Só campos editáveis: versão/capa/progresso são confirmados separadamente.
   return JSON.stringify({ titulo: c.titulo ?? '', descricao: c.descricao ?? '', instituicao: c.instituicao ?? '', formato: c.formato ?? '', publicado: !!c.publicado,
     modulos: c.modulos.map(m => ({ id: m.id ?? null, titulo: m.titulo ?? '', aulas: m.aulas.map(a => ({ id: a.id ?? null, titulo: a.titulo ?? '', tipo: a.tipo ?? 'LEGADO', texto: a.texto ?? '', link: a.link ?? '' })) })) });
 }
 get temAlteracoes() { return !!this.edicao && this.estadoEditavel(this.edicao) !== this.baseEdicao; }
 editar() { if (this.modoGestao && this.curso?.dona) { this.edicao = structuredClone(this.curso); this.baseEdicao = this.estadoEditavel(this.curso); this.descarteAutorizado = false; } }
 modulo() { this.edicao?.modulos.push({ titulo: '', aulas: [] }); }
 adicionarAula(m: ModuloCurso) { m.aulas.push({ tipo: 'TEXTO', titulo: '', texto: '', link: null }); }
 mover<T>(lista: T[], indice: number, passo: number) { const destino = indice + passo; if (destino >= 0 && destino < lista.length) [lista[indice], lista[destino]] = [lista[destino], lista[indice]]; }
 async remover(lista: (ModuloCurso | AulaCurso)[], indice: number) {
   if (this.materialPendente) return;
   if (await confirmarAcao(this.alerts, 'Remover conteúdo?', 'Ao salvar, as conclusões das aulas removidas também serão excluídas.', 'Remover')) lista.splice(indice, 1);
 }
 cancelarEdicao() { return this.router.navigateByUrl(this.origem); }
 async canLeave(): Promise<boolean> {
    if (this.materialPendente) { this.feedback.atencao('Conclua ou remova a seleção do arquivo antes de sair.'); return false; }
    if (this.capaOcupada) { this.feedback.atencao('Aguarde a confirmação da capa antes de sair.'); return false; }
   if (this.ocupado) { this.feedback.atencao('Aguarde a confirmação do servidor antes de sair desta página.'); return false; }
   if (this.editorCapa?.incerta || this.editorCapa?.conflito) { this.feedback.atencao('Confira a versão salva da capa antes de sair.'); return false; }
   if ((!this.temAlteracoes && !this.editorCapa?.arquivo && !this.conflito) || this.descarteAutorizado) return true;
   const sair = await confirmarAcao(this.alerts, 'Sair da edição?', 'As alterações ainda não salvas serão descartadas.', 'Sair sem salvar');
   // Descartar somente na saída efetiva: um guard de destino ainda pode recusar.
   this.descarteAutorizado = sair;
   return sair;
 }
 salvar() {
    if (this.materialPendente) { this.feedback.atencao('Conclua ou remova a seleção do arquivo antes de salvar.'); return; }
    if (this.capaOcupada) { this.feedback.atencao('Aguarde a confirmação da capa antes de salvar.'); return; }
   if (!this.edicao || !this.edicaoValida || this.ocupado || this.conflito) return;
   this.ocupado = true; this.erro = '';
   const enviada = structuredClone(this.edicao);
   this.escrita = this.cursos.editar(enviada).pipe(timeout(15000), finalize(() => this.ocupado = false)).subscribe({
     next: c => { this.tituloPagina.carregar(this.route)(c.titulo); this.curso = c; this.baseEdicao = this.estadoEditavel(c);
       if (JSON.stringify(this.edicao) === JSON.stringify(enviada)) this.edicao = undefined;
       else if (this.edicao) this.edicao.versao = c.versao;
       this.aulaId = c.continuarAulaId ?? undefined; this.feedback.sucesso('Curso salvo.'); },
     error: e => {
       if (e.status === 409) { this.conflito = true; this.baseNova = undefined; this.erro = 'O curso mudou. Seu texto foi mantido. Confira a versão salva para conciliar.'; return; }
       this.erro = 'Não foi possível confirmar o salvamento. Seu texto foi mantido. ' + mensagemErro(e) + ' Confira o curso em outra aba antes de tentar novamente.'; }
   });
 }
 concluir() {
   if (!this.podeConcluir || !this.curso || !this.aulaId || this.ocupado) return;
   this.ocupado = true; this.erro = '';
   this.escrita = this.cursos.concluir(this.curso.id, this.aulaId, this.curso.versao, this.conteudoConferido)
    .pipe(timeout(15000), finalize(() => this.ocupado = false)).subscribe({ next: c => {
     const terminou = c.totalAulas > 0 && c.concluidas === c.totalAulas;
     this.curso = c; this.conteudoConferido = false;
     if (!terminou) this.aulaId = c.continuarAulaId ?? undefined;
     this.feedback.sucesso(terminou ? 'Aula concluída. Você concluiu todas as aulas do curso.' : 'Aula concluída. Abrimos a próxima aula pendente.');
     setTimeout(() => this.tituloAula?.nativeElement.focus());
   }, error: e => {
     if ([401,403].includes(e.status)) { this.perderAcesso(); return; }
     this.erro = e.status === 409 ? 'O curso mudou ou está indisponível. Recarregue o conteúdo e confira a aula antes de concluir.' : mensagemErro(e);
   } });
 }
}
