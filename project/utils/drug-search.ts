import drugNames from '@/data/drug-names.json';

const DRUGS: string[] = Array.from(new Set(drugNames as string[])).sort((a, b) =>
  a.localeCompare(b, undefined, { sensitivity: 'base' })
);

export function drugQueryFromPrescription(text: string): string {
  const lastLine = (text.split('\n').pop() || '').trim();
  if (!lastLine || lastLine.includes(' - ')) return '';
  const words = lastLine.split(/\s+/).filter(Boolean);
  return words[words.length - 1] || '';
}

export function searchDrugs(query: string, limit = 10): string[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const matches = DRUGS.filter((d) => d.toLowerCase().includes(q)).sort((a, b) => {
    const al = a.toLowerCase();
    const bl = b.toLowerCase();
    const aRank = al.startsWith(q) ? 0 : 1;
    const bRank = bl.startsWith(q) ? 0 : 1;
    return aRank - bRank || al.localeCompare(bl);
  });

  return matches.slice(0, limit);
}
