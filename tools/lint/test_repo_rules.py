#!/usr/bin/env python3
"""Proves every repo rule fails on a synthetic violation and passes on a clean tree and on this repo.
  python3 -m unittest tools/lint/test_repo_rules.py -v
"""
import json, os, shutil, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
import repo_rules as rr  # noqa: E402


def git(d, *a):
    subprocess.run(['git', '-C', d, *a], check=True, capture_output=True)


class Fixture(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        git(self.d, 'init', '-q')
        self.w('CREDITS.md', '| Poly Haven | `tex/` road set, `ok_col.jpg` | CC0 |\n')
        self.w('app/src/main.js', "import { OrbitControls } from 'three/addons/controls/OrbitControls.js';\nconst t = new THREE.Timer();\n")
        self.w('app/public/tex/ok_col.jpg', 'x')
        self.w('tools/x/third_party/flip/LICENSE.md', 'BSD')
        self.w('tools/x/third_party/flip/flip.py', '')
        self.w('docs/STATUS.md', 'contact: none\n')
        self.saved = dict(rr.LIMITS)

    def tearDown(self):
        rr.LIMITS.update(self.saved)
        shutil.rmtree(self.d)

    def w(self, p, s, binary=False):
        f = os.path.join(self.d, p)
        os.makedirs(os.path.dirname(f), exist_ok=True)
        open(f, 'wb' if binary else 'w').write(s)
        git(self.d, 'add', p)

    def fails(self, only=None):
        f, _ = rr.run(self.d, only=only)
        return f

    def test_clean_fixture_passes(self):
        self.assertEqual(self.fails(), {})

    def test_size(self):
        rr.LIMITS.update(fail_bytes=1000, warn_bytes=100)   # same code path as 100 MB / 20 MB, small fixture
        self.w('app/public/data/big.bin', b'\0' * 1000, binary=True)
        self.assertIn('size', self.fails({'size'}))
        rr.LIMITS.update(fail_bytes=2000)
        f, warn = rr.run(self.d, only={'size'})
        self.assertEqual(f, {})
        self.assertTrue(any('big.bin' in x for x in warn))

    def test_size_real_100mb_sparse(self):
        p = os.path.join(self.d, 'huge.bin')
        with open(p, 'wb') as fh:
            fh.truncate(100 * 1024 * 1024)          # sparse: no 100 MB written to disk
        git(self.d, 'add', '--intent-to-add', 'huge.bin')  # tracked path without hashing the blob
        self.assertIn('size', self.fails({'size'}))

    def test_no_reference(self):
        for p in ('research/cg/REVIEW.md', 'assets/reference/user-photos/a.txt', 'work/social/x.md'):
            with self.subTest(p=p):
                self.w(p, 'x')
                self.assertIn('no-reference', self.fails({'no-reference'}))
                git(self.d, 'rm', '-q', '--cached', p)

    def test_provenance(self):
        self.w('app/public/data/photo.jpg', 'x')
        self.assertIn('provenance', self.fails({'provenance'}))
        # a path token like tools/bake/ must not cover data/bake/
        git(self.d, 'rm', '-q', '--cached', 'app/public/data/photo.jpg')
        self.w('CREDITS.md', open(os.path.join(self.d, 'CREDITS.md')).read() + 'see tools/bake/x.py\n')
        self.w('app/public/data/bake/b.webp', 'x')
        self.assertIn('provenance', self.fails({'provenance'}))
        self.w('tools/lint/provenance-allow.txt', 'app/public/data/bake/b.webp own bake\n')
        self.assertEqual(self.fails({'provenance'}), {})
        self.w('tools/lint/provenance-allow.txt', 'app/public/data/bake/b.webp\n')    # reason required
        self.assertIn('provenance', self.fails({'provenance'}))

    def test_third_party(self):
        self.w('tools/y/third_party/lib/code.py', '')
        self.assertIn('third-party', self.fails({'third-party'}))

    def test_no_mailboxes(self):
        self.w('docs/STATUS.md', 'ask agent at someone' + '@agent.qq.com\n')
        self.assertIn('no-mailboxes', self.fails({'no-mailboxes'}))
        self.w('docs/STATUS.md', 'bot 1+bot' + '@users.noreply.github.com\n')
        self.assertEqual(self.fails({'no-mailboxes'}), {})

    def test_three_api(self):
        for src in ('const c = new THREE.Clock();\n', "import { Sky } from 'three/examples/jsm/objects/Sky.js';\n"):
            with self.subTest(src=src):
                self.w('app/src/bad.js', src)
                self.assertIn('three-api', self.fails({'three-api'}))

    def test_registry_hand_edit_detected(self):
        # copy the real checker + registry into the fixture, then hand-edit one generated card
        os.makedirs(os.path.join(self.d, 'tools', 'assets'))
        shutil.copy(os.path.join(ROOT, 'tools', 'assets', 'registry_check.py'), os.path.join(self.d, 'tools', 'assets'))
        shutil.copytree(os.path.join(ROOT, 'assets', 'registry'), os.path.join(self.d, 'assets', 'registry'))
        reg = os.path.join(self.d, 'assets', 'registry', 'registry.json')
        d = json.load(open(reg))
        for a in d['assets']:            # fixture repo has none of the real commits: make every asset commit-free
            a['commit'] = '—'
        json.dump(d, open(reg, 'w'), ensure_ascii=False, indent=1)
        subprocess.run([sys.executable, 'tools/assets/registry_check.py', '--write'], cwd=self.d, capture_output=True)
        self.assertEqual(self.fails({'registry'}), {}, 'freshly generated cards must pass')
        card = os.path.join(self.d, 'assets', 'registry', d['assets'][0]['id'] + '.md')
        before = open(card, 'rb').read()
        open(card, 'a').write('\nhand edit\n')
        self.assertIn('registry', self.fails({'registry'}))
        self.assertNotEqual(open(card, 'rb').read(), before, 'checker must restore the tree as found, not rewrite it')


class RealRepo(unittest.TestCase):
    def test_main_passes(self):
        f, _ = rr.run(ROOT)
        self.assertEqual(f, {}, json.dumps(f, ensure_ascii=False, indent=1)[:3000])

    def test_tree_untouched(self):
        st = subprocess.run(['git', '-C', ROOT, 'status', '--porcelain', '--', 'assets/registry'], capture_output=True, text=True).stdout
        rr.run(ROOT, only={'registry'})
        st2 = subprocess.run(['git', '-C', ROOT, 'status', '--porcelain', '--', 'assets/registry'], capture_output=True, text=True).stdout
        self.assertEqual(st, st2)


if __name__ == '__main__':
    unittest.main()
