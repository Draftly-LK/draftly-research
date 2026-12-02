"""Build the local statutory annotation workspace, optionally serving it on loopback."""

import argparse
import csv
import hashlib
import json
import re
import shutil
from collections import defaultdict
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


APP = Path(__file__).resolve().parent
ROOT = APP.parents[1]
INPUT = APP.parent / 'data'
BENCHMARK = ROOT / 'data/evaluvation/statutory-qa-v1'
OUTPUT = APP / 'dist'
ROLES = ('indispensable', 'supporting', 'background')


def rows(path):
    with path.open(encoding='utf-8') as source:
        return [json.loads(line) for line in source if line.strip()]


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


def pinpoint(provision, nodes):
    """Use exact subsection structure; use a unique verbatim excerpt as a fallback."""
    excerpt = provision['relevant_excerpt']
    parts = re.findall(r'\(([\w]+)\)', provision['subsection'] or '')
    path = '/'.join(f"{'sub' if i == 0 else 'para'}-{part}" for i, part in enumerate(parts))
    for node in nodes:
        if parts and node['path_label'] == path and node['text']:
            return {'id': node['node_id'], 'text': node['text']}
    return {'id': None, 'text': excerpt} if excerpt else None


def build():
    corpus = INPUT / 'corpus'
    fingerprint = load(corpus / 'manifest.json')['corpus_fingerprint']
    draft_path = INPUT / 'qa/proposed-gold.jsonl'
    acts = {row['act_id']: row for row in rows(corpus / 'acts.jsonl')}
    sections = {row['section_id']: row for row in rows(corpus / 'sections.jsonl')}
    nodes = defaultdict(list)
    for row in rows(corpus / 'provisions.jsonl'):
        nodes[row['section_id']].append(row)
    amendment_index = defaultdict(set)
    for edge in rows(corpus / 'edges.jsonl'):
        if edge['relation'] == 'amends' and edge['src'] in sections and edge['dst'] in sections:
            if sections[edge['src']]['act_kind'] == 'amendment' and sections[edge['dst']]['act_kind'] == 'principal':
                amendment_index[edge['dst']].add(edge['src'])
    with (ROOT / 'data/legal-sources/manifests/source-registry.csv').open(encoding='utf-8-sig', newline='') as source:
        urls = {row['source_id']: row['preferred_source_url'] for row in csv.DictReader(source)
                if urlsplit(row['preferred_source_url']).scheme in {'http', 'https'}}

    questions = []
    for row in rows(draft_path):
        matter_id = row['benchmark_matter_id']
        question_id = row['benchmark_question_id']
        candidate = next(q for q in load(BENCHMARK / f'candidates/matters/{matter_id}.json')['questions']
                         if q['benchmark_question_id'] == question_id)
        question = candidate['question_original'] or candidate['question_normalized']
        background = candidate['effective_background_original'] or candidate['effective_background_normalized']
        if not (question or '').strip() or not (background or '').strip():
            raise ValueError(f'{question_id} requires both a scenario and a question')
        legal_map = load(BENCHMARK / f'annotations/matters/{matter_id}/legal-map.json')
        records = {p['provision_id']: p for p in legal_map['provisions']}
        annotation = row['legal_map']
        roles = {key: role for role in ROLES for key in annotation[f'{role}_provision_ids']}
        for claim in annotation['answer_claims']:
            for key in claim['supporting_provision_ids']:
                roles.setdefault(key, None)
        citations = []
        for key, role in roles.items():
            p = records[key]
            section = sections[p['section_id']]
            subsection = p['subsection'] or ''
            suffix = re.sub(rf"^{re.escape(str(section['section_number']))}(?=\s*\(|$)", '', subsection).strip()
            citations.append({
                'id': key, 'sectionId': section['section_id'], 'actId': section['act_id'],
                'citation': section['citation'] + suffix,
                'excerpt': p['relevant_excerpt'], 'pinpoint': pinpoint(p, nodes[section['section_id']]),
                'subsection': p['subsection'], 'agentLabel': role, 'reason': p.get('why_relevant'),
                'verifier': p.get('verifier_note'),
            })
        citations.sort(key=lambda c: (c['actId'], c['sectionId'], c['subsection'] or '', c['id']))
        questions.append({
            'id': question_id, 'matter': matter_id, 'date': row['matter_reference_date'],
            'session': row['exam_session'], 'question': question, 'background': background,
            'facts': [{'id': f['fact_id'], 'text': f['fact']} for f in annotation['enrichment']['added_facts']],
            'answer': annotation['gold_answer_draft'], 'citations': citations,
            'claims': [{'id': c['claim_id'], 'type': c['claim_type'], 'text': c['claim_text'],
                        'citations': c['supporting_provision_ids'], 'facts': c['supporting_fact_ids']}
                       for c in annotation['answer_claims']],
            'agentBlocker': row['block_reason'],
        })
    if len(questions) != 144 or len({q['id'] for q in questions}) != len(questions):
        raise ValueError('Expected 144 distinct Tier A questions')

    by_act = defaultdict(list)
    for section in sections.values():
        events = []
        for event in section['amendment_events']:
            instrument = event['instrument']
            candidate = f"{instrument}/s{event['amending_section']}"
            events.append({**event, 'target': candidate if candidate in sections else None,
                           'hasAct': instrument in acts})
        by_act[section['act_id']].append({
            'id': section['section_id'], 'number': section['section_number'], 'heading': section['heading'],
            'citation': section['citation'], 'body': section['body'], 'events': events,
            'linked': sorted(amendment_index[section['section_id']]),
        })
    data = OUTPUT / 'data'
    (data / 'acts').mkdir(parents=True, exist_ok=True)
    for key, act in acts.items():
        write(data / 'acts' / f'{key}.json', {
            'id': key, 'title': act['title'], 'label': act['label'],
            'edition': act['edition_kind'], 'publisher': act['edition_publisher'],
            'amends': act['amends_act_id'], 'source': urls.get(act['source_id']), 'sections': by_act[key],
        })
    write(data / 'questions.json', {
        'fingerprint': fingerprint, 'draftVersion': hashlib.sha256(draft_path.read_bytes().replace(b'\r\n', b'\n')).hexdigest(),
        'guidelineVersion': '1', 'questions': questions,
    })
    for name in ('index.html', 'styles.css', 'startup.js', 'app.js', 'review.js'):
        shutil.copyfile(APP / name, OUTPUT / name)
    print(f'Built {len(questions)} questions and {len(acts)} instruments in {OUTPUT}', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--serve', action='store_true')
    parser.add_argument('--port', type=int, default=8767)
    args = parser.parse_args()
    build()
    if args.serve:
        handler = partial(SimpleHTTPRequestHandler, directory=str(OUTPUT))
        with ThreadingHTTPServer(('127.0.0.1', args.port), handler) as server:
            print(f'Open http://127.0.0.1:{args.port}/', flush=True)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass
