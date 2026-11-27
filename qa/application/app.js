import {blankReview, exportData, highlightRange, labels, toCsv, validation, verdicts} from './review.js';

const $ = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const sections = {issue: 'Issue', rule: 'Rule', application: 'Application', conclusion: 'Conclusion'};
const small = matchMedia('(max-width: 1040px)');
const phone = matchMedia('(max-width: 700px)');
const profileKey = 'draftly-review:reviewer';
const acts = new Map();
let dataset, reviewer = '', reviews = Object.create(null), index = 0, sourceTicket = 0;
let panelOrigin, sourceOrigin, sourceOriginId;

const question = () => dataset.questions[index];
const review = () => reviews[question().id] ??= blankReview();
const savedKey = id => `draftly-review:v1:${dataset.draftVersion}:${dataset.fingerprint}:${encodeURIComponent(id)}`;
const notice = text => { $('notice').textContent = text; };
const disabled = () => review().submittedAt ? ' disabled' : '';
const button = (action, text, extra = '') => `<button type="button" data-action="${action}" ${extra}>${text}</button>`;

function store() {
  if (!reviewer) return;
  try {
    localStorage.setItem(savedKey(reviewer), JSON.stringify({index, reviews}));
    localStorage.setItem(profileKey, reviewer);
  } catch {
    notice('Browser storage is unavailable. Keep this page open and export your review before leaving.');
  }
}

function openProfile(id) {
  reviewer = id;
  let saved;
  try { saved = JSON.parse(localStorage.getItem(savedKey(id)) || 'null'); }
  catch { notice('Saved drafts could not be read in this browser.'); }
  reviews = Object.assign(Object.create(null), saved?.reviews);
  index = Number.isInteger(saved?.index) && dataset.questions[saved.index] ? saved.index : 0;
  $('reviewer-button').textContent = `Reviewer ${id}`;
  renderQuestion();
  store();
}

function touch(firstChange) {
  review().updatedAt = new Date().toISOString();
  store();
  if (firstChange) drawQueue();
}

function drawQueue() {
  const query = $('filter').value.trim().toLowerCase();
  const items = dataset.questions.map((q, i) => ({q, i})).filter(({q}) => `${q.id} ${q.question}`.toLowerCase().includes(query));
  const count = Object.values(reviews).filter(r => r.submittedAt).length;
  $('progress-bar').max = dataset.questions.length;
  $('progress-bar').value = count;
  $('progress-label').textContent = `${count} / ${dataset.questions.length}`;
  $('question-list').innerHTML = items.map(({q, i}) => {
    const state = reviews[q.id]?.submittedAt ? 'Reviewed' : reviews[q.id]?.updatedAt ? 'Draft' : '';
    return button('question', `<span class="queue-meta"><span class="question-id">${escape(q.id)}</span><span class="queue-state">${state}</span></span><span class="summary">${escape(q.question)}</span>`,
      `class="queue-item" data-index="${i}" aria-current="${index === i}"`);
  }).join('') || '<p class="muted">No matching questions.</p>';
}

function citationLink(c) {
  return button('source', escape(c.citation), `class="citation-link" data-id="${escape(c.id)}"`);
}

function suggestion(id, label) {
  const key = escape(id);
  const value = review().suggestions[id];
  return `<div class="suggestion" data-box="${key}"${value ? '' : ' hidden'}>
    <label for="suggestion-${key}">${escape(label)}</label>
    <textarea id="suggestion-${key}" data-suggestion="${key}"${disabled()}>${escape(value)}</textarea>
  </div>`;
}

function answerPart(type, body, q) {
  const claims = q.claims.filter(c => c.type === type);
  const byId = new Map(q.citations.map(c => [c.id, c]));
  return `<section class="answer-part">
    <div class="row-title"><h3>${sections[type]}</h3>${button('suggest', 'Suggest a change', `data-id="${type}"${disabled()}`)}</div>
    <p class="prose">${escape(body)}</p>${suggestion(type, `Suggestion for ${sections[type].toLowerCase()}`)}
    ${claims.length ? `<details><summary>Claims and citations (${claims.length})</summary><ul class="claim-list">${claims.map(claim => `
      <li><div>${escape(claim.text)}</div><div class="citations">${claim.citations.map(id => citationLink(byId.get(id))).join('')}</div></li>`).join('')}</ul></details>` : ''}
  </section>`;
}

function drawMissing() {
  $('missing-items').innerHTML = review().missing.map(m => {
    const id = escape(m.id);
    return `<div class="missing-row" data-missing="${id}">
      <div class="row-title"><h3>Missing source</h3>${button('remove', 'Remove', `data-id="${id}"${disabled()}`)}</div>
      <label for="citation-${id}">Citation, if known</label><input id="citation-${id}" data-field="citation" value="${escape(m.citation)}"${disabled()}>
      <label for="reason-${id}">What does it support?</label><textarea id="reason-${id}" data-field="reason"${disabled()}>${escape(m.reason)}</textarea>
    </div>`;
  }).join('');
}

function renderQuestion() {
  sourceTicket++;
  const q = question(), r = review();
  $('position').textContent = `Question ${index + 1} of ${dataset.questions.length}`;
  document.querySelector('[data-action=previous]').disabled = index === 0;
  document.querySelector('[data-action=next]').disabled = index === dataset.questions.length - 1;
  $('question-content').innerHTML = `
    <header class="question-header">
      <p class="eyeline">${escape(q.id)} · ${escape(q.date || q.session)}</p>
      <h1 tabindex="-1">${escape(q.question)}</h1>
    </header>
    ${q.background ? `<section class="scenario"><h2>Scenario</h2><p class="prose">${escape(q.background)}</p></section>` : ''}
    ${q.facts.length ? `<section class="scenario"><h2>Facts added by the research team</h2><ul>${q.facts.map(f => `<li>${escape(f.text)}</li>`).join('')}</ul></section>` : ''}
    <h2 class="question-header">Proposed answer</h2>
    ${Object.entries(q.answer).map(([type, body]) => answerPart(type, body, q)).join('')}
    <section class="missing"><h2>Missing authorities</h2><div id="missing-items"></div>${button('add', 'Add missing authority', `class="outline inline-add"${disabled()}`)}</section>
    <section class="decision"><h2>Review decision</h2>
      <label for="statutes-only">Can statutes alone answer the question?</label>
      <select id="statutes-only" data-value="statutesOnly"${disabled() || (!reviewer ? ' disabled' : '')}><option value="">Choose an answer</option>${['Yes', 'No', 'Unsure'].map(v => `<option${r.statutesOnly === v ? ' selected' : ''}>${v}</option>`).join('')}</select>
      <label for="verdict">Verdict</label><select id="verdict" data-value="verdict"${disabled() || (!reviewer ? ' disabled' : '')}><option value="">Choose a verdict</option>${verdicts.map(v => `<option${r.verdict === v ? ' selected' : ''}>${v}</option>`).join('')}</select>
      <div id="decision-note"${!r.note && r.verdict !== 'Needs changes' && r.verdict !== 'Unsure' ? ' hidden' : ''}><label for="review-note">Suggestion or unresolved issue</label><textarea id="review-note" data-value="note"${disabled()}>${escape(r.note)}</textarea></div>
      <p id="submit-message" class="notice" role="status"></p>
      ${r.submittedAt ? '<p class="muted">Review submitted. Export it when you finish your batch.</p>' : button(reviewer ? 'submit' : 'profile', reviewer ? 'Submit review' : 'Set reviewer ID', 'class="primary inline-add"')}
      ${r.submittedAt && q.agentBlocker ? `<details><summary>Research agent notes</summary><p>${escape(q.agentBlocker)}</p></details>` : ''}
    </section>`;
  drawMissing();
  showEvidence();
  drawQueue();
}

function showEvidence() {
  sourceTicket++;
  $('evidence-heading').textContent = 'Cited provisions';
  const q = question(), r = review();
  $('evidence-content').innerHTML = q.citations.map(c => `<div class="provision">
    ${citationLink(c)}
    <blockquote class="prose">${escape(c.excerpt)}</blockquote>
    <div class="labels" role="group" aria-label="Label for ${escape(c.citation)}">${labels.map(label => button('label', label, `class="choice" data-id="${escape(c.id)}" data-label="${label}" aria-pressed="${r.labels[c.id] === label}"${disabled()}`)).join('')}</div>
    ${button('suggest', 'Suggest a change', `data-id="${escape(c.id)}"${disabled()}`)}
    ${suggestion(c.id, `Suggestion for ${c.citation}`)}
    ${r.submittedAt ? `<details><summary>Research agent notes</summary><p>${escape(c.agentLabel || 'No relevance label')}</p><p>${escape(c.reason)}</p>${c.verifier ? `<p>${escape(c.verifier)}</p>` : ''}</details>` : ''}
  </div>`).join('') || '<p class="muted">The draft has no cited provisions. Add any missing authority in the question.</p>';
}

function openPanel(id, trigger) {
  if ((id === 'evidence' && !small.matches) || (id === 'queue' && !phone.matches)) return;
  const dialog = $('panel-dialog');
  if (dialog.open) return;
  panelOrigin = trigger;
  dialog.setAttribute('aria-label', id === 'evidence' ? 'Citations and sources' : 'Question list');
  dialog.append($(`${id}`));
  dialog.showModal();
}

function restorePanel() {
  const panel = $('panel-dialog').firstElementChild;
  if (panel?.id === 'queue') $('workspace').prepend(panel);
  if (panel?.id === 'evidence') $('workspace').append(panel);
  const fallback = () => panel?.id === 'evidence' ? $('reading').querySelector('h1') : $('reading').querySelector('[data-action=queue]');
  const target = panelOrigin?.isConnected && panelOrigin.getClientRects().length ? panelOrigin : fallback();
  if (target?.getClientRects().length) target.focus();
}

async function getAct(id) {
  if (!acts.has(id)) {
    const response = await fetch(`data/acts/${encodeURIComponent(id)}.json`);
    if (!response.ok) throw new Error(`Could not open ${id}`);
    acts.set(id, await response.json());
  }
  return acts.get(id);
}

async function showSource(target, citation) {
  const ticket = ++sourceTicket;
  $('evidence-heading').textContent = 'Statute source';
  $('evidence-content').innerHTML = '<p role="status">Opening source…</p>';
  try {
    const act = await getAct(target.split('/')[0]);
    if (ticket !== sourceTicket) return;
    const s = target.includes('/') ? act.sections.find(item => item.id === target) : act.sections[0];
    if (!s) throw new Error('Section unavailable');
    const body = s.body || '';
    const range = citation && highlightRange(body, [citation.pinpoint?.text, citation.excerpt]);
    const display = range ? `${escape(body.slice(0, range[0]))}<mark>${escape(body.slice(...range))}</mark>${escape(body.slice(range[1]))}` : escape(body);
    const events = s.events.map(event => {
      const label = [event.instrument, event.year, event.operation].filter(Boolean).join(' · ');
      const id = event.target || (event.hasAct ? event.instrument : null);
      return `<li>${id ? button('source-target', escape(label), `class="citation-link" data-target="${escape(id)}"`) : `<strong>${escape(label)}</strong><p class="source-notice">Amendment text unavailable in this corpus.</p>`}</li>`;
    });
    for (const id of s.linked.filter(id => !s.events.some(e => e.target === id))) {
      events.push(`<li>${button('source-target', `Open amending section ${escape(id)}`, `class="citation-link" data-target="${escape(id)}"`)}</li>`);
    }
    $('evidence-content').innerHTML = `<div class="source-card">
      ${button('back', 'Back to citations', 'class="outline"')}
      <h3>${escape(act.title)}</h3><p class="muted">${escape(act.edition?.replaceAll('-', ' '))}${act.publisher ? ` · ${escape(act.publisher)}` : ''}</p>
      ${act.source ? `<a href="${escape(act.source)}" target="_blank" rel="noopener noreferrer">Open source</a>` : ''}
      <label for="act-sections">Act contents</label><select id="act-sections">${act.sections.map(item => `<option value="${escape(item.id)}"${item.id === s.id ? ' selected' : ''}>${escape(item.number)} ${escape(item.heading)}</option>`).join('')}</select>
      <h3 id="source-section" tabindex="-1">${escape(s.citation)}${s.heading ? ` · ${escape(s.heading)}` : ''}</h3>
      ${act.edition?.includes('consolidat') ? `<p class="source-notice">This edition does not establish the wording in force on ${escape(question().date || 'the question date')}.</p>` : ''}
      ${citation?.subsection && !range ? '<p class="source-notice">The cited subsection could not be highlighted exactly.</p>' : ''}
      <div class="prose">${display || 'Section text is unavailable.'}</div>
      <h3>Recorded amendments</h3>${events.length ? `<ul class="event-list">${events.join('')}</ul>` : '<p class="muted">No amendment entries for this section.</p>'}
      ${act.amends ? button('source-target', 'Open principal Act', `class="outline" data-target="${escape(act.amends)}"`) : ''}
      </div>`;
    $('evidence').scrollTop = 0;
    $('source-section').focus({preventScroll: true});
  } catch {
    if (ticket === sourceTicket) $('evidence-content').innerHTML = `<p role="alert">Source text could not be loaded.</p>${button('source-target', 'Retry source', `data-target="${escape(target)}"`)}${button('back', 'Back to citations')}`;
  }
}

function navigate(next) {
  if (!dataset.questions[next]) return;
  index = next;
  notice('');
  if ($('panel-dialog').open) $('panel-dialog').close();
  renderQuestion();
  store();
  requestAnimationFrame(() => {
    $('reading').scrollTop = 0;
    if (phone.matches) window.scrollTo(0, 0);
    $('reading').querySelector('h1').focus({preventScroll: true});
  });
}

function submit() {
  const r = review();
  if (r.submittedAt) return;
  if (!reviewer) { $('profile').showModal(); return; }
  const error = validation(r, question().citations);
  $('submit-message').textContent = error;
  if (error) return;
  r.submittedAt = new Date().toISOString();
  touch();
  renderQuestion();
  $('submit-message').textContent = 'Review submitted.';
}

function download(format) {
  const data = exportData(reviewer, dataset, reviews);
  if (!data.reviews.length) return;
  const text = format === 'csv' ? toCsv(data) : JSON.stringify(data, null, 2);
  const url = URL.createObjectURL(new Blob([text], {type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = `draftly-review-${reviewer.replace(/[^a-z\d_-]/gi, '-')}.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.addEventListener('click', event => {
  const control = event.target.closest('button[data-action]');
  if (!control) return;
  const {action, id, label, target} = control.dataset;
  if (action === 'guide') { $('guide').showModal(); return; }
  if (action === 'print') { window.print(); return; }
  if (action === 'profile') { $('reviewer').value = reviewer; $('profile').showModal(); return; }
  if (action === 'close-dialog' || action === 'close-panel') { control.closest('dialog').close(); return; }
  if (!dataset) return;
  if (action === 'export') {
    const count = exportData(reviewer, dataset, reviews).reviews.length;
    $('export-info').textContent = count ? `Export ${count} reviews for ${reviewer || 'this session'}, including drafts.` : 'No reviews to export yet.';
    $('export').querySelectorAll('[data-action^=download]').forEach(item => { item.disabled = !count; });
    $('export').showModal();
  } else if (action.startsWith('download-')) download(action.slice(9));
  else if (action === 'queue' || action === 'evidence') openPanel(action, control);
  else if (action === 'question') navigate(Number(control.dataset.index));
  else if (action === 'previous' || action === 'next') navigate(index + (action === 'previous' ? -1 : 1));
  else if (action === 'source') {
    const c = question().citations.find(item => item.id === id);
    sourceOrigin = control.closest('.provision') ? null : control;
    sourceOriginId = c.id;
    openPanel('evidence', control);
    showSource(c.sectionId, c);
  } else if (action === 'source-target') showSource(target);
  else if (action === 'back') {
    showEvidence();
    if (sourceOrigin?.isConnected && !$('panel-dialog').open) sourceOrigin.focus();
    else $('evidence-content').querySelector(`[data-action="source"][data-id="${CSS.escape(sourceOriginId || '')}"]`)?.focus();
  } else if (action === 'suggest') {
    if (!reviewer) { $('profile').showModal(); return; }
    const box = document.querySelector(`[data-box="${CSS.escape(id)}"]`);
    box.hidden = false;
    box.querySelector('textarea').focus();
  } else if (action === 'submit') submit();
  else if (action === 'label' || action === 'add' || action === 'remove') {
    if (!reviewer) { $('profile').showModal(); return; }
    const r = review();
    const first = !r.updatedAt;
    if (action === 'label') {
      if (r.labels[id] === label) delete r.labels[id];
      else r.labels[id] = label;
      control.closest('.labels').querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item.dataset.label === r.labels[id])));
    } else {
      if (action === 'add') r.missing.push({id: crypto.randomUUID(), citation: '', reason: ''});
      else r.missing = r.missing.filter(m => m.id !== id);
      drawMissing();
      if (action === 'add') $('missing-items').lastElementChild.querySelector('input').focus();
      else $('question-content').querySelector('[data-action=add]').focus();
    }
    touch(first);
  }
});

document.addEventListener('input', event => {
  const input = event.target;
  if (!dataset || !reviewer || review().submittedAt) return;
  const r = review(), first = !r.updatedAt;
  const {suggestion: id, value, field} = input.dataset;
  if (input.id === 'statutes-only' || input.id === 'verdict' || value || id || field) {
    if (value) r[value] = input.value;
    if (id) r.suggestions[id] = input.value;
    if (field) r.missing.find(m => m.id === input.closest('[data-missing]').dataset.missing)[field] = input.value;
    if (value === 'verdict') $('decision-note').hidden = !r.note && !['Needs changes', 'Unsure'].includes(r.verdict);
    $('submit-message').textContent = '';
    touch(first);
  }
});

$('profile-form').addEventListener('submit', event => {
  event.preventDefault();
  const id = $('reviewer').value.trim();
  if (!id || !dataset) return;
  $('profile').close();
  openProfile(id);
});
$('filter').addEventListener('input', () => dataset && drawQueue());
$('evidence').addEventListener('change', event => {
  if (event.target.id === 'act-sections') showSource(event.target.value);
});
$('panel-dialog').addEventListener('close', restorePanel);
for (const query of [small, phone]) query.addEventListener('change', () => {
  const dialog = $('panel-dialog');
  if (dialog.open && ((dialog.firstElementChild.id === 'evidence' && !small.matches) || (dialog.firstElementChild.id === 'queue' && !phone.matches))) dialog.close();
});

try {
  const response = await fetch('data/questions.json');
  if (!response.ok) throw new Error('Could not load the question bundle');
  dataset = await response.json();
  try { reviewer = localStorage.getItem(profileKey) || ''; }
  catch { notice('Browser storage is unavailable. Keep this page open and export your work.'); }
  if (reviewer) openProfile(reviewer);
  else renderQuestion();
} catch {
  $('question-content').innerHTML = '<h1>Question data unavailable</h1><p>Run the local review server and reopen this page.</p>';
}
