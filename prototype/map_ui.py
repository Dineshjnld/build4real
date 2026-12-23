"""Shared Playwright entry point for the opportunity map."""
from playwright.sync_api import expect
from layout_matrix_check import HOME


def expect_map_overview(page):
    """Require a working map, not just the app shell or the grid fallback."""
    expect(page.locator('body')).to_have_attribute('data-screen', 'discover', timeout=35000)
    expect(page.locator('#country')).to_have_value('IN', timeout=35000)
    expect(page.locator('#map-state')).to_contain_text('India · Companies by city', timeout=35000)
    expect(page.locator('#atlas canvas').first).to_be_visible(timeout=35000)
    expect(page.locator('#atlas .hub-dot, #atlas .hub-cluster').first).to_be_visible(timeout=35000)


def open_map(page):
    page.goto(HOME + '#discover', wait_until='domcontentloaded', timeout=60000)
    expect_map_overview(page)
