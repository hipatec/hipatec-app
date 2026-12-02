import { TituloPaginaService } from '../../services/titulo-pagina.service';
import { inject as injectOrigem } from '@angular/core';
import { Router as RouterOrigem } from '@angular/router';
import { origemLista, rotuloOrigem } from '../../services/origem-lista';
import { Component, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { Subscription, timeout, finalize } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { MentoriasService, Mentoria, LIMITES_MEET, LINK_MEET } from '../../services/mentorias.service';
import { FeedbackNoticeComponent } from '../../components/feedback-notice/feedback-notice.component';
import { linkAulaSeguro } from '../../services/conteudo-aula';
@Component({ selector: 'app-mentoria-conteudo', standalone: true,
 imports: [CommonModule, RouterLink, IonicModule, FeedbackNoticeComponent],
 template: `<ion-content><main class="apresentacao-shell">
 <a class="back-link" [routerLink]="destinoOrigem">{{ rotuloRetorno }}</a> · <a [routerLink]="['/explorar/mentorias', id]" [queryParams]="{origem}">Ver apresentação</a>
 <p *ngIf="carregando" role="status">Carregando mentoria…</p>
 <app-feedback-notice [mensagem]="erro" [erro]="true" />
 <button *ngIf="erro && !acessoNegado" class="hipatec-btn-secondary" (click)="carregar()">Tentar novamente</button>
 <ng-container *ngIf="mentoria as m"><header><h1>{{ m.titulo }}</h1></header>
 <p>{{ m.encontro ? (m.encontro | date:'dd/MM/yyyy HH:mm') + ' (horário de Brasília)' : 'Encontro com data a definir' }}</p>
 <ng-container *ngIf="m.estado === 'ABERTA'; else encerrada">
 <ng-container *ngIf="seguro(m.linkEncontro ?? null) as link; else semLink">
 <a class="hipatec-btn-primary" [href]="link" target="_blank" rel="noopener noreferrer">{{ ehMeet(link) ? 'Entrar no Google Meet (abre em nova aba)' : 'Abrir link do encontro (abre em nova aba)' }}</a>
 <p *ngIf="ehMeet(link); else legado">Você entra com a sua conta Google; a Hipatec não registra presença. {{ limitesMeet }}</p>
 <ng-template #legado><p>Link externo informado pela mentora antes da padronização no Google Meet. A Hipatec não registra presença.</p></ng-template>
 </ng-container>
 <ng-template #semLink><p>{{ m.formato === 'Presencial' ? 'Encontro presencial. O local ainda não é cadastrado na Hipatec; confirme com a mentora.' : 'A mentora ainda não informou o link do Google Meet.' }}</p></ng-template>
 </ng-container>
 <ng-template #encerrada><p>Mentoria encerrada.</p><p *ngIf="!seguro(m.linkGravacao ?? null)">A mentora não disponibilizou gravação.</p></ng-template>
 <p *ngIf="seguro(m.linkGravacao ?? null) as link"><a [href]="link" target="_blank" rel="noopener noreferrer">Ver gravação disponibilizada pela mentora (abre em nova aba)</a></p>
 <p><a routerLink="/painel">Ver participação e cancelamento no painel</a></p>
 </ng-container></main></ion-content>`, styleUrls: ['../curso-apresentacao/curso-apresentacao.page.scss'] })
export class MentoriaConteudoPage implements OnDestroy {
 private tituloPagina = injectOrigem(TituloPaginaService);
 private routerOrigem = injectOrigem(RouterOrigem);
 get destinoOrigem() { return this.routerOrigem.parseUrl(this.origem); }
 get origem() { return origemLista(this.route.snapshot.queryParamMap?.get('origem'), '/painel'); }
 get rotuloRetorno() { return rotuloOrigem(this.origem); }

 readonly limitesMeet = LIMITES_MEET;
 ehMeet(link: string) { return LINK_MEET.test(link); }
 acessoNegado = false;
 mentoria?: Mentoria; erro = ''; carregando = false; seguro = linkAulaSeguro;
 private leitura?: Subscription; private sessao: Subscription;
 get id() { return Number(this.route.snapshot.paramMap.get('id')); }
 constructor(private service: MentoriasService, private route: ActivatedRoute, auth: AuthService) {
  let identidade: string | null = null;
  this.sessao = auth.sessaoAtual$.subscribe(s => { const proxima = s ? s.role + ':' + s.id : null; if (proxima !== identidade || !s) this.limpar(); identidade = proxima; });
 }
 private limpar() { this.leitura?.unsubscribe(); this.mentoria = undefined; }
 ionViewWillEnter() { this.carregar(); }
 ionViewWillLeave() { this.limpar(); }
 ngOnDestroy() { this.limpar(); this.sessao.unsubscribe(); }
 carregar() {
  const titulo = this.tituloPagina.carregar(this.route);
  this.limpar(); this.erro = ''; this.acessoNegado = false; this.carregando = true;
  this.leitura = this.service.conteudo(this.id).pipe(timeout(15000), finalize(() => this.carregando = false)).subscribe({
   next: m => { titulo(m.titulo); this.mentoria = m; },
   error: e => { titulo(); this.limpar(); this.acessoNegado = [401,403].includes(e.status); this.erro = [401,403].includes(e.status) ? 'Acesso indisponível. Entre na sua conta e confira se sua inscrição está ativa.' : 'Não foi possível abrir a mentoria. Tente novamente.'; }
  });
 }
}
