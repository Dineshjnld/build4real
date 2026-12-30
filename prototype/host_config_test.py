from unittest import TestCase, main
from unittest.mock import patch
from render_demo import hosted_host


class HostedTests(TestCase):
    def host(self, **env):
        with patch.dict("os.environ", {"B4R_RENDER": "1", **env}, clear=True):
            return hosted_host()

    def test_valid(self):
        self.assertEqual(self.host(B4R_SELF_HOST="city.example.org"), "city.example.org")
        self.assertEqual(self.host(RENDER_EXTERNAL_HOSTNAME="app.onrender.com"), "app.onrender.com")

    def test_reject(self):
        for value in ("localhost", "evil.com:8080", "-a.org", "https://a.org", "user@a.org", "a.org/path", "*.org", "127.0.0.1"):
            with self.subTest(value=value), self.assertRaises(RuntimeError):
                self.host(B4R_SELF_HOST=value)
        with self.assertRaises(RuntimeError):
            self.host(B4R_SELF_HOST="another.org", RENDER_EXTERNAL_HOSTNAME="app.onrender.com")


if __name__ == "__main__":
    main()
