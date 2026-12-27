import os
import unittest
from unittest.mock import patch

from map_planner import gemini_model


class MapPlannerCredentialTests(unittest.TestCase):
    def test_gemini_key_is_bound_to_model_without_mutating_process_environment(self):
        captured = {}

        class FakeGemini:
            def __init__(self, **kwargs):
                captured.update(kwargs)

        with patch.dict(os.environ, {'GOOGLE_API_KEY': 'existing-process-value'}, clear=False):
            before = os.environ.copy()
            gemini_model('request-specific-key', FakeGemini)
            self.assertEqual(os.environ, before)

        self.assertEqual(captured, {
            'model': 'gemini-2.5-flash',
            'client_kwargs': {'api_key': 'request-specific-key'},
        })


if __name__ == '__main__':
    unittest.main()
