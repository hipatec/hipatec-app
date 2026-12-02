import { fakeAsync, tick, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { ContaRestritaPage } from './conta-restrita.page';

describe('Tela restrita de exclusão própria', () => {
  let auth: any; let page: ContaRestritaPage; let destino: jasmine.Spy;
  beforeEach(() => {
    auth = jasmine.createSpyObj('AuthService', ['estadoRestrito', 'excluirContaRestrita', 'logout', 'limparEstado']);
    page = new ContaRestritaPage(auth); destino = spyOn<any>(page, 'sairDaPagina');
  });
  afterEach(() => page.ngOnDestroy());
  for (const situacao of ['PENDENTE', 'RECUSADA', 'REVOGADA'] as const) {
    it('explica '+situacao+' e exige senha e EXCLUIR', () => {
      auth.estadoRestrito.and.returnValue(of({ escopo: 'EXCLUSAO_RESTRITA', situacao, expiraEm: new Date(Date.now()+300000).toISOString() }));
      page.ionViewWillEnter(); expect(page.mensagens[situacao]).toBeTruthy();
      page.excluir(); expect(auth.excluirContaRestrita).not.toHaveBeenCalled();
      page.senha = 'atual'; page.confirmacao = 'excluir'; page.excluir(); expect(auth.excluirContaRestrita).not.toHaveBeenCalled();
    });
  }
  function pronta() { page.estado = { escopo: 'EXCLUSAO_RESTRITA', situacao: 'PENDENTE', expiraEm: '' }; page.senha = 'atual'; page.confirmacao = 'EXCLUIR'; }
  it('deduplica envio e só confirma depois do 204', () => {
    pronta(); const pedido = new Subject<void>(); auth.excluirContaRestrita.and.returnValue(pedido);
    page.excluir(); page.excluir(); expect(auth.excluirContaRestrita).toHaveBeenCalledTimes(1); expect(destino).not.toHaveBeenCalled();
    pedido.next(); expect(destino).toHaveBeenCalledWith('/login?conta=excluida'); expect(page.senha).toBe('');
  });
  it('resultado incerto não afirma exclusão e limpa senha', () => {
    pronta(); auth.excluirContaRestrita.and.returnValue(throwError(() => ({ status: 0 })));
    page.excluir(); expect(page.erro).toContain('Não é possível confirmar'); expect(destino).not.toHaveBeenCalled(); expect(page.senha).toBe('');
  });
  it('relógio cliente adiantado não invalida sessão aceita pelo servidor', fakeAsync(() => {
    auth.estadoRestrito.and.returnValue(of({ escopo: 'EXCLUSAO_RESTRITA', situacao: 'PENDENTE', expiraEm: new Date(0).toISOString() }));
    page.ionViewWillEnter(); tick(300001);
    expect(page.estado).toBeDefined(); expect(auth.limparEstado).not.toHaveBeenCalled();
    page.senha = 'atual'; page.confirmacao = 'EXCLUIR';
    auth.excluirContaRestrita.and.returnValue(throwError(() => ({ status: 401 })));
    page.excluir(); expect(page.estado).toBeUndefined(); expect(page.senha).toBe('');
    expect(auth.limparEstado).toHaveBeenCalled();
  }));
  it('sair aguarda logout e falha permite tentar novamente', () => {
    auth.logout.and.returnValue(throwError(() => ({ status: 503 }))); page.sair(); expect(destino).not.toHaveBeenCalled(); expect(page.enviando).toBeFalse();
    auth.logout.and.returnValue(of(undefined)); page.sair(); expect(destino).toHaveBeenCalledWith('/login');
  });
});

describe('Conta restrita com renderização real', () => {
  for (const acao of ['leave', 'expirar']) it('descarta foco pendente ao ' + acao, async () => {
    const auth = jasmine.createSpyObj('AuthService', ['estadoRestrito', 'limparEstado']);
    auth.estadoRestrito.and.returnValue(throwError(() => ({status: 401})));
    await TestBed.configureTestingModule({ imports: [ContaRestritaPage], providers: [{provide: AuthService, useValue: auth}] }).compileComponents();
    const f = TestBed.createComponent(ContaRestritaPage), p = f.componentInstance;
    const estado = { escopo: 'EXCLUSAO_RESTRITA' as const, situacao: 'PENDENTE' as const, expiraEm: '' };
    p.estado = estado; p.carregando = false; f.detectChanges(); await f.whenStable();
    const sair = Array.from((f.nativeElement as HTMLElement).querySelectorAll('button')).find(b => b.textContent === 'Sair')!;
    sair.focus(); p.abrir();
    if (acao === 'leave') p.ionViewWillLeave(); else p.ionViewWillEnter();
    f.detectChanges(); await f.whenStable();
    expect(document.activeElement).toBe(sair);
    p.estado = estado; f.detectChanges(); await f.whenStable();
    expect(document.activeElement).toBe(sair);
    f.destroy();
  });

  it('host Ionic flex com confirmação aberta mantém topo e fundo até o fim', async () => {
    const auth = jasmine.createSpyObj('AuthService', ['excluirContaRestrita']);
    await TestBed.configureTestingModule({ imports: [ContaRestritaPage], providers: [{ provide: AuthService, useValue: auth }] }).compileComponents();
    const fixture = TestBed.createComponent(ContaRestritaPage);
    const page = fixture.componentInstance;
    page.estado = { escopo: 'EXCLUSAO_RESTRITA', situacao: 'PENDENTE', expiraEm: '' };
    page.carregando = false;
    fixture.detectChanges(); await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    el.classList.add('ion-page');
    el.style.cssText = 'position:fixed;top:0;left:0;width:390px;height:450px';
    page.abrir(); fixture.detectChanges(); await fixture.whenStable();
    expect(['flex-end','flow-end']).toContain(getComputedStyle(el.querySelector('form .actions')!).justifyContent);
    el.scrollTop = 0;
    const title = el.querySelector<HTMLElement>('h1')!;
    const logo = el.querySelector<HTMLElement>('.restricted-logo')!;
    expect(getComputedStyle(el).display).toBe('flex');
    expect(title.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
    expect(el.querySelector('button[type=submit]')!.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    logo.scrollIntoView({ block: 'end' });
    expect(el.scrollTop).toBeGreaterThan(0);
    expect(logo.getBoundingClientRect().bottom).toBeLessThanOrEqual(el.getBoundingClientRect().bottom + 1);
    expect(el.querySelector('.restricted-shell')!.getBoundingClientRect().bottom).toBeGreaterThanOrEqual(el.querySelector('main')!.getBoundingClientRect().bottom);
    title.scrollIntoView({ block: 'start' });
    expect(title.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
    expect(auth.excluirContaRestrita).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('abertura/cancelamento movem foco; labels, trava de envio e alerta estão no DOM', async () => {
    const pedido = new Subject<void>();
    const auth = jasmine.createSpyObj('AuthService', ['excluirContaRestrita']);
    auth.excluirContaRestrita.and.returnValue(pedido);
    await TestBed.configureTestingModule({ imports: [ContaRestritaPage], providers: [{provide: AuthService, useValue: auth}] }).compileComponents();
    const fixture = TestBed.createComponent(ContaRestritaPage);
    const page = fixture.componentInstance;
    page.estado = { escopo: 'EXCLUSAO_RESTRITA', situacao: 'PENDENTE', expiraEm: '' };
    page.carregando = false;
    fixture.detectChanges(); await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const abrir = () => Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Excluir minha conta')!;
    const actions = el.querySelector('.actions')!;
    expect(actions.querySelector('button')?.textContent).toBe('Sair');
    expect(getComputedStyle(actions).justifyContent).toBe('normal');
    expect(actions.querySelector('button')?.classList.contains('hipatec-btn-primary')).toBeTrue();
    expect(abrir().classList.contains('hipatec-btn-secondary')).toBeTrue();
    expect(el.querySelector('.restricted-logo')?.getAttribute('alt')).toBe('Hipatec');
    expect(el.querySelector('main')?.firstElementChild?.tagName).toBe('H1');
    abrir().focus(); abrir().click(); fixture.detectChanges(); await fixture.whenStable();
    const senha = el.querySelector<HTMLInputElement>('#senha-restrita')!;
    expect(document.activeElement).toBe(senha);
    expect(senha.labels?.[0].textContent).toBe('Senha atual');
    expect(el.querySelector<HTMLInputElement>('#confirmacao-restrita')!.labels?.[0].textContent).toContain('EXCLUIR');
    const cancelar = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Cancelar')!;
    expect(cancelar.classList.contains('hipatec-btn-secondary')).toBeTrue();
    expect(el.querySelector('button[type=submit]')?.classList.contains('hipatec-btn-danger')).toBeTrue();
    expect(el.querySelector('app-password-field button')?.getAttribute('aria-label')).toBe('Mostrar senha atual');
    cancelar.focus(); cancelar.click(); fixture.detectChanges(); await fixture.whenStable();
    expect(document.activeElement).toBe(abrir());
    abrir().click(); fixture.detectChanges(); await fixture.whenStable();
    page.senha = 'atual'; page.confirmacao = 'EXCLUIR'; page.excluir(); fixture.detectChanges(); await fixture.whenStable();
    for (const control of Array.from(el.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button')).filter(c => c.id !== '')) expect(control.disabled).toBeTrue();
    expect(cancelar.isConnected).toBeFalse();
    expect(Array.from(el.querySelectorAll('button')).filter(b => b.textContent?.match(/Cancelar|Aguarde|Sair/)).every(b => b.disabled)).toBeTrue();
    const confirmar = el.querySelector<HTMLInputElement>('#confirmacao-restrita')!;
    confirmar.focus();
    pedido.error({status: 503}); fixture.detectChanges(); await fixture.whenStable();
    const senhaReaberta = el.querySelector<HTMLInputElement>('#senha-restrita')!;
    expect(document.activeElement).toBe(senhaReaberta);
    expect(senhaReaberta.value).toBe('');
    expect(confirmar.value).toBe('EXCLUIR');
    expect(el.querySelector('[role=alert]')?.textContent?.trim()).toBeTruthy();
    expect(el.querySelector<HTMLInputElement>('#senha-restrita')!.disabled).toBeFalse();
    fixture.destroy();
  });
});
