"""Consulta (só leitura) à API da Talkdesk.

As credenciais são um OAuth client restrito à conta, criado no Builder da Talkdesk
(é preciso ter acesso à API no plano) e chegam pelo dashboard da app. A região de
Portugal usa o gateway europeu.
"""

import os
import time
from typing import Optional

import httpx

API_BASE = os.environ.get("TALKDESK_API_BASE", "https://api.talkdeskapp.eu").rstrip("/")
CLIENT_ID = os.environ.get("TALKDESK_CLIENT_ID", "").strip()
CLIENT_SECRET = os.environ.get("TALKDESK_CLIENT_SECRET", "").strip()

_token = {"value": "", "expires": 0.0}


def configurado() -> bool:
    return bool(CLIENT_ID and CLIENT_SECRET)


async def token() -> str:
    """Pede um access token com client credentials (dura cerca de uma hora)."""
    if _token["value"] and _token["expires"] > time.time() + 60:
        return _token["value"]
    async with httpx.AsyncClient(timeout=20) as client:
        res = await client.post(
            f"{API_BASE}/oauth/token",
            data={"grant_type": "client_credentials"},
            auth=(CLIENT_ID, CLIENT_SECRET),
        )
    if res.status_code != 200:
        raise RuntimeError(f"A Talkdesk recusou as credenciais ({res.status_code}).")
    data = res.json()
    _token["value"] = data.get("access_token", "")
    _token["expires"] = time.time() + float(data.get("expires_in", 3600))
    if not _token["value"]:
        raise RuntimeError("A Talkdesk não devolveu um token de acesso.")
    return _token["value"]


async def get(path: str, params: Optional[dict] = None) -> dict:
    """GET autenticado à API da Talkdesk."""
    access = await token()
    async with httpx.AsyncClient(timeout=25) as client:
        res = await client.get(
            f"{API_BASE}{path}",
            params=params or {},
            headers={"Authorization": f"Bearer {access}"},
        )
    if res.status_code == 401:
        _token["value"] = ""
        raise RuntimeError("A Talkdesk recusou o token.")
    if res.status_code != 200:
        raise RuntimeError(f"A Talkdesk respondeu {res.status_code} em {path}.")
    return res.json()


async def estado() -> dict:
    """Diz se as credenciais estão configuradas e se a Talkdesk as aceita."""
    if not configurado():
        return {"configurado": False, "ok": False, "erro": "Faltam as credenciais da Talkdesk."}
    try:
        await token()
        return {"configurado": True, "ok": True, "erro": ""}
    except Exception as err:  # rede, credenciais ou região errada
        return {"configurado": True, "ok": False, "erro": str(err)}
