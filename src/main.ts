import { TituloPaginaService } from './app/services/titulo-pagina.service';
import { bootstrapApplication } from '@angular/platform-browser';
import { TitleStrategy, RouteReuseStrategy, provideRouter, withPreloading, withRouterConfig, PreloadAllModules } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular/standalone';
import { provideHttpClient, withInterceptors } from '@angular/common/http'; // ------------ isso aqui

import { sessionInterceptor } from './app/services/session.interceptor';
import { routes } from './app/app.routes';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, {
  providers: [
    { provide: TitleStrategy, useExisting: TituloPaginaService },
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideIonicAngular(),
    // Cancelar Voltar deve restaurar a posição no histórico, sem substituir a página anterior.
    provideRouter(routes, withPreloading(PreloadAllModules), withRouterConfig({ canceledNavigationResolution: 'computed' })),
    provideHttpClient(withInterceptors([sessionInterceptor])), // --------- e isso aqui
  ],
});
