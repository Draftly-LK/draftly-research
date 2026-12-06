"""Run the legacy bundle build (qa/application/build.py) into another directory.

Phase 06 reuses the legacy data preparation instead of reconstructing the dataset
(DATABASE_DESIGN.md section 6, step 1). build.py is imported unchanged; only its
OUTPUT directory is redirected, so qa/application/dist is never touched.

Usage: python -B legacy_bundle.py --out <empty directory>
"""

import argparse
import importlib.util
import sys
from pathlib import Path

LEGACY = Path(__file__).resolve().parents[3] / 'application' / 'build.py'


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    out = args.out.resolve()
    if out.exists() and any(out.iterdir()):
        print(f'error: output directory is not empty: {out}', file=sys.stderr)
        return 2
    spec = importlib.util.spec_from_file_location('legacy_build', LEGACY)
    if spec is None or spec.loader is None:
        print(f'error: cannot load {LEGACY}', file=sys.stderr)
        return 2
    build = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(build)
    build.OUTPUT = out
    build.build()
    return 0


if __name__ == '__main__':
    sys.exit(main())
