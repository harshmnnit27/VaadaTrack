export function publisher(url) {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== 'https:') return 'External source';
    if (hostname === 'sansad.in') return 'Digital Sansad';
    if (/\.(gov|nic)\.in$/.test(hostname)) return 'Government website';
    if (/(^|\.)(aitcofficial\.org|dmk\.in)$/.test(hostname)) return 'Party website';
    return 'External source';
  } catch { return 'Source not linked'; }
}

export function verificationDate(date) {
  return date ? 'Last verified ' + new Date(date).toLocaleDateString('en-IN',
    { day: 'numeric', month: 'short', year: 'numeric' }) : 'Verification date unavailable';
}
