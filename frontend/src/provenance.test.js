import { publisher, verificationDate } from './components/common/provenance';

test('source attribution checks hostnames and distinguishes missing dates', () => {
  expect(publisher('https://sansad.in/uploads/sample.pdf')).toBe('Digital Sansad');
  expect(publisher('https://dmk.in/example.pdf')).toBe('Party website');
  expect(publisher('https://education.gov.in')).toBe('Government website');
  expect(publisher('https://gov.in.example.org')).toBe('External source');
  expect(publisher(null)).toBe('Source not linked');
  expect(verificationDate(null)).toBe('Verification date unavailable');
});
