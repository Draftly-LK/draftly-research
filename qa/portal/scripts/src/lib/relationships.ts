// Referential checks over a set of documents (a backup, or a restored database).
import type { Encoded } from './serialize.ts';

type Docs = ReadonlyMap<string, Encoded>;

function field(data: Encoded | undefined, name: string): Encoded | undefined {
  if (data && typeof data === 'object' && !Array.isArray(data) && '$map' in data) return data.$map[name];
  return undefined;
}
const str = (data: Encoded | undefined, name: string): string | undefined => {
  const v = field(data, name);
  return typeof v === 'string' ? v : undefined;
};

export function relationshipProblems(docs: Docs): string[] {
  const problems: string[] = [];
  const has = (p: string) => docs.has(p);
  for (const [path, data] of docs) {
    const parts = path.split('/');
    const [col, id] = parts;
    if (parts.length === 4 && col === 'datasets' && !has(`datasets/${id}`)) problems.push(`${path}: dataset datasets/${id} missing`);
    if (parts.length !== 2 || !id) continue;
    if (col === 'assignments') {
      const uid = str(data, 'uid');
      const v = str(data, 'datasetVersion');
      const q = str(data, 'questionId');
      if (!uid || !v || !q) { problems.push(`${path}: identity fields missing`); continue; }
      if (id !== `${v}__${q}__${uid}`) problems.push(`${path}: id does not match its fields`);
      if (!has(`users/${uid}`)) problems.push(`${path}: user users/${uid} missing`);
      if (!has(`datasets/${v}/questions/${q}`)) problems.push(`${path}: question datasets/${v}/questions/${q} missing`);
    } else if (col === 'reviews') {
      const a = docs.get(`assignments/${id}`);
      if (!a) { problems.push(`${path}: assignment assignments/${id} missing`); continue; }
      for (const f of ['uid', 'datasetVersion', 'questionId']) {
        if (str(data, f) !== str(a, f)) problems.push(`${path}: ${f} differs from its assignment`);
      }
      if (str(data, 'state') === 'submitted' && !has(`audit/submit__${id}`)) problems.push(`${path}: submitted without audit/submit__${id}`);
    } else if (col === 'reviewerIds') {
      // Phase 08 registry: each claimed pseudonym belongs to an account that carries it.
      const uid = str(data, 'uid');
      if (!uid || !has(`users/${uid}`)) problems.push(`${path}: user users/${String(uid)} missing`);
      else if (str(docs.get(`users/${uid}`), 'reviewerId') !== id) problems.push(`${path}: users/${uid} has a different reviewerId`);
    } else if (col === 'users') {
      // Phase 09: a pseudonym belongs to one registry entry. Its holder is the account the entry
      // names; any other account carrying it must have been replaced by `relink` to that holder.
      const rid = str(data, 'reviewerId');
      const relinkedTo = str(data, 'relinkedTo');
      if (rid) {
        const holder = str(docs.get(`reviewerIds/${rid}`), 'uid');
        if (!holder) problems.push(`${path}: reviewerIds/${rid} missing`);
        else if (holder !== id && relinkedTo !== holder) problems.push(`${path}: reviewerIds/${rid} names users/${holder}, and this account was not relinked to it`);
      }
      if (relinkedTo && !has(`users/${relinkedTo}`)) problems.push(`${path}: relinked account users/${relinkedTo} missing`);
    } else if (col === 'audit') {
      const target = str(data, 'target');
      const action = str(data, 'action');
      if (action === 'submit' && (!target || str(docs.get(`reviews/${target}`), 'state') !== 'submitted')) problems.push(`${path}: submitted review ${String(target)} missing`);
      if ((action === 'assign' || action === 'revoke') && (!target || !has(`assignments/${target}`))) problems.push(`${path}: assignment ${String(target)} missing`);
      if ((action === 'user' || action === 'relink') && (!target || !has(`users/${target}`))) problems.push(`${path}: user ${String(target)} missing`);
    }
  }
  return problems;
}
