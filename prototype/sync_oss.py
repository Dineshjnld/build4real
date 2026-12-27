"""Index real open good-first-issue / help-wanted GitHub issues from curated OSS & civic repos."""
import json
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote
from urllib.request import HTTPRedirectHandler, Request, build_opener

from feed_store import publish

assets = Path(__file__).with_name('assets')
destination = assets / 'oss-issues.json'

CURATED_REPOS = [
    ('fastapi/fastapi', 'Python', 'Web framework'),
    ('tokio-rs/axum', 'Rust', 'Web framework'),
    ('pydantic/pydantic', 'Python', 'Data validation'),
    ('facebook/react', 'React', 'UI library'),
    ('mozilla/pdf.js', 'JavaScript', 'Civic / open web'),
    ('open-telemetry/opentelemetry-python', 'Python', 'Observability'),
    ('astral-sh/ruff', 'Rust', 'Developer tooling'),
    ('storybookjs/storybook', 'TypeScript', 'UI tooling'),
]

LABELS = ('good first issue', 'help wanted')


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def fetch_issues(repo, label):
    url = (
        f'https://api.github.com/repos/{repo}/issues'
        f'?state=open&labels={quote(label)}&per_page=8&sort=updated&direction=desc'
    )
    headers = {
        'User-Agent': 'Build4Real-OSS-Sync/1.0',
        'Accept': 'application/vnd.github+json',
    }
    token = os.environ.get('GITHUB_TOKEN', '').strip()
    if token:
        headers['Authorization'] = f'Bearer {token}'
    req = Request(url, headers=headers)
    with build_opener(NoRedirect()).open(req, timeout=12) as resp:
        raw = resp.read(2 * 1024 * 1024 + 1)
        if len(raw) > 2 * 1024 * 1024:
            raise ValueError('Response too large')
        data = json.loads(raw)
        if not isinstance(data, list) or len(data) > 8:
            raise ValueError('Unexpected GitHub response format')
        return data


def collect_repo(entry, now, reader=fetch_issues):
    repo, primary_skill, category = entry
    seen = {}
    errors = []
    for label in LABELS:
        try:
            items = reader(repo, label)
        except Exception as exc:
            errors.append(type(exc).__name__)
            continue
        for item in items:
            if not isinstance(item, dict) or 'pull_request' in item:
                continue
            number = item.get('number')
            title = item.get('title')
            if (type(number) is not int or number <= 0 or number > 2**31 - 1
                    or not isinstance(title, str)):
                continue
            title = title.strip()
            if not title or len(title) > 180 or any(ord(ch) < 32 for ch in title):
                continue
            labels = item.get('labels')
            if not isinstance(labels, list):
                labels = []
            issue_labels = []
            for label_item in labels:
                name = label_item.get('name') if isinstance(label_item, dict) else None
                if (isinstance(name, str) and name.strip() and len(name.strip()) <= 60
                        and not any(ord(ch) < 32 for ch in name)):
                    issue_labels.append(name.strip())
                    if len(issue_labels) == 6:
                        break
            comments = item.get('comments')
            if type(comments) is not int or comments < 0:
                comments = 0
            updated = item.get('updated_at')
            if not isinstance(updated, str) or len(updated) > 40:
                updated = now.isoformat()
            seen[number] = {
                'id': f'{repo}#{number}',
                'repo': repo,
                'number': number,
                'title': title[:180],
                'skill': primary_skill,
                'category': category,
                'labels': issue_labels,
                'comments': comments,
                'updated': updated,
                'url': f'https://github.com/{repo}/issues/{number}',
                'feed': repo,
                'checked': now.isoformat(),
                'source': 'GitHub',
            }
    available = len(seen) > 0 or len(errors) < len(LABELS)
    meta = {'repo': repo, 'available': available, 'count': len(seen)}
    if not available:
        meta['reason'] = errors[0] if errors else 'Unavailable'
    return list(seen.values()), meta


def snapshot(reader=fetch_issues):
    now = datetime.now(timezone.utc)
    with ThreadPoolExecutor(max_workers=4) as pool:
        parts = list(pool.map(lambda entry: collect_repo(entry, now, reader=reader), CURATED_REPOS))
    issues = [issue for batch, _ in parts for issue in batch]
    issues.sort(key=lambda x: x.get('updated', ''), reverse=True)
    repos = [meta for _, meta in parts]
    return {'checked': now.isoformat(), 'repos': repos, 'issues': issues}


def sync_oss():
    data = snapshot()
    failed = {r['repo'] for r in data['repos'] if not r['available']}
    publish(destination, data, 'issues', failed)
    return {'total': len(data['issues']), 'repos': data['repos']}


if __name__ == '__main__':
    print(sync_oss())
