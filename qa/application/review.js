export const verdicts = ['Approve', 'Needs changes', 'Unsure'];
export const labels = ['Essential', 'Supporting', 'Not needed'];

export function blankReview() {
  return {verdict: '', statutesOnly: '', note: '', labels: {}, suggestions: {}, missing: [], updatedAt: null, submittedAt: null};
}

export function validation(review, citations) {
  if (!review.verdict || !review.statutesOnly) return 'Choose a verdict and say whether statutes alone can answer the question.';
  if (review.verdict === 'Needs changes' && !review.note.trim() && !Object.values(review.suggestions).some(text => text.trim())) {
    return 'Describe the change in the suggestion box or beside the answer or citation.';
  }
  if (review.verdict === 'Unsure' && !review.note.trim()) return 'Explain what remains unresolved.';
  if (citations.some(c => !review.labels[c.id] && (review.verdict === 'Approve' || !review.suggestions[c.id]?.trim()))) {
    return 'Label each citation, or leave a note beside any citation you cannot label. An approval needs a label for every citation.';
  }
  if (review.missing.some(m => !m.reason.trim())) return 'Explain what each missing authority supports, or remove the empty entry.';
  if (review.verdict === 'Approve' && review.missing.length) return 'Use Needs changes or Unsure when the draft still needs an authority.';
  return '';
}

export function exportData(reviewer, dataset, reviews) {
  return {
    schemaVersion: 1, reviewerId: reviewer, corpusFingerprint: dataset.fingerprint,
    draftVersion: dataset.draftVersion, guidelineVersion: dataset.guidelineVersion,
    reviews: dataset.questions.flatMap(q => reviews[q.id]?.updatedAt ? [{questionId: q.id, matterId: q.matter, ...reviews[q.id]}] : []),
  };
}

function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function toCsv(data) {
  const rows = [['reviewer_id', 'question_id', 'matter_id', 'corpus_fingerprint', 'draft_version', 'guideline_version', 'submitted_at', 'type', 'record_id', 'decision', 'statutes_only', 'citation', 'note']];
  for (const r of data.reviews) {
    const base = [data.reviewerId, r.questionId, r.matterId, data.corpusFingerprint, data.draftVersion, data.guidelineVersion, r.submittedAt];
    rows.push([...base, 'question', r.questionId, r.verdict, r.statutesOnly, '', r.note]);
    for (const [id, label] of Object.entries(r.labels)) rows.push([...base, 'provision', id, label, '', '', '']);
    for (const [id, note] of Object.entries(r.suggestions)) {
      if (note.trim()) rows.push([...base, 'suggestion', id, '', '', '', note]);
    }
    for (const m of r.missing) rows.push([...base, 'missing_authority', m.id, '', '', m.citation, m.reason]);
  }
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function highlightRange(body, texts) {
  for (const value of texts) {
    if (!value?.trim()) continue;
    const content = value.trim();
    const start = body.indexOf(content);
    if (start >= 0 && body.indexOf(content, start + content.length) < 0) return [start, start + content.length];
  }
  return null;
}
