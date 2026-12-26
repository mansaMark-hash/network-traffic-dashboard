"""Exercise the real local-file entry point using Chromium; no network required."""
import os
from pathlib import Path
import unittest
from playwright.sync_api import sync_playwright

ENTRY = Path(__file__).resolve().parents[1] / "index.html"
HEADER = "timestamp,source,destination,protocol,destination_port,bytes"
VALID = (HEADER + "\n2026-01-01T00:00:00Z,192.0.2.1,198.51.100.1,UDP,53,55\n").encode()

class DashboardBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        path = os.getenv("CHROMIUM_EXECUTABLE")
        cls.browser = cls.pw.chromium.launch(executable_path=path or None, headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.page = self.browser.new_page(viewport={"width": 1280, "height": 1000}, offline=True)
        self.errors = []
        self.network = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.on("request", lambda request: self.network.append(request.url) if request.url.startswith(("https://","http://")) else None)
        self.page.goto(ENTRY.as_uri())
        self.page.locator("#count").filter(has_text="65").wait_for()

    def tearDown(self):
        self.assertEqual(self.errors, [])
        self.assertEqual(self.network, [])
        self.page.close()

    def test_demo_and_filters(self):
        self.assertEqual(self.page.locator("#flags").inner_text(), "3")
        self.assertEqual(self.page.locator("#packets tr").count(), 65)
        self.page.select_option("#protocol", "UDP")
        self.assertEqual(self.page.locator("#count").inner_text(), "18")
        self.page.select_option("#source", "192.0.2.90")
        self.assertEqual(self.page.locator("#count").inner_text(), "0")
        self.assertIn("No matching packets", self.page.locator("#packets").inner_text())
        self.page.click("#clear")
        self.assertEqual(self.page.locator("#count").inner_text(), "65")

    def test_file_selection_and_atomic_rejection(self):
        self.page.locator("#upload").set_input_files({"name":"synthetic.csv","mimeType":"text/csv","buffer":VALID})
        self.page.locator("#dataset").filter(has_text="Local sanitized CSV").wait_for()
        self.assertEqual(self.page.locator("#count").inner_text(), "1")
        invalid = VALID.replace(b"192.0.2.1", b"10.0.0.1")
        self.page.locator("#upload").set_input_files({"name":"invalid.csv","mimeType":"text/csv","buffer":invalid})
        self.page.locator("#error").wait_for(state="visible")
        self.assertIn("Previous dataset retained", self.page.locator("#error").inner_text())
        self.assertEqual(self.page.locator("#count").inner_text(), "1")
        self.page.click("#demo")
        self.assertEqual(self.page.locator("#count").inner_text(), "65")
        self.assertFalse(self.page.locator("#error").is_visible())

    def test_mobile_layout(self):
        self.page.set_viewport_size({"width": 360,"height": 800})
        self.assertTrue(self.page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        self.assertTrue(self.page.locator("#count").is_visible())
        self.page.locator("#clear").focus()
        self.assertEqual(self.page.evaluate("document.activeElement.id"),"clear")

if __name__ == "__main__":
    unittest.main()
