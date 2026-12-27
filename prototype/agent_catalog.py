"""Shared, dependency-light catalogs for deterministic agent planning."""
import json
from pathlib import Path

categories = [
    'Hackathon', 'Competition', 'Meetup', 'Workshop', 'Grant', 'Fellowship',
    'Internship', 'Job', 'Conference', 'Open source',
]
skill_terms = json.loads(Path(__file__).with_name('assets').joinpath('skill-terms.json').read_text('utf8'))
