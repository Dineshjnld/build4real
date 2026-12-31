from unittest import TestCase, main
from unittest.mock import Mock, patch
from render_demo import hosted_host, main as launch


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

    def test_launch_keeps_the_feed_off_the_readiness_path(self):
        settings = {
            "B4R_RENDER": "1",
            "RENDER_EXTERNAL_HOSTNAME": "app.onrender.com",
            "B4R_DB": "account-database",
            "B4R_FEED_DB": "feed-database",
        }
        catalog = Mock()
        with patch.dict("os.environ", settings, clear=True), \
             patch.dict("sys.modules", {"referral_catalog": catalog}), \
             patch("render_demo.tls_database_url", return_value="account-database"), \
             patch("render_demo.subprocess.Popen") as worker, \
             patch("render_demo.os.execvpe") as server:
            launch()
        catalog.update.assert_not_called()
        self.assertEqual(worker.call_args.args[0], ["python3", "hosted_jobs.py"])
        self.assertEqual(worker.call_args.kwargs["env"], {"B4R_FEED_DB": "feed-database"})
        self.assertEqual(server.call_args.args[2]["B4R_DB"], "account-database")
        self.assertNotIn("B4R_FEED_DB", server.call_args.args[2])


if __name__ == "__main__":
    main()
