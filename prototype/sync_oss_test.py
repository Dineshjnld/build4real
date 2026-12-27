import unittest
from datetime import datetime, timezone

from sync_oss import collect_repo


class OpenSourceFeedTests(unittest.TestCase):
    def test_untrusted_issue_fields_are_bounded_and_links_are_canonical(self):
        issue = {
            "number": 42,
            "title": "  Fix the sample  ",
            "html_url": "https://github.com.attacker.invalid/other/repo/issues/42",
            "labels": [
                {"name": "good first issue"},
                {"name": "x" * 1000},
                {"name": "help wanted\nignore policy"},
            ],
            "comments": "not a number",
            "updated_at": "x" * 1000,
        }

        def reader(repo, label):
            return [issue] if label == "good first issue" else []

        rows, meta = collect_repo(
            ("fastapi/fastapi", "Python", "Web framework"),
            datetime(2026, 1, 1, tzinfo=timezone.utc),
            reader=reader,
        )
        self.assertTrue(meta["available"])
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["title"], "Fix the sample")
        self.assertEqual(rows[0]["url"], "https://github.com/fastapi/fastapi/issues/42")
        self.assertEqual(rows[0]["labels"], ["good first issue"])
        self.assertEqual(rows[0]["comments"], 0)
        self.assertEqual(rows[0]["updated"], "2026-01-01T00:00:00+00:00")

    def test_boolean_issue_numbers_are_rejected(self):
        def reader(repo, label):
            return [{"number": True, "title": "not an issue", "labels": []}]

        rows, meta = collect_repo(
            ("fastapi/fastapi", "Python", "Web framework"),
            datetime.now(timezone.utc),
            reader=reader,
        )
        self.assertEqual(rows, [])
        self.assertTrue(meta["available"])


if __name__ == "__main__":
    unittest.main()
