import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter, Router, convertToParamMap } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { of } from 'rxjs';
import { WorkspaceFormPage } from './workspace-form.page';
import { VagasPage } from '../vagas/vagas.page';

import { environment } from '../../../environments/environment';
const API = environment.apiUrl;
const countries = [{code:'BR',name:'Brasil'}, {code:'PT',name:'Portugal'}, {code:'CA',name:'Canada'}, {code:'VA',name:'Vatican'}];
describe('Vagas: localidades internacionais e persistência', () => {
  let http: HttpTestingController;
  let edit = false;
  beforeEach(async () => {
    edit = false;
    await TestBed.configureTestingModule({
      imports: [WorkspaceFormPage, VagasPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideIonicAngular(), provideRouter([]),
        { provide: ActivatedRoute, useValue: {data: of({mode:'job'}), get snapshot() {return {
          routeConfig: {path: edit ? 'vagas/:id/editar' : 'vagas/nova'}, paramMap: convertToParamMap({id:'9'})
        };}} }]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  function abrir() {
    const f=TestBed.createComponent(WorkspaceFormPage);
    http.expectOne(API+'auth/session').flush({id:1,role:'mentoras'});
    return f;
  }
  function change(p: WorkspaceFormPage, key: string, value: string) { p.form[key]=value; p.onFieldChange(key,value); }
  it('Brasil usa IBGE, Portugal e Canadá usam assets por região e mantêm acentos', () => {
    const f=abrir(); const p=f.componentInstance;
    http.expectOne('assets/localidades/countries.json').flush(countries);
    change(p,'pais','Brasil');
    http.expectOne(r=>r.url.includes('/estados?')).flush([{sigla:'SP',nome:'São Paulo'}]);
    change(p,'estado','São Paulo');
    http.expectOne(r=>r.url.includes('/SP/municipios?')).flush([{nome:'São José dos Campos'}]);
    expect(p.optionsByField['cidade']).toEqual(['São José dos Campos']);
    for (const [pais,code,regiao,region,cidade] of [['Portugal','PT','Lisboa','14','Lisboa'],['Canada','CA','Québec','10','Montréal']]) {
      change(p,'pais',pais);
      http.expectOne('assets/localidades/'+code+'/regions.json').flush([{code:region,name:regiao}]);
      change(p,'estado',regiao);
      http.expectOne('assets/localidades/'+code+'/'+region+'.json').flush([cidade]);
      expect(p.optionsByField['cidade']).toEqual([cidade]);
    }
    f.destroy();
  });
  it('país sem subdivisão oferece cidade sem exigir estado', () => {
    const f=abrir(); const p=f.componentInstance;
    http.expectOne('assets/localidades/countries.json').flush(countries);
    change(p,'pais','Vatican');
    http.expectOne('assets/localidades/VA/regions.json').flush([{code:'_',name:'Sem região informada na base'}]);
    http.expectOne('assets/localidades/VA/_.json').flush(['Vatican City']);
    expect(p.optionsByField['cidade']).toContain('Vatican City');
    expect(p.config.fields.find(x=>x.key==='estado')?.required).toBeFalsy();
    f.destroy();
  });
  it('troca rápida cancela resposta stale, limpa loading e somente dependentes', () => {
    const f=abrir(); const p=f.componentInstance;
    http.expectOne('assets/localidades/countries.json').flush(countries);
    p.form['titulo']='Preservado'; change(p,'pais','Portugal');
    const old=http.expectOne('assets/localidades/PT/regions.json');
    change(p,'pais','Canada'); expect(old.cancelled).toBeTrue();
    http.expectOne('assets/localidades/CA/regions.json').flush([{code:'10',name:'Québec'}]);
    change(p,'estado','Québec');
    const city=http.expectOne('assets/localidades/CA/10.json');
    change(p,'pais','Manual');
    expect(city.cancelled).toBeTrue(); expect(p.carregandoLocalidade['cidade']).toBeFalse();
    expect(p.form['titulo']).toBe('Preservado'); expect(p.form['estado']).toBe('');
    f.destroy();
  });
  it('falha e timeout permitem digitar sempre; retry preserva rascunho', fakeAsync(() => {
    const f=abrir(); const p=f.componentInstance;
    const req=http.expectOne('assets/localidades/countries.json'); tick(15001);
    expect(req.cancelled).toBeTrue(); expect(p.carregandoLocalidade['pais']).toBeFalse();
    p.form={titulo:'Rascunho',pais:'País antigo',estado:'Região manual',cidade:'Cidade manual'};
    f.detectChanges(); tick();
    const buttons=Array.from(f.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    expect(buttons.filter(b=>b.textContent?.includes('Digitar não listado')).length).toBe(3);
    p.alternarManual('cidade'); f.detectChanges(); tick();
    expect(f.nativeElement.querySelector('input#cidade')?.value).toBe('Cidade manual');
    const before={...p.form}; p.repetirLocalidade('pais');
    http.expectOne('assets/localidades/countries.json').flush(countries);
    expect(p.form).toEqual(before);
    f.destroy(); tick();
  }));
  it('edição relê nomes legados, mantém opção e salva PUT sem localStorage', () => {
    edit=true; const f=abrir(); const p=f.componentInstance;
    http.expectOne('assets/localidades/countries.json').flush(countries);
    http.expectOne(API+'vagas/9').flush({id:9,titulo:'Antigo',pais:'Portugal',estado:'Região antiga',cidade:'Cidade antiga',local:'Endereço',editavel:true});
    http.expectOne('assets/localidades/countries.json').flush(countries);
    http.expectOne('assets/localidades/PT/regions.json').flush([{code:'14',name:'Lisboa'}]);
    expect(p.optionsFor(p.config.fields.find(x=>x.key==='estado')!)).toContain('Região antiga');
    expect(p.form['cidade']).toBe('Cidade antiga');
    const storage=spyOn(Storage.prototype,'setItem');
    const nav=spyOn(TestBed.inject(Router),'navigateByUrl').and.resolveTo(true);
    p.save(); const put=http.expectOne(API+'vagas/9');
    expect(put.request.method).toBe('PUT'); expect(put.request.body.cidade).toBe('Cidade antiga');
    expect(put.request.body.local).toBe('Endereço'); expect(nav).not.toHaveBeenCalled();
    put.flush({id:9}); expect(nav).toHaveBeenCalledWith('/vagas'); expect(storage).not.toHaveBeenCalled();
    f.destroy();
  });
  it('criação só confirma após POST; falha preserva nomes manuais', () => {
    const f=abrir(); const p=f.componentInstance;
    http.expectOne('assets/localidades/countries.json').flush([]);
    p.form={pais:'País manual',estado:'',cidade:'Cidade manual',titulo:'Teste',empresa:'Teste',descricao:'Texto'};
    const nav=spyOn(TestBed.inject(Router),'navigateByUrl').and.resolveTo(true);
    p.save(); const req=http.expectOne(API+'vagas');
    expect(req.request.method).toBe('POST'); expect(p.saved).toBeFalse();
    req.flush({}, {status:400,statusText:'Validation'});
    expect(p.form['cidade']).toBe('Cidade manual'); expect(p.saving).toBeFalse();
    expect(nav).not.toHaveBeenCalled(); f.destroy();
  });
  it('lista usa API e filtros dependentes incluem valores manuais/legados', () => {
    const f=TestBed.createComponent(VagasPage); const p=f.componentInstance;
    http.expectOne(API+'auth/session').flush({id:1,role:'mentoras'});
    p.ionViewWillEnter();
    http.expectOne(API+'vagas').flush([
      {id:1,pais:'Portugal',estado:'Antiga',cidade:'Manual',titulo:'A',empresa:'A',publicadaEm:'2026-11-18T00:00:00'},
      {id:2,pais:'Canada',estado:'Québec',cidade:'Montréal',titulo:'B',empresa:'B',publicadaEm:'2026-11-18T00:00:00'}]);
    expect(p.opcoesLocalidade('pais')).toEqual(['Canada','Portugal']);
    p.pais='Portugal'; p.mudarPais();
    expect(p.opcoesLocalidade('estado')).toEqual(['Antiga']);
    expect(p.opcoesLocalidade('cidade')).toEqual(['Manual']);
    expect(p.vagasFiltradas.length).toBe(1); f.destroy();
  });
});
