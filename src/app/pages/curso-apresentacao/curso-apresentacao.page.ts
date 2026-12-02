import { TituloPaginaService } from '../../services/titulo-pagina.service';
import { CapaImagemComponent } from '../../components/capa-conteudo/capa-imagem.component';
import { inject as injectOrigem } from '@angular/core';
import { Router as RouterOrigem } from '@angular/router';
import { origemLista, rotuloOrigem } from '../../services/origem-lista';
import { Component, ElementRef, ViewChild, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { forkJoin, Subscription, timeout, finalize, catchError, of } from 'rxjs';
import { CursosService, CursoResumo } from '../../services/cursos.service';
import { PerfilService } from '../../services/perfil.service';
import { FeedbackService } from '../../services/feedback.service';
import { FeedbackNoticeComponent } from '../../components/feedback-notice/feedback-notice.component';

@Component({ selector: 'app-curso-apresentacao', standalone: true,
 imports: [CapaImagemComponent, CommonModule, RouterLink, IonicModule, FeedbackNoticeComponent],
 templateUrl: './curso-apresentacao.page.html', styleUrls: ['./curso-apresentacao.page.scss'] })
export class CursoApresentacaoPage implements OnDestroy {
 private tituloPagina = injectOrigem(TituloPaginaService);
 private routerOrigem = injectOrigem(RouterOrigem);
 get destinoOrigem() { return this.routerOrigem.parseUrl(this.origem); }
 get origem() { return origemLista(this.route.snapshot.queryParamMap?.get('origem'), '/explorar'); }
 get rotuloRetorno() { return rotuloOrigem(this.origem); }

 curso?: CursoResumo; mentora = 'Mentora'; carregando = false; ocupada = false; incerta = false; erro = '';
 private focarAcesso = false;
 @ViewChild('acessar') set acessar(elemento: ElementRef<HTMLAnchorElement> | undefined) {
  if (elemento && this.focarAcesso) setTimeout(() => {
   if (this.focarAcesso && elemento.nativeElement.isConnected) { elemento.nativeElement.focus(); this.focarAcesso = false; }
  });
 }
 private leitura?: Subscription; private escrita?: Subscription;
 private feedback = inject(FeedbackService);
 constructor(private cursos: CursosService, private perfis: PerfilService, private route: ActivatedRoute) {}
 ionViewWillEnter() { this.carregar(); }
 ionViewWillLeave() { this.focarAcesso = false; this.leitura?.unsubscribe(); this.escrita?.unsubscribe(); this.curso = undefined; }
 ngOnDestroy() { this.ionViewWillLeave(); }
 carregar() {
  if (this.ocupada) return;
  const titulo = this.tituloPagina.carregar(this.route);
  this.leitura?.unsubscribe(); this.curso = undefined; this.erro = ''; this.carregando = true;
  this.leitura = forkJoin({ curso: this.cursos.apresentacao(Number(this.route.snapshot.paramMap.get('id'))), perfis: this.perfis.getPerfis().pipe(timeout(15000), catchError(() => of([]))) })
   .pipe(timeout(15000), finalize(() => this.carregando = false)).subscribe({
    next: ({ curso, perfis }) => { titulo(curso.titulo); this.curso = curso; this.incerta = false; this.mentora = perfis.find(p => p.id_mentora === curso.idMentora)?.usuario || 'Mentora'; },
    error: e => { titulo(); this.erro = e.status === 404 ? 'Este curso está indisponível.' : 'Não foi possível carregar a apresentação. Tente novamente.'; }
   });
 }
 participar() {
  if (!this.curso || this.curso.dona || this.curso.inscrita || !this.curso.publicado || this.ocupada || this.incerta) return;
  this.ocupada = true; this.erro = '';
  this.escrita = this.cursos.inscrever(this.curso.id).pipe(timeout(15000), finalize(() => this.ocupada = false)).subscribe({
   next: c => { this.focarAcesso = true; this.curso = c; this.feedback.sucesso('Inscrição confirmada. Você já pode acessar o curso.'); },
   error: e => { this.incerta = ![400,401,403,404,409].includes(e.status); this.erro = this.incerta
    ? 'Não foi possível confirmar a inscrição. Verifique a inscrição antes de tentar novamente.'
    : 'Inscrição indisponível. Atualize a apresentação para conferir.'; }
  });
 }
}
