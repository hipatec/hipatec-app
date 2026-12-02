import { origemLista } from '../../services/origem-lista';
import { IdentidadeAtual } from '../../services/identidade-atual';
import { timeout } from 'rxjs';
import { FeedbackService } from '../../services/feedback.service';
import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  IonAvatar,
  IonBadge,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonPopover,
  IonToolbar
} from '@ionic/angular/standalone';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { AvatarComponent } from '../avatar/avatar.component';
import { addIcons } from 'ionicons';
import {
  bookOutline,
  briefcaseOutline,
  close,
  compassOutline,
  gridOutline,
  homeOutline,
  logOutOutline,
  notificationsOutline,
  personOutline,
  schoolOutline,
  settingsOutline,
  shieldCheckmarkOutline
} from 'ionicons/icons';

@Component({
  selector: 'app-navbar',
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.scss'],
  standalone: true,
  providers: [IdentidadeAtual],
  imports: [
    CommonModule,
    AvatarComponent,
    IonAvatar,
    IonBadge,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonPopover,
    IonToolbar
  ]
})
export class NavbarComponent implements OnInit {
  readonly identidade = inject(IdentidadeAtual);
  get userROLE() { return this.identidade.role; }
  get profileName() { return this.identidade.nome; }
  get profileImage() { return this.identidade.foto; }
  public notificacoes: Array<{ tipo: string; texto: string; lida: boolean }> = [];
  
  constructor(
    public router: Router,
    private authService: AuthService,
    private feedback: FeedbackService
  ) {
    addIcons({
      bookOutline,
      briefcaseOutline,
      close,
      compassOutline,
      gridOutline,
      homeOutline,
      logOutOutline,
      notificationsOutline,
      personOutline,
      schoolOutline,
      settingsOutline,
      shieldCheckmarkOutline
    });
  }

  ngOnInit() { this.identidade.iniciar(); }

  get notificacoesNaoLidas() {
    return this.notificacoes.filter(notificacao => !notificacao.lida).length;
  }

  marcarNotificacoesComoLidas() {
    this.notificacoes = this.notificacoes.map(notificacao => ({ ...notificacao, lida: true }));
  }

  removerNotificacao(indice: number) {
    this.notificacoes = this.notificacoes.filter((_, index) => index !== indice);
  }

  limparNotificacoes() {
    this.notificacoes = [];
  }

  goToExplorar(popover: any) { popover.dismiss().then(() => this.router.navigate(['/explorar'])); }

  goToMeuAprendizado(popover: any) {
    popover.dismiss().then(() => this.router.navigate(['/aprendizado']));
  }
  goToGestao(popover: any) {
    popover.dismiss().then(() => this.router.navigate(['/gestao-mentorias']));
  }

  /** Conta de administração (ou página /admin, onde o guard só deixa administração entrar). */
  get contextoAdmin() {
    return this.userROLE === 'administradores' || this.userROLE === 'administrador' || /^\/admin(?=$|[/?#])/.test(this.router.url);
  }

  goToAdmin(popover?: any) {
    const navigate = () => this.router.navigate(['/admin']);
    if (popover) popover.dismiss().then(navigate);
    else navigate();
  }
  goToProfile(popover: any) {
    popover.dismiss().then(() => {
      this.router.navigate(['/profile']); // Coloque a rota correta do seu perfil
    });
  }
  goToMentoria(popover: any) {
    popover.dismiss().then(() => {
      this.router.navigate(['/painel']);
    });
  }
  goToHome(popover?: any) {
    if (popover) {
      popover.dismiss().then(() => this.router.navigate(['/home']));
    } else {
      this.router.navigate(['/home']);
    }
  }

  goToVagas(popover?: any) {
    const navigate = () => this.router.navigate(['/vagas']);
    if (popover) popover.dismiss().then(navigate);
    else navigate();
  }

  goToSettings(popover: any) {
    const origem = origemLista(this.router.url, '/profile');
    popover.dismiss().then(() => this.router.navigate(['/configuracoes'], { queryParams: { origem } }));
  }
  logout(popover: any) {
    popover.dismiss().then(() => {
      this.authService.logout().pipe(timeout(15000)).subscribe({
        next: () => { window.location.assign('/login'); },
        error: () => { this.feedback.erro('Encerramento não confirmado. Tente sair novamente pelo menu e confira se continua conectada.', true); }
      });
    });
  }
}
