import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { NavbarComponent } from './components/navbar/navbar.component';
import { FeedbackHostComponent } from './components/feedback-notice/feedback-host.component';
import { FeedbackService } from './services/feedback.service';
import { AccessCheckService } from './services/access-check.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  imports: [CommonModule, IonApp, IonRouterOutlet, NavbarComponent, FeedbackHostComponent],
})
export class AppComponent implements OnInit {
  showNavbar = false;
  readonly consultandoAcesso = inject(AccessCheckService).consultando;

  private readonly appRoutes = ['/home', '/painel', '/mentorias', '/aprendizado', '/explorar', '/gestao-mentorias', '/vagas', '/profile', '/admin'];

  constructor(private router: Router, private feedback: FeedbackService) {}

  ngOnInit() {
    this.updateNavbarVisibility(this.router.url);
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(event => { this.updateNavbarVisibility(event.urlAfterRedirects); this.feedback.navegou(); });
  }

  private updateNavbarVisibility(url: string) {
    const path = url.split('?')[0].split('#')[0];
    this.showNavbar = this.appRoutes.some(route => path === route || path.startsWith(`${route}/`));
  }
}
