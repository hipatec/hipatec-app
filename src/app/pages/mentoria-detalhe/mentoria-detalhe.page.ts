import { situacaoVagasMentoria } from '../../services/mentoria-apresentacao';
import { TituloPaginaService } from '../../services/titulo-pagina.service';
import { CapaImagemComponent } from '../../components/capa-conteudo/capa-imagem.component';
import { inject as injectOrigem } from '@angular/core';
import { Router as RouterOrigem } from '@angular/router';
import { origemLista, rotuloOrigem } from '../../services/origem-lista';
import { Component, ElementRef, ViewChild, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { forkJoin, Subscription, timeout, finalize, catchError, of } from 'rxjs';
import { PerfilService } from '../../services/perfil.service';
import { AuthService } from '../../services/auth.service';
import { MentoriasService, Mentoria } from '../../services/mentorias.service';
import { FeedbackNoticeComponent } from '../../components/feedback-notice/feedback-notice.component';

@Component({ selector: 'app-mentoria-detalhe', standalone: true,
  imports: [CapaImagemComponent, CommonModule, RouterLink, IonicModule, FeedbackNoticeComponent],
  templateUrl: './mentoria-detalhe.page.html', styleUrls: ['./mentoria-detalhe.page.scss'] })
export class MentoriaDetalhePage implements OnDestroy {
 private tituloPagina = injectOrigem(TituloPaginaService);
 private routerOrigem = injectOrigem(RouterOrigem);
 get destinoOrigem() { return this.routerOrigem.parseUrl(this.origem); }
 get origem() { return origemLista(this.route.snapshot.queryParamMap?.get('origem'), '/explorar'); }
 get rotuloRetorno() { return rotuloOrigem(this.origem); }

  mentoria?: Mentoria; mentora = 'Mentora';
 private focarAcesso = false;
 @ViewChild('acessar') set acessar(elemento: ElementRef<HTMLAnchorElement> | undefined) {
  if (elemento && this.focarAcesso) setTimeout(() => {
   if (this.focarAcesso && elemento.nativeElement.isConnected) { elemento.nativeElement.focus(); this.focarAcesso = false; }
  });
 }
  private escrita?: Subscription;
  carregando = false; ocupada = false; incerta = false; erro = ''; aprendiz = false;
  private leitura?: Subscription;
  constructor(private service: MentoriasService, private auth: AuthService, private route: ActivatedRoute, private perfis: PerfilService) {}
  ionViewWillEnter() { this.carregar(); }
  ionViewWillLeave() { this.focarAcesso = false; this.leitura?.unsubscribe(); this.escrita?.unsubscribe(); this.mentoria = undefined; }
  ngOnDestroy() { this.ionViewWillLeave(); }
  get disponivel() {
    const m = this.mentoria;
    return !!m && this.aprendiz && !m.minha && !m.participacao && m.estado === 'ABERTA'
      && (m.participantes ?? 0) < (m.capacidade ?? 0);
  }
  get situacaoInscricao() { return this.mentoria ? situacaoVagasMentoria(this.mentoria) : ''; }
  get motivoIndisponivel() {
    if (!this.aprendiz) return 'Seu perfil não permite inscrição nesta mentoria.';
    if (this.mentoria?.estado === 'ENCERRADA') return 'Esta mentoria foi encerrada e não recebe inscrições.';
    if (this.mentoria?.estado !== 'ABERTA') return 'A situação desta mentoria não permite confirmar a disponibilidade de inscrições.';
    if (this.mentoria?.capacidade === 0) return 'A capacidade desta mentoria está definida como zero. As inscrições estão fechadas.';
    if (this.mentoria?.capacidade == null) return 'A capacidade não foi informada. Não é possível se inscrever.';
    return 'Todas as vagas desta mentoria estão ocupadas.';
  }
  carregar() {
    if (this.ocupada) return;
    const titulo = this.tituloPagina.carregar(this.route);
    this.leitura?.unsubscribe(); this.carregando = true; this.erro = ''; this.mentoria = undefined;
    this.leitura = forkJoin({ mentoria: this.service.apresentacao(Number(this.route.snapshot.paramMap.get('id'))), sessao: this.auth.sessao(), perfis: this.perfis.getPerfis().pipe(timeout(15000), catchError(() => of([]))) })
      .pipe(timeout(15000), finalize(() => this.carregando = false)).subscribe({
        next: ({ mentoria, sessao, perfis }) => { titulo(mentoria.titulo); this.mentora = perfis.find(p => p.id_mentora === mentoria.idMentora)?.usuario || 'Mentora'; this.mentoria = mentoria; this.aprendiz = ['estudantes', 'mentoras'].includes(sessao.role); this.incerta = false; },
        error: e => { titulo(); this.erro = this.incerta ? 'Ainda não foi possível conferir a inscrição. Verifique novamente antes de tentar se inscrever.'
          : e.status === 404 ? 'Esta mentoria está indisponível.' : 'Não foi possível carregar a mentoria. Tente novamente.'; }
      });
  }
  participar() {
    if (!this.disponivel || this.ocupada || this.carregando || this.incerta) return;
    this.ocupada = true; this.erro = '';
    this.escrita = this.service.participar(this.mentoria!.id!, 'ATIVA').pipe(timeout(15000), finalize(() => this.ocupada = false)).subscribe({
      next: m => { this.focarAcesso = true; this.mentoria = m; this.incerta = false; },
      error: e => {
        this.incerta = ![400, 401, 403, 404, 409].includes(e.status);
        this.erro = this.incerta ? 'Não foi possível confirmar a inscrição. Ela pode ter sido registrada. Verifique a inscrição antes de tentar novamente.'
          : e.status === 409 || e.status === 404 ? 'Inscrição indisponível. Atualize a mentoria para conferir vagas e situação.'
          : e.status === 401 || e.status === 403 ? 'Sua sessão não permite esta inscrição. Entre novamente e confira a mentoria.'
          : 'Não foi possível realizar a inscrição. Atualize a mentoria para conferir.';
      }
    });
  }
}
