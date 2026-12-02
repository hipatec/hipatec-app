import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { of } from 'rxjs';
import { AuthService } from './services/auth.service';
import { LoginPage } from './pages/login/login.page';
import { CadastroPage } from './pages/cadastro/cadastro.page';
import { ForgotPasswordPage } from './pages/forgot-password/forgot-password.page';
import { CursoApresentacaoPage } from './pages/curso-apresentacao/curso-apresentacao.page';
import { MentoriaDetalhePage } from './pages/mentoria-detalhe/mentoria-detalhe.page';
import { MentoriaConteudoPage } from './pages/mentoria-conteudo/mentoria-conteudo.page';
import { WorkspaceFormPage } from './pages/workspace-form/workspace-form.page';
import { PostDetailPage } from './pages/post-detail/post-detail.page';

// DOM real em Karma isolado; não equivale ao QA da prévia nas três larguras.
describe('BR13 consumidores de retorno e autenticação', () => {
  const casos: { componente: Type<unknown>; seletor: string }[] = [
    { componente: LoginPage, seletor: '.footer-link' },
    { componente: CadastroPage, seletor: '.footer-link' },
    { componente: ForgotPasswordPage, seletor: '.footer-link' },
    { componente: CursoApresentacaoPage, seletor: '.back-link' },
    { componente: MentoriaDetalhePage, seletor: '.back-link' },
    { componente: MentoriaConteudoPage, seletor: '.back-link' },
    { componente: WorkspaceFormPage, seletor: '.back-link, .form-actions button' },
    { componente: PostDetailPage, seletor: '.back-link' }
  ];
  for (const caso of casos) it(caso.componente.name + ': área real >=44px e foco preservado', async () => {
    await TestBed.configureTestingModule({ imports: [caso.componente], providers: [
      provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideIonicAngular({ animated: false }),
      { provide: AuthService, useValue: { sessao: () => of({ id: 1, role: 'estudantes' }), sessaoAtual$: of({ id: 1, role: 'estudantes' }) } }
    ] }).compileComponents();
    const f = TestBed.createComponent(caso.componente);
    if (f.componentInstance instanceof PostDetailPage) spyOn(f.componentInstance, 'ngOnInit');
    f.detectChanges();
    for (const req of TestBed.inject(HttpTestingController).match(() => true)) req.flush([]);
    await f.whenStable(); f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    for (const content of Array.from(el.querySelectorAll('ion-content'))) await content.getScrollElement();
    const targets = Array.from(el.querySelectorAll<HTMLElement>(caso.seletor));
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) {
      expect(target.getBoundingClientRect().height).withContext(target.outerHTML).toBeGreaterThanOrEqual(44);
      expect(target.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
      if (!(target instanceof HTMLButtonElement && target.disabled)) {
        target.focus(); expect(document.activeElement).toBe(target);
      }
    }
  });
});
