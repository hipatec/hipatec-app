import { ComposerFocusDirective } from './composer-focus.directive';
describe('ComposerFocusDirective',()=>{
 it('Enter e Tab habilitam indicador; ponteiro remove',()=>{
  const d=new ComposerFocusDirective();d.ponteiro();expect(d.teclado).toBeFalse();
  d.tecla(new KeyboardEvent('keydown',{key:'Enter'}));expect(d.teclado).toBeTrue();
  d.ponteiro();expect(d.teclado).toBeFalse();d.tecla(new KeyboardEvent('keydown',{key:'Tab',shiftKey:true}));expect(d.teclado).toBeTrue();
 });
});
