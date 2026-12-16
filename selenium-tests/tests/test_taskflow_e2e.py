"""End-to-end browser coverage for the TaskFlow user journeys.

Every test creates a fresh browser session and unique account, so the suite is
safe to run repeatedly against any environment (Compose, minikube or EC2).
"""

import pytest

from pages.taskflow_pages import DashboardPage, LandingPage, LoginPage, RegisterPage

pytestmark = pytest.mark.e2e


def test_landing_page_opens_and_links_to_registration(driver, app_base_url):
    landing = LandingPage(driver, app_base_url).open()

    assert "Organize your day." in landing.heading_text()
    assert landing.is_visible("hero-get-started")
    assert landing.is_visible("hero-login")

    register = landing.go_to_register()
    register.wait_visible("register-submit")
    assert driver.current_url.endswith("/register")


def test_register_new_user_and_reject_duplicate(driver, app_base_url, user_credentials):
    register = RegisterPage(driver, app_base_url)
    register.register(**user_credentials)

    login = LoginPage(driver, app_base_url)
    assert "Account created successfully" in login.notice_text()

    # A second registration with the same email must be rejected.
    duplicate = RegisterPage(driver, app_base_url).open()
    duplicate.fill_form(user_credentials["email"], user_credentials["password"])
    duplicate.submit()
    duplicate.wait_visible("form-error")
    assert "already registered" in duplicate.error_text().lower()
    assert driver.current_url.endswith("/register")


def test_login_rejects_invalid_credentials(driver, app_base_url, user_credentials):
    RegisterPage(driver, app_base_url).register(**user_credentials)

    login = LoginPage(driver, app_base_url).open()
    login.fill_form(user_credentials["email"], "definitely-wrong-password")
    login.submit()
    login.wait_visible("form-error")

    assert "Invalid email or password" in login.error_text()
    assert driver.current_url.endswith("/login")


def test_add_edit_complete_and_delete_tasks_with_summary(
    driver, app_base_url, user_credentials
):
    RegisterPage(driver, app_base_url).register(**user_credentials)
    dashboard = LoginPage(driver, app_base_url).login(
        user_credentials["email"], user_credentials["password"]
    )
    dashboard.wait_loaded()
    dashboard.wait_for_summary(total=0, done=0, pending=0)
    dashboard.wait_visible("empty-state")

    # Add two tasks (one with a note).
    dashboard.add_task("Book venue", "Confirm the hall for Friday")
    dashboard.add_task("Send invites")
    dashboard.wait_for_summary(total=2, done=0, pending=2)
    assert set(dashboard.task_titles()) == {"Book venue", "Send invites"}

    # Edit the first task.
    dashboard.edit_task("Book venue", "Book the main hall", "Confirmed for Friday 10:00")
    assert "Book the main hall" in dashboard.task_titles()
    assert "Confirmed for Friday 10:00" in dashboard.task_by_title("Book the main hall").text

    # Complete it and check the summary.
    dashboard.toggle_task("Book the main hall")
    assert dashboard.is_task_completed("Book the main hall")
    dashboard.wait_for_summary(total=2, done=1, pending=1)

    # Add a third task and delete the pending invite task.
    dashboard.add_task("Print badges")
    dashboard.wait_for_summary(total=3, done=1, pending=2)
    dashboard.delete_task("Send invites")
    dashboard.wait_for_summary(total=2, done=1, pending=1)
    assert set(dashboard.task_titles()) == {"Book the main hall", "Print badges"}

    # Delete the last task and ensure the empty state returns.
    dashboard.delete_task("Print badges")
    dashboard.delete_task("Book the main hall")
    dashboard.wait_for_summary(total=0, done=0, pending=0)
    dashboard.wait_visible("empty-state")


def test_logout_clears_session_and_protects_dashboard(
    driver, app_base_url, user_credentials
):
    RegisterPage(driver, app_base_url).register(**user_credentials)
    dashboard = LoginPage(driver, app_base_url).login(
        user_credentials["email"], user_credentials["password"]
    )
    dashboard.wait_loaded()
    dashboard.add_task("Logout check task")

    landing = dashboard.logout()
    landing.wait_visible("landing-page")
    assert driver.current_url.rstrip("/") == app_base_url
    assert landing.is_visible("nav-login")
    token = driver.execute_script("return window.localStorage.getItem('taskflow_token');")
    assert token is None

    # The dashboard must not be reachable after logout.
    driver.get(f"{app_base_url}/dashboard")
    LoginPage(driver, app_base_url).wait_visible("login-submit")
    assert driver.current_url.endswith("/login")
    assert not driver.find_elements("css selector", '[data-testid="dashboard-page"]')

    # Logging back in shows the persisted task.
    dashboard = LoginPage(driver, app_base_url).login(
        user_credentials["email"], user_credentials["password"]
    )
    dashboard.wait_loaded()
    dashboard.wait_for_title("Logout check task")
