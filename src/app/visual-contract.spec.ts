import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

// Composição CSS com folhas de produto reais; não é integração autenticada.
@Component({standalone:true,template:`
 <a href="#visual-contract">Destino</a><u>Ênfase da autora</u>
 <nav><button>Anterior</button><button>Próxima</button></nav>
 <div class="form-actions"><button>Cancelar</button><button>Salvar alterações</button></div>
 <div class="request-actions"><button>Cancelar decisão</button><button>Confirmar decisão</button></div>
 <div class="event-actions"><button>Cancelar</button><button>Salvar evento</button></div>
 <div class="content-actions"><button>Cancelar</button><button>Salvar curso</button></div>
 <div class="evento-acoes"><button>Editar evento</button><button>Cancelar evento</button></div>
 `,styleUrls:['./pages/workspace-form/workspace-form.page.scss','./pages/admin-perfis/admin-perfis.page.scss','./components/content-form-modal/content-form-modal.scss','./components/eventos-lista/eventos-lista.component.scss','./components/event-form-modal/event-form-modal.component.scss']})
class VisualContractComponent {}

describe('Contrato visual autorizado: links e decisões',()=>{
 beforeEach(()=>TestBed.configureTestingModule({imports:[VisualContractComponent]}));
 for(const width of [1366,768,390])it(`decisões à direita, wrap e alvos 44 em ${width}`,async()=>{
  const frame=window.frameElement as HTMLElement,old=frame.style.cssText;
  frame.style.cssText=`position:fixed;inset:0;width:${width}px;height:844px`;
  const f=TestBed.createComponent(VisualContractComponent);
  try{f.detectChanges();await f.whenStable();const el=f.nativeElement as HTMLElement;el.style.display='block';el.style.width=`${width-64}px`;
   for(const selector of ['.form-actions','.request-actions','.content-actions','.event-actions','.evento-acoes']){
    const group=el.querySelector<HTMLElement>(selector)!;
    expect(['flex-end','flow-end']).withContext(selector).toContain(getComputedStyle(group).justifyContent);
    expect(getComputedStyle(group).flexWrap).toBe('wrap');
    if(['.content-actions','.event-actions'].includes(selector)){expect(getComputedStyle(group).gap).toBe('8px 12px');expect(getComputedStyle(group).flexDirection).toBe('row');}
    const buttons=Array.from(group.querySelectorAll('button'));
    expect(buttons[0].textContent).toMatch(/Cancelar|Editar/);
    for(const button of buttons){expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(group.getBoundingClientRect().right+1);}
    expect(Math.abs(buttons[buttons.length-1].getBoundingClientRect().right-group.getBoundingClientRect().right)).toBeLessThan(2);
   }
   expect(getComputedStyle(el.querySelector('nav')!).display).toBe('block');
  }finally{f.destroy();frame.style.cssText=old;}
 });
 it('anchor sem sublinhado, foco visível e ênfase autoral preservada',()=>{
  const f=TestBed.createComponent(VisualContractComponent);f.detectChanges();const el=f.nativeElement as HTMLElement,a=el.querySelector('a')!;
  expect(getComputedStyle(a).textDecorationLine).toBe('none');a.focus();
  expect(document.activeElement).toBe(a);expect(getComputedStyle(a).outlineStyle).not.toBe('none');expect(parseFloat(getComputedStyle(a).outlineWidth)).toBeGreaterThan(0);
  expect(getComputedStyle(el.querySelector('u')!).textDecorationLine).toBe('underline');f.destroy();
 });
 it('contrato CSS explícito em hover e visited, sem alegar histórico privado',()=>{
  const rules:CSSStyleRule[]=[];
  const collect=(list:CSSRuleList)=>Array.from(list).forEach(rule=>{if(rule instanceof CSSStyleRule)rules.push(rule);else if('cssRules' in rule)collect((rule as CSSGroupingRule).cssRules);});
  for(const sheet of Array.from(document.styleSheets))collect(sheet.cssRules);
  for(const state of ['a:hover','a:visited'])expect(rules.some(r=>r.selectorText.split(',').map(s=>s.trim()).includes(state)&&r.style.textDecoration==='none')).withContext(state).toBeTrue();
 });
});
