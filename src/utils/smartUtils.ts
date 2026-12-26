const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for', 'with',
  'as', 'by', 'that', 'this', 'it', 'from', 'be', 'are', 'was', 'were', 'been', 'has', 'have',
  'had', 'but', 'not', 'can', 'will', 'would', 'could', 'should', 'into', 'about', 'their',
  'there', 'they', 'them', 'then', 'than', 'also', 'more', 'some', 'very', 'just', 'like',
]);

export function summarizeText(text: string, sentenceCount = 3): string {
  const sentences = text
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (sentences.length <= sentenceCount) return sentences.join(' ');

  const freq = new Map<string, number>();
  for (const s of sentences) {
    const words = s.toLowerCase().match(/[a-z0-9']+/g) ?? [];
    for (const w of words) {
      if (w.length > 2 && !STOP_WORDS.has(w)) {
        freq.set(w, (freq.get(w) ?? 0) + 1);
      }
    }
  }

  const scored = sentences.map((s, index) => {
    const words = s.toLowerCase().match(/[a-z0-9']+/g) ?? [];
    let score = 0;
    for (const w of words) score += freq.get(w) ?? 0;
    const norm = words.length > 0 ? score / Math.sqrt(words.length) : 0;
    return { s, index, score: norm + (index === 0 ? 1.5 : 0) };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, sentenceCount))
    .sort((a, b) => a.index - b.index)
    .map((x) => x.s)
    .join(' ');
}

export interface GrammarIssue {
  id: string;
  message: string;
  suggestion: string;
  excerpt: string;
  start: number;
  end: number;
}

const GRAMMAR_RULES: Array<[RegExp, string, string]> = [
  [/\bteh\b/gi, 'the', 'Spelling mistake: "teh"'],
  [/\brecieve\b/gi, 'receive', 'Spelling mistake: "recieve"'],
  [/\bbeleive\b/gi, 'believe', 'Spelling mistake: "beleive"'],
  [/\bseperate\b/gi, 'separate', 'Spelling mistake: "seperate"'],
  [/\bdefinately\b/gi, 'definitely', 'Spelling mistake: "definately"'],
  [/\boccured\b/gi, 'occurred', 'Spelling mistake: "occured"'],
  [/\buntill\b/gi, 'until', 'Spelling mistake: "untill"'],
  [/\bbecouse\b/gi, 'because', 'Spelling mistake: "becouse"'],
  [/\bwiht\b/gi, 'with', 'Spelling mistake: "wiht"'],
  [/\badress\b/gi, 'address', 'Spelling mistake: "adress"'],
  [/\bcalender\b/gi, 'calendar', 'Spelling mistake: "calender"'],
  [/\bcommited\b/gi, 'committed', 'Spelling mistake: "commited"'],
  [/\benviroment\b/gi, 'environment', 'Spelling mistake: "enviroment"'],
  [/\bfebuary\b/gi, 'February', 'Spelling mistake: "febuary"'],
  [/\bforiegn\b/gi, 'foreign', 'Spelling mistake: "foriegn"'],
  [/\bgoverment\b/gi, 'government', 'Spelling mistake: "goverment"'],
  [/\bgrammer\b/gi, 'grammar', 'Spelling mistake: "grammer"'],
  [/\bhappend\b/gi, 'happened', 'Spelling mistake: "happend"'],
  [/\bimmediatly\b/gi, 'immediately', 'Spelling mistake: "immediatly"'],
  [/\bindependant\b/gi, 'independent', 'Spelling mistake: "independant"'],
  [/\bknowlege\b/gi, 'knowledge', 'Spelling mistake: "knowlege"'],
  [/\blangauge\b/gi, 'language', 'Spelling mistake: "langauge"'],
  [/\bmaintainance\b/gi, 'maintenance', 'Spelling mistake: "maintainance"'],
  [/\bneccessary\b/gi, 'necessary', 'Spelling mistake: "neccessary"'],
  [/\bnoticable\b/gi, 'noticeable', 'Spelling mistake: "noticable"'],
  [/\bprefered\b/gi, 'preferred', 'Spelling mistake: "prefered"'],
  [/\brealy\b/gi, 'really', 'Spelling mistake: "realy"'],
  [/\brefered\b/gi, 'referred', 'Spelling mistake: "refered"'],
  [/\brelevent\b/gi, 'relevant', 'Spelling mistake: "relevent"'],
  [/\bsuccesful\b/gi, 'successful', 'Spelling mistake: "succesful"'],
  [/\bsuprise\b/gi, 'surprise', 'Spelling mistake: "suprise"'],
  [/\btommorow\b/gi, 'tomorrow', 'Spelling mistake: "tommorow"'],
  [/\btruely\b/gi, 'truly', 'Spelling mistake: "truely"'],
  [/\bwierd\b/gi, 'weird', 'Spelling mistake: "wierd"'],
  [/\bwritting\b/gi, 'writing', 'Spelling mistake: "writting"'],
  [/\b(\w+)\s+\1\b/gi, '$1', 'Repeated word'],
  [/[ \t]{2,}/g, ' ', 'Extra spaces'],
  [/\bi\b/g, 'I', 'Capitalize the pronoun "I"'],
  [/[ \t]+([,.!?;:])/g, '$1', 'Remove space before punctuation'],
  [/([,.!?;:])([A-Za-z])/g, '$1 $2', 'Add a space after punctuation'],
];

function preserveCase(source: string, replacement: string): string {
  if (!source || replacement.includes('$')) return replacement;
  if (source === source.toUpperCase() && source.length > 1) return replacement.toUpperCase();
  if (source[0] === source[0].toUpperCase() && replacement[0] === replacement[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

export function checkGrammar(text: string): GrammarIssue[] {
  const issues: GrammarIssue[] = [];
  for (const [pattern, replacement, msg] of GRAMMAR_RULES) {
    const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
    const regex = new RegExp(pattern.source, flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const raw = match[0];
      const suggested = raw.replace(new RegExp(pattern.source, pattern.flags.replace('g', '')), replacement);
      const finalSuggestion = replacement.startsWith('$') ? suggested : preserveCase(raw, suggested);
      if (finalSuggestion !== raw) {
        issues.push({
          id: `${match.index}-${match.index + raw.length}-${msg}`,
          message: msg,
          excerpt: raw,
          suggestion: finalSuggestion,
          start: match.index,
          end: match.index + raw.length,
        });
      }
      if (raw.length === 0) regex.lastIndex++;
    }
  }

  // Capitalize sentence starts
  const sentStart = /(^|[.!?]\s+)([a-z])/g;
  let m: RegExpExecArray | null;
  while ((m = sentStart.exec(text)) !== null) {
    const letterIndex = m.index + m[1].length;
    const ch = m[2];
    // Skip common lowercase abbreviations right before? Only flag if not preceded by "e.g." / "i.e."
    const before = text.slice(Math.max(0, letterIndex - 5), letterIndex).toLowerCase();
    if (before.endsWith('e.g. ') || before.endsWith('i.e. ')) continue;
    issues.push({
      id: `${letterIndex}-${letterIndex + 1}-cap`,
      message: 'Start sentence with a capital letter',
      excerpt: ch,
      suggestion: ch.toUpperCase(),
      start: letterIndex,
      end: letterIndex + 1,
    });
  }

  // Deduplicate overlapping identical spans, keep earliest start order
  const seen = new Set<string>();
  const deduped: GrammarIssue[] = [];
  for (const it of issues.sort((a, b) => a.start - b.start || b.end - a.end)) {
    const key = `${it.start}:${it.end}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(it);
  }
  return deduped;
}

/**
 * Apply a single grammar fix or all non-overlapping fixes cleanly.
 */
export function applyGrammarFix(text: string, issue: GrammarIssue): string {
  return text.slice(0, issue.start) + issue.suggestion + text.slice(issue.end);
}

export function applyAllGrammarFixes(text: string, initialIssues?: GrammarIssue[]): string {
  let out = text;
  let current = initialIssues ?? checkGrammar(out);
  for (let pass = 0; pass < 4 && current.length > 0; pass++) {
    const sorted = [...current].sort((a, b) => b.start - a.start);
    let next = out;
    let lastStart = Infinity;
    let changed = false;
    for (const it of sorted) {
      if (it.end > lastStart) continue;
      next = next.slice(0, it.start) + it.suggestion + next.slice(it.end);
      lastStart = it.start;
      changed = true;
    }
    if (!changed || next === out) break;
    out = next;
    current = checkGrammar(out);
  }
  return out;
}
