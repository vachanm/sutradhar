"""Expo push (https://docs.expo.dev/push-notifications/sending-notifications/).

Best effort: a failed push never fails the action that caused it. Phones in Expo Go on
Android have no push token (remote push needs a development build); they still get the
notification in-app.
"""

import logging
from typing import Any

import httpx

log = logging.getLogger(__name__)

URL = "https://exp.host/--/api/v2/push/send"
BATCH = 100


async def send(messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Send Expo push messages; returns one ticket per message ({status, id|details})."""
    tickets: list[dict[str, Any]] = []
    async with httpx.AsyncClient(timeout=10) as client:
        for i in range(0, len(messages), BATCH):
            batch = messages[i : i + BATCH]
            try:
                r = await client.post(
                    URL,
                    json=batch,
                    headers={"accept": "application/json", "content-type": "application/json"},
                )
                r.raise_for_status()
                tickets += r.json().get("data", [])
            except (httpx.HTTPError, ValueError) as e:
                log.warning("expo push failed: %s", e)
                tickets += [{"status": "error", "details": {"error": "RequestFailed"}}] * len(batch)
    return tickets


def message(token: str, title: str, body: str, data: dict[str, Any]) -> dict[str, Any]:
    return {
        "to": token,
        "title": title,
        "body": body,
        "data": data,
        "sound": "default",
        "channelId": "default",
        "priority": "high",
    }
