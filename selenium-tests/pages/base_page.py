from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

DEFAULT_TIMEOUT = 15


class BasePage:
    """Shared explicit-wait helpers. Tests never use time.sleep()."""

    def __init__(self, driver, base_url, timeout=DEFAULT_TIMEOUT):
        self.driver = driver
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout

    def visit(self, path="/"):
        self.driver.get(f"{self.base_url}{path}")

    def by_testid(self, testid):
        return (By.CSS_SELECTOR, f'[data-testid="{testid}"]')

    def wait_visible(self, testid, timeout=None):
        return WebDriverWait(self.driver, timeout or self.timeout).until(
            EC.visibility_of_element_located(self.by_testid(testid))
        )

    def wait_present(self, testid, timeout=None):
        return WebDriverWait(self.driver, timeout or self.timeout).until(
            EC.presence_of_element_located(self.by_testid(testid))
        )

    def wait_gone(self, testid, timeout=None):
        return WebDriverWait(self.driver, timeout or self.timeout).until(
            EC.invisibility_of_element_located(self.by_testid(testid))
        )

    def wait_url_contains(self, fragment, timeout=None):
        return WebDriverWait(self.driver, timeout or self.timeout).until(
            EC.url_contains(fragment)
        )

    def click(self, testid, timeout=None):
        element = WebDriverWait(self.driver, timeout or self.timeout).until(
            EC.element_to_be_clickable(self.by_testid(testid))
        )
        self.driver.execute_script(
            "arguments[0].scrollIntoView({block: 'center', behavior: 'instant'});", element
        )
        element.click()
        return element

    def click_element(self, element):
        self.driver.execute_script(
            "arguments[0].scrollIntoView({block: 'center', behavior: 'instant'});", element
        )
        element.click()

    def fill(self, testid, value, timeout=None):
        element = self.wait_visible(testid, timeout)
        self.driver.execute_script(
            "arguments[0].scrollIntoView({block: 'center', behavior: 'instant'});", element
        )
        element.click()
        element.send_keys(Keys.CONTROL, "a")
        element.send_keys(Keys.DELETE)
        element.send_keys(value)
        return element

    def text_of(self, testid, timeout=None):
        return self.wait_visible(testid, timeout).text.strip()

    def is_visible(self, testid, timeout=2):
        try:
            WebDriverWait(self.driver, timeout).until(
                EC.visibility_of_element_located(self.by_testid(testid))
            )
            return True
        except Exception:
            return False
