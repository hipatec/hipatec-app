import { fakeAsync, tick, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { ConfiguracoesPage } from './configuracoes.page';

const API = 'http://localhost:8080/';
describe('Configurações: identidade privada', () => {
  let http: HttpTestingController;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ConfiguracoesPage, IonicModule.forRoot()],
      providers: [provideIonicAngular(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); sessionStorage.clear(); });
  function abrir(dataNascimento: string | null = '1990-05-17') {
    const fixture = TestBed.createComponent(ConfiguracoesPage);
    fixture.componentInstance.ionViewWillEnter();
    http.expectOne(API + 'auth/session').flush({ role: 'mentoras', id: 1 });
    http.expectOne(API + 'perfil/mentoras/1').flush({ id: 7, nome: 'Mentora', usuario: 'm', email: 'm@example.test', dataNascimento });
    fixture.detectChanges(); return fixture;
  }
  it('BR14/BR13 exclusão secundária, retorno e ações medidos; olhos distinguem os campos', async () => {
    const f = abrir(); await f.whenStable(); f.detectChanges();
    await f.nativeElement.querySelector('ion-content').getScrollElement();
    const el = f.nativeElement as HTMLElement;
    const excluir = el.querySelector<HTMLButtonElement>('.exclusao-button')!;
    expect(excluir.classList.contains('hipatec-btn-danger')).toBeFalse();
    expect(excluir.getAttribute('aria-haspopup')).toBe('dialog');
    expect(el.querySelector('.danger-zone input')).toBeNull();
    expect(excluir.getBoundingClientRect().width).toBeLessThan(el.querySelector('.danger-zone')!.getBoundingClientRect().width);
    expect(parseFloat(getComputedStyle(el.querySelector('.danger-zone h2')!).fontSize)).toBeLessThan(parseFloat(getComputedStyle(el.querySelector('#senha-title')!).fontSize));
    expect(getComputedStyle(el.querySelector('.danger-zone h2')!).color).toBe(getComputedStyle(excluir).color);
    const olhos = Array.from(el.querySelectorAll<HTMLButtonElement>('app-password-field button'));
    expect(new Set(olhos.map(b => b.getAttribute('aria-label'))).size).toBe(3);
    expect(olhos[0].getAttribute('aria-label')).toContain('senha atual');
    olhos[0].click(); f.detectChanges(); expect(olhos[0].getAttribute('aria-label')).toContain('Ocultar');
    for (const target of Array.from(el.querySelectorAll<HTMLElement>('.back-link, .form-actions button, .exclusao-button, app-password-field button'))) {
      expect(target.getBoundingClientRect().height).withContext(target.outerHTML).toBeGreaterThanOrEqual(44);
      expect(target.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
    }
  });


  it('nomeia as três regiões, preserva ordem e associa encerramento da sessão à ação', async () => {
    const f = abrir(null); await f.whenStable(); f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(Array.from(el.querySelectorAll('h2')).map(h => h.textContent?.trim())).toEqual(['Dados pessoais', 'Segurança', 'Excluir conta']);
    expect(el.querySelector('.personal-section')?.getAttribute('aria-labelledby')).toBe('personal-title');
    expect(el.querySelector('.senha-section')?.getAttribute('aria-labelledby')).toBe('senha-title');
    expect(el.querySelector('.danger-zone')?.getAttribute('aria-labelledby')).toBe('exclusao-title');
    const action = el.querySelector('.senha-section button[type=submit]')!;
    expect(action.getAttribute('aria-describedby')).toBe('senha-sessao');
    expect(action.previousElementSibling?.textContent).toContain('sessão será encerrada');
    expect(el.querySelector('#dataNascimento')).toBeNull();
    expect(el.querySelectorAll('form')).toHaveSize(2);
    expect(el.querySelector('.form-card')).toBeNull();
    http.expectNone(r => r.method !== 'GET');
  });

  it('B/C validação obrigatória específica por campo em português',async()=>{
    const f=abrir();await f.whenStable();f.detectChanges();
    for(const key of ['atual','nova','confirmacao']) f.nativeElement.querySelector('#senha-'+key).dispatchEvent(new Event('blur'));
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Informe a senha atual.');expect(f.nativeElement.textContent).toContain('Informe a nova senha.');expect(f.nativeElement.textContent).toContain('Confirme a nova senha.');
    http.expectNone(r=>r.method==='PUT');
  });
  it('I04 usa H oficial acessível acima do título funcional sem eyebrow textual', () => {
    const f = abrir();
    const heading = f.nativeElement.querySelector('.form-heading') as HTMLElement;
    const logo = heading.querySelector('img');
    expect(heading.querySelector('.eyebrow')).toBeNull();
    expect(logo?.getAttribute('src')).toBe('assets/logo_roxo.png');
    expect(logo?.getAttribute('alt')).toBe('Hipatec');
    expect(logo?.getAttribute('width')).toBe('32');
    expect(logo?.getAttribute('height')).toBe('32');
    expect(logo?.getAttribute('aria-hidden')).not.toBe('true');
    expect(logo?.tabIndex).toBe(-1);
    expect(heading.querySelector('h1')?.textContent).toBe(f.componentInstance.config.title);
    expect(heading.querySelector('p')?.textContent).toBe(f.componentInstance.config.subtitle);
    expect(heading.firstElementChild).toBe(logo);
  });
  it('salvar dados nunca transporta senha mesmo injetada no rascunho', () => {
    const f = abrir(); const p = f.componentInstance;
    p.form['novaSenha'] = p.form['confirmarSenha'] = 'TesteNova123!'; p.save();
    const req = http.expectOne(API + 'perfil/mentoras/1');
    expect(req.request.method).toBe('PUT'); expect(req.request.body.has('novaSenha')).toBeFalse();
    req.flush(null, { status: 400, statusText: 'Test' });
  });
  it('usa dois formulários independentes e nascimento readonly fora do payload', () => {
    const f = abrir(); const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('form').length).toBe(2);
    const birth = el.querySelector<HTMLInputElement>('#dataNascimento');
    expect(birth?.readOnly).toBeTrue(); expect(birth?.value).toBe('1990-05-17');
    expect(el.querySelector('form')?.querySelector('input[type=password]')).toBeNull();
  });
  it('legado sem nascimento continua vazio', () => {
    const f = abrir(null);
    expect(f.nativeElement.querySelector('#dataNascimento')).toBeNull();
    expect(f.nativeElement.querySelector('#nascimento-ajuda')).toBeNull();
  });
  it('senha não salva rascunho pessoal e só encerra após confirmação', () => {
    const f = abrir(); const p = f.componentInstance;
    const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    p.form['nome'] = 'Rascunho';
    p.senha = { atual: 'Atual123!', nova: 'NovaSenha123!', confirmacao: 'NovaSenha123!' };
    p.alterarSenha(); p.alterarSenha();
    const req = http.expectOne(API + 'perfil/mentoras/1');
    expect(req.request.method).toBe('POST');
    expect(Object.keys(req.request.body).sort()).toEqual(['confirmacao', 'novaSenha', 'senhaAtual']);
    http.expectNone(API + 'auth/logout'); expect(p.saved).toBeFalse();
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(p.form['nome']).toBe('Rascunho'); expect(navegar).not.toHaveBeenCalled();
    http.expectOne(API + 'auth/logout').flush(null);
    expect(navegar).toHaveBeenCalledOnceWith('/login');
  });
  it('mismatch e limites UTF8 bloqueiam request', () => {
    const p = abrir().componentInstance;
    for (const [atual, nova, confirmacao] of [['', 'Nova123!', 'Nova123!'], ['Atual123!', 'Nova123!', 'outra'],
      ['Atual123!', 'curta', 'curta'], ['Atual123!', 'é'.repeat(37), 'é'.repeat(37)], ['a'.repeat(73), 'Nova123!', 'Nova123!']]) {
      p.senha = { atual, nova, confirmacao }; p.alterarSenha(); expect(p.senhaErro).not.toBe('');
      expect(p.senhaErro).not.toContain('bytes');
      http.expectNone(r => r.method === 'POST');
      http.expectNone(API + 'perfil/mentoras/1');
    }
  });
  for (const status of [0, 200, 408, 409, 503]) {
    it(`resultado incerto ${status} impede reenvio e não encerra sessão`, () => {
      const p = abrir().componentInstance;
      p.senha = { atual: 'Atual123!', nova: 'Nova123!', confirmacao: 'Nova123!' }; p.alterarSenha();
      http.expectOne(API + 'perfil/mentoras/1').flush(null, { status, statusText: 'Test' });
      expect(p.senhaIncerta).toBeTrue(); p.alterarSenha(); p.save();
      http.expectNone(API + 'perfil/mentoras/1'); http.expectNone(API + 'auth/logout'); expect(p.saved).toBeFalse();
      expect(abrir().componentInstance.senhaIncerta).toBeTrue();
    });
  }
  it('timeout não reenvia nem anuncia sucesso; sair limpa senhas', fakeAsync(() => {
    const p = abrir().componentInstance;
    p.senha = { atual: 'Atual123!', nova: 'Nova123!', confirmacao: 'Nova123!' }; p.alterarSenha();
    http.expectOne(API + 'perfil/mentoras/1'); tick(30001);
    expect(p.senhaEnviando).toBeFalse(); expect(p.senhaIncerta).toBeTrue(); p.alterarSenha();
    http.expectNone(API + 'auth/logout'); http.expectNone(API + 'perfil/mentoras/1');
    p.ionViewWillLeave(); expect(p.senha.nova).toBe('');
  }));
  it('saída durante envio fica incerta e reentrada não libera repetição', () => {
    const p = abrir().componentInstance;
    p.senha = { atual: 'Atual123!', nova: 'Nova123!', confirmacao: 'Nova123!' }; p.alterarSenha();
    const req = http.expectOne(API + 'perfil/mentoras/1'); p.ionViewWillLeave(); expect(req.cancelled).toBeTrue();
    expect(abrir().componentInstance.senhaIncerta).toBeTrue();
  });
  it('403 informa erro sem sucesso nem logout e permite corrigir', () => {
    const p = abrir().componentInstance;
    p.senha = { atual: 'Errada123!', nova: 'Nova123!', confirmacao: 'Nova123!' }; p.alterarSenha();
    http.expectOne(API + 'perfil/mentoras/1').flush(null, { status: 403, statusText: 'Forbidden' });
    expect(p.senhaIncerta).toBeFalse(); expect(p.senhaErro).toContain('autorizar'); expect(p.senha.atual).toBe('');
    http.expectNone(API + 'auth/logout'); expect(sessionStorage.getItem('hipatec-password-pending')).toBeNull();
  });
  it('componente existente mostra/oculta e saída esconde os campos', async () => {
    const f = abrir(); await f.whenStable(); f.detectChanges();
    const inputs = f.nativeElement.querySelectorAll('app-password-field input');
    expect(inputs.length).toBe(3);
    const toggle = f.nativeElement.querySelector('app-password-field button') as HTMLButtonElement;
    toggle.click(); f.detectChanges(); expect(inputs[0].type).toBe('text');
    f.componentInstance.ionViewWillLeave(); f.detectChanges(); expect(inputs[0].type).toBe('password');
  });

  it('submit DOM de dados funciona sem senha; submit de senha não grava nome', async () => {
    const f = abrir(); const p = f.componentInstance; await f.whenStable(); f.detectChanges();
    const forms = f.nativeElement.querySelectorAll('form') as NodeListOf<HTMLFormElement>;
    const salvar = forms[0].querySelector('button[type=submit]') as HTMLButtonElement;
    expect(salvar.disabled).toBeFalse();
    forms[0].dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const req = http.expectOne(API + 'perfil/mentoras/1'); expect(req.request.method).toBe('PUT');
    expect(req.request.body.has('dataNascimento')).toBeFalse(); expect(req.request.body.has('novaSenha')).toBeFalse();
    req.flush({ id: 7, nome: 'Mentora', usuario: 'm', email: 'm@example.test', dataNascimento: '1990-05-17' });
    p.form['nome'] = ''; p.senha = { atual: 'Atual123!', nova: 'Nova123!', confirmacao: 'Nova123!' };
    f.detectChanges(); await f.whenStable(); f.detectChanges();
    expect((forms[1].querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBeFalse();
    forms[1].dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const senha = http.expectOne(API + 'perfil/mentoras/1'); expect(senha.request.method).toBe('POST');
    expect(senha.request.body.nome).toBeUndefined(); senha.flush(null, { status: 403, statusText: 'Forbidden' });
    expect(p.form['nome']).toBe('');
  });

});
