import { IonRouterOutlet, IonicRouteStrategy, provideIonicAngular } from '@ionic/angular/standalone';
import { Component } from '@angular/core';
import { By } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { Router, RouteReuseStrategy, provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { FeedbackService } from './services/feedback.service';

@Component({ selector: 'app-test-pagina-a', standalone: true, template: 'A' }) class PaginaAPage {}
@Component({ selector: 'app-test-pagina-b', standalone: true, template: 'B' }) class PaginaBPage {}

describe('AppComponent', () => {
  it('should create the app', async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([])]
    }).compileComponents();
    
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('ACH-07: aviso temporário atravessa a navegação que o segue e some ao voltar à página em cache; persistente fica até fechar', async () => {
    await TestBed.configureTestingModule({ imports: [AppComponent],
      providers: [{provide: RouteReuseStrategy, useClass: IonicRouteStrategy}, provideIonicAngular({ animated: false }), provideRouter([{ path: 'a', component: PaginaAPage }, { path: 'b', component: PaginaBPage }])] }).compileComponents();
    const fixture = TestBed.createComponent(AppComponent); fixture.detectChanges();
    const router = TestBed.inject(Router); const feedback = TestBed.inject(FeedbackService);
    await customElements.whenDefined('ion-router-outlet');
    const outlet = (fixture.nativeElement as HTMLElement).querySelector('ion-router-outlet') as HTMLIonRouterOutletElement;
    expect(typeof outlet.commit).toBe('function');
    const angularOutlet = fixture.debugElement.query(By.directive(IonRouterOutlet)).componentInstance as IonRouterOutlet;
    async function navegar(url: string) {
      const terminou = firstValueFrom(angularOutlet.stackDidChange);
      const entrou = new Promise<void>(resolve => outlet.addEventListener('ionViewDidEnter', () => resolve(), {once:true, capture:true}));
      await router.navigateByUrl(url); fixture.detectChanges(); await entrou; await terminou; fixture.detectChanges();
    }
    const textos = () => { fixture.detectChanges(); return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('app-feedback-host .aviso')).map(e => e.textContent ?? ''); };
    await navegar('/a');
    const primeira = outlet.querySelector('app-test-pagina-a');
    expect(primeira).not.toBeNull();
    feedback.sucesso('Publicação excluída.'); const importante = feedback.erro('Sem confirmação do servidor.', true);
    await navegar('/b');
    expect(textos().join(' ')).withContext('resultado da ação acompanha a navegação intencional').toContain('Publicação excluída.');
    await navegar('/a');
    expect(textos().join(' ')).withContext('voltar à página não mostra aviso antigo').not.toContain('Publicação excluída.');
    expect(textos().join(' ')).withContext('persistente não some sem leitura').toContain('Sem confirmação do servidor.');
    await navegar('/b'); await navegar('/a');
    expect(outlet.querySelector('app-test-pagina-a')).toBe(primeira);
    expect(feedback.avisos().length).withContext('nada é reemitido por voltar').toBe(1);
    feedback.fechar(importante); expect(textos().length).toBe(0);
    fixture.destroy();
  });
});
