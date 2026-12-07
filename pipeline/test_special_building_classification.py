"""Regression tests for conservative special-building classification."""
import ast
import pathlib
import unittest

SOURCE = pathlib.Path(__file__).with_name("build_city.py").read_text(encoding="utf-8")
TREE = ast.parse(SOURCE)

def load_function(name):
    node = next(n for n in TREE.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name == name)
    module = ast.Module(body=[node], type_ignores=[])
    namespace = {}
    exec(compile(module, "build_city.py", "exec"), namespace)
    return namespace[name]

class SpecialBuildingClassificationTests(unittest.TestCase):
    def test_untagged_large_low_building_is_candidate_only(self):
        candidate = load_function("is_untagged_shed_candidate")
        self.assertTrue(candidate({"fn": "", "a": 2400, "h": 12}))
        self.assertFalse(candidate({"fn": "industrial", "a": 2400, "h": 12}))
        self.assertFalse(candidate({"fn": "", "a": 1900, "h": 12}))
        self.assertFalse(candidate({"fn": "", "a": 2400, "h": 14}))

    def test_ambiguous_shed_heuristic_does_not_assign_industrial_class(self):
        node = next(n for n in TREE.body if isinstance(n, ast.FunctionDef) and n.name == "bclass")
        source = ast.get_source_segment(SOURCE, node)
        self.assertNotIn("return 'shed'", source)
        self.assertIn("return None", source)

if __name__ == "__main__":
    unittest.main()
