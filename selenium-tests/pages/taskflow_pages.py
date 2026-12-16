from selenium.common.exceptions import NoSuchElementException, StaleElementReferenceException
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from .base_page import BasePage


class LandingPage(BasePage):
    def open(self):
        self.visit("/")
        self.wait_visible("landing-page")
        return self

    def heading_text(self):
        return self.wait_visible("landing-page").find_element(By.TAG_NAME, "h1").text

    def go_to_register(self):
        self.click("hero-get-started")
        return RegisterPage(self.driver, self.base_url)

    def go_to_login(self):
        self.click("hero-login")
        return LoginPage(self.driver, self.base_url)


class RegisterPage(BasePage):
    def open(self):
        self.visit("/register")
        self.wait_visible("register-submit")
        return self

    def fill_form(self, email, password, name=None):
        if name is not None:
            self.fill("register-name", name)
        self.fill("register-email", email)
        self.fill("register-password", password)
        return self

    def submit(self):
        self.click("register-submit")
        return self

    def error_text(self):
        return self.text_of("form-error")

    def register(self, email, password, name=None):
        self.open()
        self.fill_form(email, password, name)
        self.submit()
        self.wait_url_contains("/login")
        return LoginPage(self.driver, self.base_url)


class LoginPage(BasePage):
    def open(self):
        self.visit("/login")
        self.wait_visible("login-submit")
        return self

    def fill_form(self, email, password):
        self.fill("login-email", email)
        self.fill("login-password", password)
        return self

    def submit(self):
        self.click("login-submit")
        return self

    def error_text(self):
        return self.text_of("form-error")

    def notice_text(self):
        return self.text_of("login-success")

    def login(self, email, password):
        self.open()
        self.fill_form(email, password)
        self.submit()
        return DashboardPage(self.driver, self.base_url)


class DashboardPage(BasePage):
    TASK_ITEM = (By.CSS_SELECTOR, '[data-testid="task-item"]')

    def wait_loaded(self):
        self.wait_visible("dashboard-page")
        WebDriverWait(self.driver, self.timeout).until(
            lambda d: not d.find_elements(*self.by_testid("tasks-loading"))
        )
        return self

    def add_task(self, title, description=None):
        before = len(self.task_items())
        self.fill("task-title-input", title)
        if description is not None:
            self.fill("task-description-input", description)
        self.click("task-add-button")
        WebDriverWait(self.driver, self.timeout).until(
            lambda d: len(d.find_elements(*self.TASK_ITEM)) == before + 1
        )
        self.wait_for_title(title)
        return self

    def task_items(self):
        return self.driver.find_elements(*self.TASK_ITEM)

    def _titles_or_none(self):
        """Return current task titles, or None if React re-rendered mid-read."""
        try:
            return [
                item.find_element(By.CSS_SELECTOR, ".task-title").text.strip()
                for item in self.task_items()
            ]
        except (StaleElementReferenceException, NoSuchElementException):
            return None

    def task_titles(self):
        # WebDriverWait retries until the list is readable during a re-render.
        # The single-item tuple keeps an empty list truthy for WebDriverWait.
        return WebDriverWait(self.driver, self.timeout).until(
            lambda _d: (titles,)
            if (titles := self._titles_or_none()) is not None
            else False
        )[0]

    def task_by_title(self, title):
        for item in self.task_items():
            try:
                if item.find_element(By.CSS_SELECTOR, ".task-title").text.strip() == title:
                    return item
            except (StaleElementReferenceException, NoSuchElementException):
                continue
        raise AssertionError(f"Task with title {title!r} was not found")

    def wait_for_title(self, title, timeout=None):
        WebDriverWait(self.driver, timeout or self.timeout).until(
            lambda _d: (titles := self._titles_or_none()) is not None and title in titles
        )
        return self

    def wait_for_title_absent(self, title, timeout=None):
        WebDriverWait(self.driver, timeout or self.timeout).until(
            lambda _d: (titles := self._titles_or_none()) is not None and title not in titles
        )
        return self

    def _child_testid(self, task_title, testid):
        return self.task_by_title(task_title).find_element(
            By.CSS_SELECTOR, f'[data-testid="{testid}"]'
        )

    def _completed_state(self, title):
        try:
            return self.task_by_title(title).get_attribute("data-completed")
        except (StaleElementReferenceException, NoSuchElementException, AssertionError):
            return None

    def toggle_task(self, title):
        item = self.task_by_title(title)
        was_completed = item.get_attribute("data-completed") == "true"
        self.click_element(self._child_testid(title, "task-toggle"))
        expected = "false" if was_completed else "true"
        WebDriverWait(self.driver, self.timeout).until(
            lambda _d: self._completed_state(title) == expected
        )
        return self

    def is_task_completed(self, title):
        return self.task_by_title(title).get_attribute("data-completed") == "true"

    def edit_task(self, current_title, new_title, new_description=None):
        self.click_element(self._child_testid(current_title, "task-edit-button"))
        self.fill("task-edit-title", new_title)
        if new_description is not None:
            self.fill("task-edit-description", new_description)
        self.click("task-edit-save")
        self.wait_for_title(new_title)
        WebDriverWait(self.driver, self.timeout).until(
            lambda d: not d.find_elements(*self.by_testid("task-edit-save"))
        )
        return self

    def edit_error_text(self):
        return self.text_of("task-edit-error")

    def delete_task(self, title):
        self.click_element(self._child_testid(title, "task-delete-button"))
        self.wait_for_title_absent(title)
        return self

    def summary(self):
        return {
            "total": int(self.text_of("summary-total")),
            "done": int(self.text_of("summary-done")),
            "pending": int(self.text_of("summary-pending")),
        }

    def wait_for_summary(self, total, done, pending, timeout=None):
        WebDriverWait(self.driver, timeout or self.timeout).until(
            lambda d: self.summary() == {"total": total, "done": done, "pending": pending}
        )
        return self

    def logout(self):
        self.click("logout-button")
        return LandingPage(self.driver, self.base_url)


__all__ = ["LandingPage", "RegisterPage", "LoginPage", "DashboardPage"]
