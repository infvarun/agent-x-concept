import re

import httpx
from cryptography.exceptions import InvalidTag
from playwright.async_api import Error, Route, async_playwright

from .config import App, ServiceNow, Task
from .vault import Vault


async def health(app: App):
    if not app.health:
        return "No health URL configured"
    url = str(app.health)
    status = None

    async def intercept(route: Route):
        nonlocal status
        req = route.request
        if (
            status is not None
            or req.url != url
            or req.method != "GET"
            or not req.is_navigation_request()
        ):
            await route.abort()
            return
        # Never forward redirects, page contents, scripts, cookies or headers.
        try:
            result = await route.fetch(max_redirects=0, timeout=7000)
        except Error:
            await route.abort()
            return
        status = result.status
        await result.dispose()
        await route.fulfill(status=200, body="", content_type="text/plain")

    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(
            headless=True, env={"LANG": "C.UTF-8"}
        )
        try:
            page = await browser.new_page(
                java_script_enabled=False,
                service_workers="block",
                accept_downloads=False,
            )
            await page.route("**/*", intercept)
            await page.goto(url, timeout=10000)
        finally:
            await browser.close()
    return {"http_status": status}


# Prompt text selects only predefined tables. Never splice user query text into sysparm_query.
TABLES = {
    "incident": r"\b(?:incidents?|inc\d+)\b",
    "change_request": r"\b(?:changes?|chg\d+)\b",
    "sc_request": r"\b(?:requests?|req\d+)\b",
    "cmdb_ci": r"\b(?:cmdb|configuration items?|ci)\b",
}


async def records(client: httpx.AsyncClient, mapping: ServiceNow, table: str):
    if table not in TABLES:
        raise ValueError("Unsupported table")
    cmdb = table == "cmdb_ci"
    scope = "sys_id" if cmdb else "cmdb_ci"
    fields = (
        ["name", "operational_status"]
        if cmdb
        else ["number", "short_description", "state"]
    )
    response = await client.get(
        f"https://{mapping.instance}/api/now/table/{table}",
        params={
            "sysparm_query": f"{scope}={mapping.ci}^ORDERBYDESCsys_updated_on",
            "sysparm_fields": ",".join([scope, *fields]),
            "sysparm_exclude_reference_link": "true",
            "sysparm_display_value": "false",
            "sysparm_limit": 10,
        },
    )
    response.raise_for_status()
    # ServiceNow can silently ignore an invalid query field. Recheck every row.
    result = []
    for row in response.json()["result"][:10]:
        if row.get(scope) != mapping.ci:
            raise ValueError("Missing or mismatched CI")
        result.append(
            {key: row[key][:300] for key in fields if isinstance(row.get(key), str)}
        )
    return result


async def evidence(task: Task, app: App):
    data = {}
    if task.browser:
        try:
            data["health"] = await health(app)
        except (Error, OSError):
            data["health"] = "Health check unavailable"
    tables = [
        table
        for table, pattern in TABLES.items()
        if re.search(pattern, task.prompt, re.IGNORECASE)
    ]
    if tables and app.servicenow:
        try:
            token = Vault(task.teamId, task.appId, app.servicenow).read()
            async with httpx.AsyncClient(
                headers={
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/json",
                },
                follow_redirects=False,
                trust_env=False,
                timeout=8,
            ) as client:
                for table in tables:
                    data[table] = await records(client, app.servicenow, table)
        except (
            InvalidTag,
            OSError,
            KeyError,
            ValueError,
            TypeError,
            AttributeError,
            httpx.HTTPError,
        ):
            data["servicenow"] = "Lookup unavailable or scope could not be verified"
    return data
