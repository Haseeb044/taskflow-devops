import os
import uuid
from pathlib import Path

import pytest
from selenium import webdriver
from selenium.webdriver.chrome.options import Options

DEFAULT_APP_URL = "http://localhost:3000"
DEFAULT_REMOTE_URL = "http://localhost:4444"
SCREENSHOT_DIR = Path(__file__).parent / "screenshots"


def _chrome_options():
    options = Options()
    options.add_argument("--headless=new")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--disable-gpu")
    options.add_argument("--window-size=1440,1000")
    options.add_argument("--lang=en-US")
    options.set_capability("goog:loggingPrefs", {"browser": "ALL"})
    return options


@pytest.fixture(scope="session")
def app_base_url():
    return os.environ.get("APP_BASE_URL", DEFAULT_APP_URL).rstrip("/")


@pytest.fixture()
def driver(request):
    remote_url = os.environ.get("SELENIUM_REMOTE_URL", DEFAULT_REMOTE_URL)
    if remote_url.lower() == "local":
        # Developer convenience: use a locally installed Chrome (driven by Selenium Manager).
        browser = webdriver.Chrome(options=_chrome_options())
    else:
        browser = webdriver.Remote(command_executor=remote_url, options=_chrome_options())
    browser.set_page_load_timeout(30)
    browser.implicitly_wait(0)
    yield browser

    failed = getattr(request.node, "rep_call", None) and request.node.rep_call.failed
    if failed:
        SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
        safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in request.node.name)
        try:
            browser.save_screenshot(str(SCREENSHOT_DIR / f"{safe_name}.png"))
        except Exception:
            pass
    browser.quit()


@pytest.hookimpl(hookwrapper=True, tryfirst=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    rep = outcome.get_result()
    setattr(item, f"rep_{rep.when}", rep)


@pytest.fixture()
def unique_email():
    return f"e2e-{uuid.uuid4().hex[:12]}@example.com"


@pytest.fixture()
def user_credentials(unique_email):
    return {"email": unique_email, "password": "E2e-Password!2026", "name": "E2E Tester"}
