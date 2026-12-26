import unittest

from fork_ci_audit import results


class NightlyEvidence(unittest.TestCase):
    def test_only_completed_files_in_their_own_package(self):
        log = """2026-12-26T10:36:02Z ##[group]apps/web tests (web)
 ✓  browser (chromium)  src/render.browser.test.tsx (2 tests)
 Test Files  1 passed (1)
##[endgroup]
 ✓ src/ignored.test.ts (1 test)
##[group]apps/mobile tests (other)
 ✓  react  src/render.browser.test.tsx (2 tests)
 ❯ src/error.test.ts (1 test | 1 failed)
 Test Files  1 failed | 1 passed (2)
##[endgroup]"""
        self.assertEqual(results(log), {
            'apps/web/src/render.browser.test.tsx', 'apps/mobile/src/render.browser.test.tsx',
            'apps/mobile/src/error.test.ts',
        })
        with self.assertRaises(ValueError):
            results(log.replace('❯', '?'))
        with self.assertRaises(ValueError):
            results('')


if __name__ == '__main__':
    unittest.main()
