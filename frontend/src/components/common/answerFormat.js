function plainText(node) {
  if (node.type === 'html') return '';
  return node.value || node.children?.map(plainText).join('') || '';
}

// Preserve inline breaks without allowing raw HTML. Repeat column labels
// on small screens, where each table row is displayed as a record.
export function answerFormat() {
  return function visit(node) {
    if (node.type === 'html' && /^<br\s*\/?>$/i.test(node.value)) node.type = 'break';
    if (node.type === 'table') {
      const [header, ...rows] = node.children;
      const labels = header.children.map(plainText);
      for (const row of rows) {
        row.children.forEach((cell, index) => {
          cell.data = { hProperties: { 'data-label': labels[index] || '' } };
        });
      }
    }
    node.children?.forEach(visit);
  };
}
