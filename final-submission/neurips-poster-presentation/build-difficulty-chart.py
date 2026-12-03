"""Draw C@20 by bundle size (test split) as a print-scale SVG for the poster.

Reads the per-question scores of the seven main-test systems and fails if the
bucket sizes or ranges drift from the paper's Section 4 text.
"""
from pathlib import Path
from collections import defaultdict
import json

ROOT = Path(__file__).resolve().parent
METRICS = (ROOT.parents[1] / 'data' / 'evaluvation' / 'statutory-qa-v1' / 'experiments'
           / 'metrics' / 'main-test')
SYSTEMS = ['S1_bm25', 'S2_bm25f', 'S3_dense', 'S4_hybrid_rrf',
           'S5_hybrid_rerank', 'S6_hier', 'S7_bundle']
OURS = 'S7_bundle'
BUCKETS = [(1, '1 section'), (2, '2 sections'), (3, '3 sections'), (4, '4+ sections')]
# Paper Section 4: question counts and C@20 range across the seven systems.
PAPER = {1: (3, 0.33, 1.0), 2: (12, 0.25, 0.67), 3: (5, 0.2, 0.4), 4: (20, 0.0, 0.0)}

INK, MUTED, BLUE, GREY, RANGE, GRID = '#0a1f3d', '#526477', '#174b72', '#6f7d8b', '#c9d2db', '#e4e8ec'
PT = 0.3528  # mm per point; the SVG is drawn in mm at print size


def scores():
    table = {}
    for system in SYSTEMS:
        buckets = defaultdict(list)
        path = METRICS / f'{system}.per-question.jsonl'
        for line in path.read_text(encoding='utf-8').splitlines():
            row = json.loads(line)
            buckets[min(row['n_ind'], 4)].append(row['complete@20'])
        table[system] = {b: (len(v), sum(v) / len(v)) for b, v in buckets.items()}
    for b, (n, low, high) in PAPER.items():
        counts = {table[s][b][0] for s in SYSTEMS}
        values = [table[s][b][1] for s in SYSTEMS]
        assert counts == {n}, f'bucket {b}: question counts {counts} != {n}'
        assert abs(min(values) - low) < 0.005 and abs(max(values) - high) < 0.005, \
            f'bucket {b}: range {min(values):.3f}-{max(values):.3f} != paper {low}-{high}'
    return table


def text(x, y, s, size, fill=INK, anchor='start', weight='400'):
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size * PT:.2f}" fill="{fill}" '
            f'text-anchor="{anchor}" font-weight="{weight}">{s}</text>')


def draw(table):
    width, x0, x1 = 270, 64, 252
    top, step = 20, 18.5
    height = top + step * len(BUCKETS) + 14
    sx = lambda v: x0 + (x1 - x0) * v
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
           f'width="{width}mm" height="{height}mm" font-family="Arial, Helvetica, sans-serif">']
    # Legend: identity is carried by labels as well as colour.
    out.append(f'<rect x="{x0}" y="3" width="16" height="4" rx="2" fill="{RANGE}"/>')
    out.append(text(x0 + 19, 7, 'range across all seven systems', 16, MUTED))
    out.append(f'<circle cx="{x0 + 112}" cy="5" r="2.6" fill="{BLUE}"/>')
    out.append(text(x0 + 117, 7, 'Hierarchical + bundle (ours)', 16, MUTED))
    axis_y = top + step * len(BUCKETS) - 6
    for tick in (0, 0.25, 0.5, 0.75, 1.0):
        x = sx(tick)
        out.append(f'<line x1="{x:.1f}" y1="{top - 6}" x2="{x:.1f}" y2="{axis_y}" stroke="{GRID}" stroke-width="0.35"/>')
        out.append(text(x, axis_y + 6, f'{tick:g}', 16, MUTED, 'middle'))
    out.append(text((x0 + x1) / 2, axis_y + 12.5, 'C@20 (share of questions with every indispensable section in the top 20)', 16, MUTED, 'middle'))
    for i, (b, label) in enumerate(BUCKETS):
        y = top + step * i
        n = table[OURS][b][0]
        values = [table[s][b][1] for s in SYSTEMS]
        low, high, ours = min(values), max(values), table[OURS][b][1]
        out.append(text(0, y + 1.5, label, 19, INK, weight='700'))
        out.append(text(0, y + 7.5, f'{n} questions', 16, MUTED))
        out.append(f'<rect x="{sx(low) - 2:.1f}" y="{y - 2.6:.1f}" width="{sx(high) - sx(low) + 4:.1f}" '
                   f'height="5.2" rx="2.6" fill="{RANGE}"/>')
        if high > low:
            out.append(text(sx(low) - 4, y + 1.8, f'{low:.2f}', 16, GREY, 'end'))
            out.append(text(sx(high) + 4, y + 1.8, f'{high:.2f}', 16, GREY))
        else:
            out.append(text(sx(high) + 6, y + 1.8, f'all seven: {high:.2f}', 16, GREY))
        out.append(f'<circle cx="{sx(ours):.1f}" cy="{y}" r="2.6" fill="{BLUE}" stroke="#fff" stroke-width="0.7"/>')
        if low < ours < high:
            out.append(text(sx(ours), y - 4.5, f'{ours:.2f}', 16, BLUE, 'middle', '700'))
    out.append('</svg>')
    (ROOT / 'difficulty-chart.svg').write_text('\n'.join(out), encoding='utf-8')


if __name__ == '__main__':
    data = scores()
    draw(data)
    for b, label in BUCKETS:
        print(label.ljust(12), {s: round(data[s][b][1], 3) for s in SYSTEMS})
    print('Wrote', ROOT / 'difficulty-chart.svg')
