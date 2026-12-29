import { answerFormat } from './components/common/answerFormat';

test('mobile answers retain table headings, breaks, citations and original text', () => {
  const label = {type:'strong',children:[{type:'text',value:'Promise'}]};
  const cell = {children:[{type:'text',value:'Schools [1]'}, {type:'html',value:'<br />'}, {type:'text',value:'Libraries [2]'}]};
  const unsafe = {type:'html',value:'<br onclick="alert(1)">'};
  const root = {children:[{type:'table',children:[{children:[{children:[label]}]}, {children:[cell]}]},unsafe]};
  answerFormat()(root);
  expect(cell.data.hProperties['data-label']).toBe('Promise');
  expect(cell.children[1].type).toBe('break');
  expect(cell.children[2].value).toBe('Libraries [2]');
  expect(unsafe.type).toBe('html');
});
