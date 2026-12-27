"""Dependency-light dispatch for deterministic and optional provider-backed paths."""
import asyncio
import json
import re
from pathlib import Path

from agent_catalog import categories, skill_terms
from local_shortlist import phrases, workflow as shortlist_workflow

cities = json.loads(Path(__file__).with_name('assets').joinpath('hubs.json').read_text('utf8'))
local_graph = shortlist_workflow(cities)


async def offline_shortlist(query):
    if not isinstance(query, str) or not 1 <= len(query.strip()) <= 200:
        raise ValueError()
    return (await local_graph.ainvoke({'query': query.casefold()}))['result']


def resolve_city(query):
    normalized = query.casefold().replace('bangalore', 'bengaluru').replace('vizag', 'visakhapatnam')
    hits = [city for city in cities if re.search(r'(?<!\w)' + re.escape(city.casefold()) + r'(?!\w)', normalized)]
    if len(hits) != 1:
        raise ValueError('Choose one city')
    return hits[0]


def destination(query):
    """Choose a deterministic destination for this map request."""
    return 'careers' if re.search(r'career|jobs?|hiring|startup|compan', query, re.I) else 'projects'


def extract_skill(query):
    """Extract one supported skill filter without guessing."""
    hits = {skill for skill, _ in phrases(re.sub(r'\bgo\s+to\b', '', query, flags=re.I), skill_terms)}
    if len(hits) > 1:
        raise ValueError('Choose one skill')
    return next(iter(hits), '')


async def plan(query):
    category = next((item for item in categories if re.search(r'\b' + re.escape(item) + r's?\b', query, re.I)), '')
    if category and re.search(r'\b(online|remote|virtual)\b', query, re.I):
        return {'city': 'Online', 'category': category}
    return {
        'city': resolve_city(query),
        'view': destination(query),
        'skill': extract_skill(query),
        'category': category,
    }


def disable_optional_tracing():
    """Keep OpenAI Agents SDK provider traces disabled when that path is used."""
    try:
        from agents import set_tracing_disabled
    except ImportError:
        return
    set_tracing_disabled(True)


async def dispatch(path, query):
    if path == '/local-shortlist':
        return await asyncio.wait_for(offline_shortlist(query), 4)
    if path == '/plan':
        work = plan(query)
    elif path in ('/openai', '/gemini'):
        disable_optional_tracing()
        from map_planner import interpret
        work = interpret(query, path[1:], cities)
    elif path in ('/scout', '/navigate', '/event-search', '/project-search', '/shortlist'):
        disable_optional_tracing()
        from scout import scout, navigate_india, event_search, project_search, shortlist
        jobs = {
            '/shortlist': shortlist,
            '/event-search': event_search,
            '/project-search': project_search,
            '/navigate': navigate_india,
        }
        work = scout(query, cities) if path == '/scout' else jobs[path](query)
    else:
        raise ValueError()
    return await asyncio.wait_for(work, 25)
