"""Signed-in regression: run after `lovable auth-session --json --self`.

Uses an existing assigned conversation without changing task or message data.
Run: python3 tests/task-workspace-tabs.py
"""
import asyncio
from pathlib import Path

from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context


async def main():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        context = await signed_in_context(browser)
        page = await context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        await page.goto("http://localhost:8080/dashboard?tab=activity", wait_until="domcontentloaded")
        heading = page.get_by_role("heading", name="Task conversations", exact=True)
        await heading.wait_for(timeout=30000)
        section = page.locator("section").filter(has=heading).last
        await section.get_by_role("button", name="Task details", exact=True).first.click()
        dialog = page.get_by_role("dialog")
        await expect(dialog.get_by_role("tab", name="Task details", exact=True)).to_have_attribute("data-state", "active")

        # Leaving Messages must keep every available destination selected.
        labels = await dialog.get_by_role("tab").all_text_contents()
        for label in labels:
            if label == "Messages":
                continue
            await dialog.get_by_role("tab", name="Messages", exact=True).click()
            await dialog.get_by_role("tab", name=label, exact=True).click()
            await expect(dialog.get_by_role("tab", name=label, exact=True)).to_have_attribute("data-state", "active")
            await page.wait_for_timeout(800)
            await expect(dialog.get_by_role("tab", name=label, exact=True)).to_have_attribute("data-state", "active")
            print("Messages ->", label, "stays selected")

        shots = Path("/tmp/browser/task-tabs")
        shots.mkdir(parents=True, exist_ok=True)
        await dialog.screenshot(path=str(shots / "after.png"))
        await dialog.get_by_role("button", name="Close", exact=True).click()
        await expect(dialog).not_to_be_visible()
        assert "panel=" not in page.url, "Closing must clear the task panel"
        assert "tab=activity" in page.url, "Closing must preserve My work"
        await section.get_by_role("button", name="Messages", exact=True).first.click()
        await expect(page.get_by_role("dialog").get_by_role("tab", name="Messages", exact=True)).to_have_attribute("data-state", "active")
        assert not errors, errors
        print("Close clears only panel; reopen starts at Messages; no runtime errors")
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())