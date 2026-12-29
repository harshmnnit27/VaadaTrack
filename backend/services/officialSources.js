const sansad = require('./sansad');

// A year alone is insufficient to infer the election. Only reviewed matches
// are eligible for unattended import. Unmapped library items stay manual.
const reviewed = [
  ['NPF', 'Nagaland', '2018', 'Naga_people_eb8fdcb1c4.pdf'],
  ['SAD', 'Punjab', '2017', 'Manifesto_shiromani_041f81b337.pdf'],
  ['AINRC', 'Puducherry', '2016', 'AINRC_Manifesto2016_52b459644f.pdf'],
  ['RJD', 'Bihar', '2020', 'RJD_2020_43cc9129ec.pdf'],
  ['INC', 'Delhi', '2025', 'Manifesto_English_f981dc12cc_Congress_d228969275.pdf'],
  ['AITC', 'West Bengal', '2021', 'AITC_English_2021_af8de8947e.pdf'],
  ['BJP', 'Delhi', '2025', 'Delhi_Electio_Manifesto_3_2025_1_english_2025_850f3a8ae4.pdf'],
];

const partyFiles = [
  ['AITC', 'Meghalaya', '2023', 'https://static.aitcofficial.org/uploads/2023/01/ML-Manifesto-English-1.pdf'],
  ['DMK', 'Tamil Nadu', '2026', 'https://dmk.in/DMK_Manifesto_English_2026.pdf'],
];

function metadata(abbreviation, state, year) {
  return { abbreviation, election: state + ' Assembly ' + year, electionType: 'State Assembly', year };
}

function catalogue(entries) {
  return [
    ...partyFiles.map(([abbr, state, year, url]) => ({
      ...metadata(abbr, state, year), id: sansad.digest(url), party: abbr, url,
      label: state + ' Assembly ' + year + ' (English)', language: 'eng', publisher: 'Party website',
    })),
    ...entries.map(entry => {
      const match = reviewed.find(([, , year, file]) =>
        entry.year === year && new URL(entry.url).origin === 'https://sansad.in' &&
        new URL(entry.url).pathname === '/uploads/' + file);
      return { ...entry, publisher: 'Digital Sansad', ...(match ? metadata(...match) : {}) };
    }),
  ];
}

async function list() {
  return catalogue(await sansad.catalogue().catch(() => []));
}

async function fetchDocument(id) {
  const entry = (await list()).find(item => item.id === id);
  if (!entry) throw Object.assign(new Error('Choose a current catalogue entry.'), { status: 400 });
  return { entry, buffer: await sansad.downloadPDF(entry.url) };
}

module.exports = { catalogue, list, fetchDocument };
