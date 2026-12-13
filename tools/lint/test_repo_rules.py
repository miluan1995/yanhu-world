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

    def test_default_on(self):   # stab-1: features on for players / off in gate shots
        Q = "const Q = new URLSearchParams(location.search), _IS_SHOT = !!(Q.get('cam') || Q.get('lookdev') || Q.get('shot'));\n"
        for src in (Q + "const A = Q.get('a') === '1' || (!_IS_SHOT && Q.get('a') !== '0');\n",
                    Q + "export const B = _IS_SHOT ? Q.get('b') === '1' : Q.get('b') !== '0';\n",
                    Q + "export const K = _IS_SHOT ? 'slice' : 'all';\n",
                    "export const g = (Q) => { return !(Q.get('cam') || Q.get('shot')); };\n"):
            with self.subTest(src=src[-60:]):
                self.w('app/src/bad.js', src)
                self.assertIn('default-on', self.fails({'default-on'}))
        self.w('app/src/bad.js', Q + "const A = Q.get('a') === '1';\nexport const FROZEN = !!(Q.get('cam'));\n")
        self.assertEqual(self.fails({'default-on'}), {})

    def test_registry_hand_edit_detected(self):
        # copy the real checker + registry into the fixture, then hand-edit one generated card
        os.makedirs(os.path.join(self.d, 'tools', 'assets'))
        for x in ('registry_check.py', 'dims-allow.txt'):
            shutil.copy(os.path.join(ROOT, 'tools', 'assets', x), os.path.join(self.d, 'tools', 'assets'))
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

    # ---- rules-checks-2 ----
    def warns(self, rule):
        f, w = rr.run(self.d, only={rule})
        return f, [x for x in w if x.startswith(rule)]

    def test_win_node(self):
        self.w('tools/bake/ok.mjs', "import fs from 'node:fs';\nimport { boot } from './nodeenv.mjs';\n"
               "const T = await import(pathToFileURL(path.join(APP, 'node_modules/three/build/three.module.js')).href);\n"
               "const m = await import('three');\nconst t = fs.mkdtempSync(path.join(os.tmpdir(), 'x-'));\n"
               "fs.symlinkSync(a, b, 'junction');\n// import(APP + '/x.js') in a comment is fine\n")
        self.assertEqual(self.warns('win-node'), ({}, []), 'Windows-safe script must be clean')
        self.w('tools/bake/bad.mjs', "const T = await import(APP + '/node_modules/three/build/three.module.js');\n"
               "const tmp = fs.mkdtempSync('/tmp/yhsrc-');\nfs.symlinkSync(APP + '/node_modules', tmp + '/node_modules');\n")
        f, w = self.warns('win-node')
        self.assertEqual(f, {})
        self.assertEqual(len(w), 3, w)
        self.w('tools/bake/broken.mjs', "const m = await import('D:\\\\hark\\\\app\\\\src\\\\x.js');\n")
        self.assertIn('win-node', self.warns('win-node')[0])
        # outside tools/bake only when marked for the Windows agents
        self.w('tools/other/run.mjs', "const T = await import(APP + '/x.js');\n")
        self.assertFalse(any('tools/other' in x for x in self.warns('win-node')[1]))
        self.w('tools/other/run.mjs', "// agent: windows (GPU3)\nconst T = await import(APP + '/x.js');\n")
        self.assertTrue(any('tools/other' in x for x in self.warns('win-node')[1]))

    def _registry(self, assets):
        self.w('assets/registry/registry.json', json.dumps({'schema': 'yanhu-asset/1', 'assets': assets}))

    def test_flag_off(self):
        self.w('app/src/old.js', 'export const o = 1;\n')
        git(self.d, '-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-qm', 'base')
        os.environ['REPO_RULES_BASE'] = 'HEAD'
        try:
            self._registry([{'id': 'fu.h', 'status': 'research', 'sources': [{'path': 'app/src/modules/hydrant.js'}]},
                            {'id': 'fu.o', 'status': 'branch_only', 'sources': [{'path': 'app/src/old.js'}]}])
            self.w('app/src/modules/hydrant.js', 'export const h = 1;\n')
            self.w('app/src/main.js', "import './old.js';\nif (q.get('hyd') === '1') (await import('./modules/hydrant.js')).h;\n")
            self.assertEqual(self.warns('flag-off'), ({}, []), 'flag-gated dynamic import is the right pattern')
            self.w('app/src/main.js', "import './old.js';\nimport { h } from './modules/hydrant.js';\n")
            f, w = self.warns('flag-off')
            self.assertEqual(f, {})
            self.assertEqual(len(w), 1, w)                    # old.js existed on the base: not flagged
            self.assertIn('hydrant.js', w[0])
            self.w('app/src/main.js', "import './old.js';\nimport { x } from './mid.js';\n")    # reached transitively
            self.w('app/src/mid.js', "export { h as x } from './modules/hydrant.js';\n")
            self.assertEqual(len(self.warns('flag-off')[1]), 1)
            # default-on dynamic import (?m3jf !== '0') of a module that statically imports the new one: flagged (pilot r52)
            self.w('app/src/main.js', "import './old.js';\nif (q.get('m3jf') !== '0') (await import('./mid.js')).x;\n")
            self.assertEqual(len(self.warns('flag-off')[1]), 1)
            self.w('app/src/main.js', "import './old.js';\nif (q.get('sl') === '1') (await import('./mid.js')).x;\n")
            self.assertEqual(self.warns('flag-off')[1], [], 'opt-in path is not the default path')
            self._registry([{'id': 'fu.h', 'status': 'live_main', 'sources': [{'path': 'app/src/modules/hydrant.js'}]}])
            self.assertEqual(self.warns('flag-off')[1], [], 'live_main modules may load by default')
        finally:
            del os.environ['REPO_RULES_BASE']

    def test_credits_dirs(self):
        self.assertEqual(len(self.warns('credits-dirs')[1]), 1)   # the fixture's own `tex/` row is a whole directory
        self.w('app/public/data/bake/b.webp', 'x')
        self.w('CREDITS.md', '| ours | own bakes `data/bake/` | MIT |\n| PH | `tex/*.jpg` | CC0 |\n'
               '| doc | `tools/cine/` (no app/public dir) and https://example.com/a/b/ and ?face50=1 | MIT |\n')
        f, w = self.warns('credits-dirs')
        self.assertEqual(f, {})
        self.assertEqual(len(w), 2, w)                         # data/bake/ dir + tex/*.jpg glob; URL/tools/query ignored
        self.w('tools/lint/credits-dir-allow.txt', 'data/bake/ own Blender bakes only\n')
        self.assertEqual(len(self.warns('credits-dirs')[1]), 1)
        self.w('tools/lint/credits-dir-allow.txt', 'data/bake/\n')
        self.assertIn('credits-dirs', self.warns('credits-dirs')[0])   # reason required

    def test_registry_dims_source(self):
        sys.path.insert(0, os.path.join(ROOT, 'tools', 'assets'))
        import registry_check as rc
        base = {'id': 'fu.h', 'dims': {'h': 0.9, 'r': 0.1}, 'spec': []}
        self.assertTrue(rc.dims_errors(base, {}), 'numbers with no source must fail')
        self.assertTrue(rc.dims_errors(dict(base, spec=['typical hydrant, from memory']), {}))
        for ok in (dict(base, spec=['GB 4452-2011 SS100/65']), dict(base, spec=['外露高度 0.9 m 【估】']),
                   dict(base, dims={'h': 0.9, 'note': '【待确认】'}), dict(base, dims_source='vendor sheet p.3'),
                   dict(base, dims={'profile': 'CN half-battered'}), dict(base, dims=None)):
            with self.subTest(ok=ok):
                self.assertEqual(rc.dims_errors(ok, {}), [])
        self.assertEqual(rc.dims_errors(base, {'fu.h': 'grandfathered: reason'}), [])
        self.assertTrue(rc.dims_errors(base, {'fu.h': ''}), 'allow line needs a reason')


class DraftCheck(unittest.TestCase):
    """tools/lint/draft_check.py against a local bare 'origin' (no network)."""
    def setUp(self):
        import draft_check
        self.dc = draft_check
        self.t = tempfile.mkdtemp()
        self.origin, self.repo = os.path.join(self.t, 'o.git'), os.path.join(self.t, 'r')
        subprocess.run(['git', 'init', '-q', '--bare', self.origin], check=True)
        subprocess.run(['git', 'clone', '-q', self.origin, self.repo], check=True, capture_output=True)
        c = ['-c', 'user.email=t@example.com', '-c', 'user.name=t']
        env1 = {**__import__('os').environ, 'GIT_AUTHOR_DATE': '2026-12-07T12:00:00Z', 'GIT_COMMITTER_DATE': '2026-12-07T12:00:00Z'}
        subprocess.run(['git', '-C', self.repo, *c, 'commit', '-q', '--allow-empty', '-m', 'a'], check=True, capture_output=True, env=env1)
        git(self.repo, 'push', '-q', 'origin', 'HEAD:refs/heads/bake-9')
        self.pushed = subprocess.run(['git', '-C', self.repo, 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()
        env2 = {**__import__('os').environ, 'GIT_AUTHOR_DATE': '2026-12-07T12:01:00Z', 'GIT_COMMITTER_DATE': '2026-12-07T12:01:00Z'}
        subprocess.run(['git', '-C', self.repo, *c, 'commit', '-q', '--allow-empty', '-m', 'b'], check=True, capture_output=True, env=env2)     # local only
        self.local = subprocess.run(['git', '-C', self.repo, 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()

    def tearDown(self):
        shutil.rmtree(self.t)

    def run_on(self, text, name='d.md'):
        p = os.path.join(self.t, name)
        open(p, 'w').write(text)
        return self.dc.check([p], self.repo)[0]

    def test_good_draft_passes(self):
        txt = (f'Subject: [网上运城] bake\n\ngit fetch origin bake-9 && git checkout {self.pushed[:7]}\nbranch: bake-9 @ {self.pushed}\n'
               'Create your own: git checkout -b gpu3-out, git push origin gpu3-result\n'
               'wallet 0x5194a1b2c3d4e5f60718293a4b5c6d7e8f901ddf, colour #a1b2c3d4, date 20261207, run 47676109388\n'
               'geo.bin sha 4f642bf6aa, Gmail 1a24686f2270334c, sha256 9f86d081884c7d65\nbranch protection is on for main\n')
        self.assertEqual(self.run_on(txt), [])

    def test_unpushed_commit_and_branch_fail(self):
        m = self.run_on(f'please checkout {self.local[:9]} on branch pilot/r40 (origin/bake-10)\n')
        self.assertEqual(len(m), 3, m)
        self.assertTrue(any(self.local[:9] in x for x in m))
        self.assertTrue(any('pilot/r40' in x for x in m) and any('bake-10' in x for x in m))

    def test_eml_and_ignore_marker(self):
        eml = ('From: a@example.com\nSubject: task\nContent-Type: text/plain; charset=utf-8\n'
               'Content-Transfer-Encoding: quoted-printable\n\ncheckout ' + self.local[:8] + '\n'
               'old note deadbeef12 draft-check: ignore\n')
        m = self.run_on(eml, 'd.eml')
        self.assertEqual(len(m), 1, m)
        self.assertIn(self.local[:8], m[0])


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
