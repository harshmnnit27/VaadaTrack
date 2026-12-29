import { ranking, changes, electionPairs, heat } from './components/insights/metrics';
const record = (id,year,title,status='Pending',region='national') =>
  ({party:{_id:id},year,title,status,region,election:'Lok Sabha '+year});
test('weighted ranks handle ties and samples', () => {
  const rows=[record('a',2024,'A','Fulfilled'),record('a',2024,'B'),record('b',2024,'C','Partially Fulfilled'),record('c',2024,'D')];
  const results=ranking(rows,p=>p.party._id);
  expect(results.map(p=>[p.rank,p.score])).toEqual([[1,50],[1,50],[3,0]]);
  expect(heat(0)).not.toBe(heat(100));
});
test('compares only elections in the same region and of the same type', () => {
  const rows=[record('a',2014,'A'),record('a',2019,'A'),record('a',2024,'B'),
    {...record('a',2025,'A','Fulfilled','DL'),election:'Delhi Assembly 2025'}];
  const pairs=electionPairs(rows);
  expect(pairs).toHaveLength(3);
  expect([pairs[0].current.year,pairs[0].prior.year]).toEqual([2024,2019]);
});
test('distinguishes repeat titles and opposing actions from unrelated parties', () => {
  const rows=[record('a',2019,'Increase crop subsidies'),record('b',2019,'Increase crop subsidies'),
    record('a',2024,'Reduce crop subsidies'), record('a',2024,'Increase crop subsidies')];
  expect(changes(electionPairs(rows)[0]).map(m=>m.kind)).toEqual(['Possible reversal','Repeated title']);
});
