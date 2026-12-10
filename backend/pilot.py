"""Modo Piloto · simulação automática de atividade até ao fim do ano.

Gera, dia a dia, atividade de sócios e de balcão (pedidos pela app, vendas ao
balcão e pagamentos de vários tipos) chamando os MESMOS endpoints que os
utilizadores usam, para que o comportamento real da app seja exercitado.

Tudo o que o piloto cria fica marcado com `pilot` / `pilot_day`, pelo que pode
ser removido no fim sem tocar em dados reais (`reset_pilot`). O relatório final
compara os movimentos criados com os efeitos medidos (saldos e stock), para
detetar erros antes de a app passar a produção.
"""
from __future__ import annotations

import asyncio
import logging
import random
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException

logger = logging.getLogger(__name__)

PILOT_ID = "piloto"
PILOT_ACTOR = {
    "id": "pilot-bot",
    "email": "piloto@ard.pt",
    "name": "Piloto automático",
    "role": "admin",
}
PILOT_EMAIL = PILOT_ACTOR["email"]

DEFAULTS = {
    "active": False,
    "start_date": None,
    "end_date": None,
    "orders_per_day": 4,
    "sales_per_day": 6,
    "payments_per_day": 5,
    "last_day": None,
    "busy": False,
    "accelerated": False,
}

CLIENT_FIELDS = ("balance", "points", "points_pending_value", "total_spent")
PILOT_COLLECTIONS = (
    "sales",
    "payments",
    "consumption_requests",
    "mbway_payments",
    "socio_messages",
    "presences",
    "points_history",
    "audit_log",
    "quotas",
    "house_offers",
    "supplier_orders",
    "supplier_expenses",
)

# Despesas mensais de fornecedores lançadas uma vez por mês pelo piloto.
SUPPLIER_BILLS = (
    {"description": "Água", "supplier": "APSDE", "amount": 30.0, "due_day": 10},
    {"description": "Luz", "supplier": "EDP", "amount": 45.0, "due_day": 15},
    {"description": "Internet", "supplier": "NOS", "amount": 60.0, "due_day": 20},
)
# Teto mensal da encomenda de produtos para o bar.
BAR_ORDER_LIMIT = 159.0
BAR_ORDER_SUPPLIER_HINTS = ("cervita", "sagres", "bebida", "distribuidora", "bar")


def _srv():
    """Módulo server importado em runtime (evita import circular)."""
    import server

    return server


async def _db():
    return _srv().db


def _today() -> date:
    value = _srv()._lisbon_today()
    return value if isinstance(value, date) else date.fromisoformat(str(value))


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ---------------------------------------------------------------- settings
async def get_settings() -> dict:
    db = await _db()
    doc = await db.pilot_settings.find_one({"_id": PILOT_ID}) or {}
    doc.pop("_id", None)
    return {**DEFAULTS, **doc}


async def save_settings(**updates) -> dict:
    db = await _db()
    await db.pilot_settings.update_one({"_id": PILOT_ID}, {"$set": updates}, upsert=True)
    return await get_settings()


async def pending_days(settings: Optional[dict] = None) -> list:
    """Dias ainda por gerar. Em modo normal só gera até hoje; acelerado vai até ao fim."""
    settings = settings or await get_settings()
    if not settings.get("start_date") or not settings.get("end_date"):
        return []
    start = date.fromisoformat(settings["start_date"])
    end = date.fromisoformat(settings["end_date"])
    last = date.fromisoformat(settings["last_day"]) if settings.get("last_day") else None
    first = start if not last else max(start, last + timedelta(days=1))
    limit = end if settings.get("accelerated") else min(end, _today())
    days = []
    current = first
    while current <= limit:
        days.append(current.isoformat())
        current += timedelta(days=1)
    return days


async def start(
    actor_email: str,
    *,
    end_date: Optional[str] = None,
    orders_per_day: int = 4,
    sales_per_day: int = 6,
    payments_per_day: int = 5,
    accelerated: bool = False,
) -> dict:
    settings = await get_settings()
    today = _today()
    end = date.fromisoformat(end_date) if end_date else date(today.year, 12, 31)
    if end < today:
        raise HTTPException(status_code=400, detail="A data final do piloto não pode ser no passado")
    updated = await save_settings(
        active=True,
        start_date=settings.get("start_date") or today.isoformat(),
        end_date=end.isoformat(),
        orders_per_day=max(0, min(int(orders_per_day), 20)),
        sales_per_day=max(0, min(int(sales_per_day), 30)),
        payments_per_day=max(0, min(int(payments_per_day), 20)),
        accelerated=bool(accelerated),
    )
    await _srv()._audit(
        "pilot_start",
        actor_email,
        entity="pilot",
        summary=(
            f"Modo piloto ativado até {end.strftime('%d/%m/%Y')} · "
            f"{updated['orders_per_day']} pedidos app + {updated['sales_per_day']} vendas + "
            f"{updated['payments_per_day']} pagamentos por dia"
            + (" · acelerado" if accelerated else "")
        ),
    )
    return updated


async def stop(actor_email: str) -> dict:
    updated = await save_settings(active=False, accelerated=False)
    await _srv()._audit("pilot_stop", actor_email, entity="pilot", summary="Modo piloto parado")
    return updated


# ---------------------------------------------------------------- dados base
async def _members(limit: int = 400) -> list:
    db = await _db()
    q = {
        "is_member": True,
        "archived": {"$ne": True},
        "is_temp": {"$ne": True},
        "is_walkin": {"$ne": True},
    }
    return await db.clients.find(q, {"_id": 0}).to_list(limit)


async def _products(limit: int = 200) -> list:
    db = await _db()
    docs = await db.products.find(
        {"is_quota": {"$ne": True}, "quantity": {"$gte": 3}, "unavailable": {"$ne": True}},
        {"_id": 0},
    ).to_list(limit)
    return [p for p in docs if float(p.get("price") or 0) > 0]


async def _client_snapshot(client_id: str) -> dict:
    db = await _db()
    projection = {f: 1 for f in CLIENT_FIELDS}
    projection["_id"] = 0
    c = await db.clients.find_one({"id": client_id}, projection) or {}
    return {f: round(float(c.get(f) or 0), 2) for f in CLIENT_FIELDS}


async def _stock_snapshot(product_ids) -> dict:
    db = await _db()
    ids = list({pid for pid in product_ids if pid})
    if not ids:
        return {}
    docs = await db.products.find(
        {"id": {"$in": ids}}, {"_id": 0, "id": 1, "quantity": 1}
    ).to_list(len(ids))
    return {d["id"]: int(d.get("quantity") or 0) for d in docs}


async def _tag(day: str, collection: str, doc_id: Optional[str]) -> None:
    if not doc_id:
        return
    db = await _db()
    await db[collection].update_one({"id": doc_id}, {"$set": {"pilot": True, "pilot_day": day}})
    if collection == "consumption_requests":
        await db.socio_messages.update_many(
            {"request_id": doc_id}, {"$set": {"pilot": True, "pilot_day": day}}
        )


# ---------------------------------------------------------------- ações
async def _action(run: dict, kind: str, client_id: Optional[str], product_ids, factory):
    """Corre uma ação real, mede o efeito em saldo/stock e regista erros e avisos."""
    before_client = await _client_snapshot(client_id) if client_id else None
    before_stock = await _stock_snapshot(product_ids or [])
    result = None
    try:
        result = await factory()
    except HTTPException as exc:
        status = int(getattr(exc, "status_code", 500) or 500)
        entry = {"kind": kind, "status": status, "detail": str(exc.detail)[:300]}
        (run["errors"] if status >= 500 else run["warnings"]).append(entry)
    except Exception as exc:  # noqa: BLE001 — o piloto não pode parar por uma ação falhada
        logger.exception("Piloto: falha em %s", kind)
        run["errors"].append(
            {"kind": kind, "status": 0, "detail": f"{type(exc).__name__}: {exc}"[:300]}
        )
    finally:
        if client_id and before_client is not None:
            after = await _client_snapshot(client_id)
            deltas = run["client_deltas"].setdefault(client_id, {f: 0.0 for f in CLIENT_FIELDS})
            for field in CLIENT_FIELDS:
                deltas[field] = round(deltas[field] + (after[field] - before_client[field]), 2)
        if before_stock:
            after_stock = await _stock_snapshot(before_stock.keys())
            for pid, qty in before_stock.items():
                diff = int(after_stock.get(pid, qty)) - int(qty)
                if diff:
                    run["stock_deltas"][pid] = int(run["stock_deltas"].get(pid, 0)) + diff
    return result


def _pick_items(products: list, max_lines: int = 3) -> list:
    srv = _srv()
    if not products:
        return []
    chosen = random.sample(products, k=min(max_lines, len(products)))
    items = []
    for prod in chosen:
        stock = int(prod.get("quantity") or 0)
        qty = random.randint(1, max(1, min(2, stock // 2)))
        items.append(srv.SaleItemIn(product_id=prod["id"], quantity=qty))
    return items


def _products_of(items, products: list) -> list:
    ids = {it.product_id for it in items}
    return [p for p in products if p["id"] in ids]


async def _do_counter_sale(run: dict, day: str, members, products) -> None:
    srv = _srv()
    client = random.choice(members)
    items = _pick_items(products)
    if not items:
        return
    used = _products_of(items, products)
    sale = await _action(
        run,
        "venda_balcao",
        client["id"],
        [p["id"] for p in used],
        lambda: srv.create_sale(srv.SaleIn(client_id=client["id"], items=items), PILOT_ACTOR),
    )
    if sale:
        await _tag(day, "sales", sale["id"])
        run["sales"] += 1
        run["amount_sales"] = round(run["amount_sales"] + float(sale.get("total") or 0), 2)


async def _do_app_order(run: dict, day: str, members, products) -> None:
    srv = _srv()
    client = random.choice(members)
    items = _pick_items(products, max_lines=2)
    if not items:
        return
    used = _products_of(items, products)
    req = await _action(
        run,
        "pedido_app",
        client["id"],
        [p["id"] for p in used],
        lambda: srv.socio_consumption_request(
            srv.SocioConsumptionReqIn(items=items, note="Pedido do modo piloto"), client
        ),
    )
    if not req:
        return
    await _tag(day, "consumption_requests", req["id"])
    run["orders"] += 1
    run["amount_orders"] = round(run["amount_orders"] + float(req.get("total") or 0), 2)

    # Em fase de teste a direção autorizou o piloto a aprovar e a entregar os
    # pedidos, por isso nenhum pedido simulado fica pendente em /pedidos.
    await _approve_and_deliver(run, day, req, [p["id"] for p in used])


async def _approve_and_deliver(run: dict, day: str, req: dict, product_ids=None) -> None:
    """Aprova o pedido (gera a venda e abate o stock) e dá-o como entregue no balcão."""
    srv = _srv()
    db = await _db()
    if req.get("status") == "pending":
        await _action(
            run,
            "pedido_aprovado",
            req["client_id"],
            product_ids or [],
            lambda: srv.approve_consumption_request(req["id"], PILOT_ACTOR),
        )
        req = await db.consumption_requests.find_one({"id": req["id"]}, {"_id": 0}) or req
        if req.get("sale_id"):
            await _tag(req.get("pilot_day") or day, "sales", req["sale_id"])
    if req.get("status") != "approved":
        return
    await _action(
        run,
        "pedido_entregue",
        req["client_id"],
        [],
        lambda: srv.deliver_consumption_request(req["id"], PILOT_ACTOR),
    )


async def _resolve_pilot_orders(run: dict, day: str) -> None:
    """Fecha os pedidos do piloto que ficaram pendentes ou por entregar (de dias anteriores)."""
    db = await _db()
    pending = await db.consumption_requests.find(
        {"pilot": True, "status": {"$in": ["pending", "approved"]}}, {"_id": 0}
    ).to_list(500)
    for req in pending:
        await _approve_and_deliver(run, day, req)


async def _open_quota_months(client_id: str, year: int) -> list:
    db = await _db()
    docs = await db.quotas.find(
        {
            "client_id": client_id,
            "year": year,
            "status": {"$nin": ["paid", "billed"]},
            "reversed": {"$ne": True},
        },
        {"_id": 0, "month": 1},
    ).to_list(12)
    return sorted({int(d["month"]) for d in docs if d.get("month")})


async def _do_payment(run: dict, day: str, members, kind: str) -> None:
    srv = _srv()
    db = await _db()
    if kind == "cotas":
        picked = random.choice(members)
        client = await db.clients.find_one({"id": picked["id"]}, {"_id": 0})
        if not client:
            return
    else:
        # Pagamentos só fazem sentido para quem tem dívida em aberto.
        debtors = await db.clients.find(
            {
                "is_member": True,
                "archived": {"$ne": True},
                "is_temp": {"$ne": True},
                "balance": {"$gt": 0.5},
            },
            {"_id": 0},
        ).to_list(400)
        if not debtors:
            return
        client = random.choice(debtors)
    debt = round(float(client.get("balance") or 0), 2)

    if kind == "cotas":
        year = _today().year
        months = await _open_quota_months(client["id"], year)
        if not months:
            months = list(range(1, min(_today().month, 6) + 1))
        months = sorted(random.sample(months, k=min(len(months), random.randint(1, 2))))
        pay_at_counter = random.random() < 0.5
        rec = await _action(
            run,
            "cotas_pedido",
            client["id"],
            [],
            lambda: srv.socio_pay_quotas(
                srv.SocioQuotaPayIn(
                    year=year,
                    months=months,
                    mbway_phone="" if pay_at_counter else "912345678",
                    pay_at_counter=pay_at_counter,
                ),
                client,
            ),
        )
        if not rec:
            return
        await _tag(day, "mbway_payments", rec["id"])
        await _action(
            run,
            "cotas_pagamento",
            client["id"],
            [],
            lambda: srv.confirm_mbway_payment(rec["id"], PILOT_ACTOR),
        )
        run["payments"] += 1
        run["amount_payments"] = round(run["amount_payments"] + float(rec.get("amount") or 0), 2)
        return

    if debt <= 0.5:
        return

    if kind == "pontos":
        points_available = int(client.get("points") or 0)
        max_points = min(points_available, int(debt) * srv.POINTS_PER_EURO)
        if max_points < srv.POINTS_PER_EURO:
            return
        chunks = max_points // srv.POINTS_PER_EURO
        points = srv.POINTS_PER_EURO * random.randint(1, max(1, min(chunks, 4)))
        await _action(
            run,
            "pagamento_pontos",
            client["id"],
            [],
            lambda: srv.socio_pay_with_points(srv.SocioPayPointsIn(points=points), client),
        )
        run["payments"] += 1
        run["amount_payments"] = round(run["amount_payments"] + points / srv.POINTS_PER_EURO, 2)
        return

    amount = round(min(debt, random.choice([5.0, 10.0, 15.0, 20.0, debt])), 2)
    if amount <= 0:
        return

    if kind == "mbway":
        rec = await _action(
            run,
            "mbway_pedido",
            client["id"],
            [],
            lambda: srv.socio_mbway_request(
                srv.MBWayRequestIn(amount=amount, mbway_phone="912345678", note="Piloto · MBWay"),
                client,
            ),
        )
        if not rec:
            return
        await _tag(day, "mbway_payments", rec["id"])
        confirmed = await _action(
            run,
            "mbway_confirmado",
            client["id"],
            [],
            lambda: srv.confirm_mbway_payment(rec["id"], PILOT_ACTOR),
        )
        if confirmed:
            run["payments"] += 1
            run["amount_payments"] = round(run["amount_payments"] + amount, 2)
        return

    pay = await _action(
        run,
        "pagamento_numerario",
        client["id"],
        [],
        lambda: srv.create_payment(
            srv.PaymentIn(client_id=client["id"], amount=amount, note="Piloto · numerário"),
            PILOT_ACTOR,
        ),
    )
    if pay:
        await _tag(day, "payments", pay["id"])
        run["payments"] += 1
        run["amount_payments"] = round(
            run["amount_payments"] + float(pay.get("total_credited") or 0), 2
        )


# ---------------------------------------------------------------- fornecedores
async def _supplier_named(name: Optional[str]) -> Optional[dict]:
    if not name:
        return None
    db = await _db()
    return await db.suppliers.find_one({"name": {"$regex": name, "$options": "i"}}, {"_id": 0})


async def _bar_supplier() -> Optional[dict]:
    """Fornecedor da encomenda do bar: o das bebidas, ou o primeiro fornecedor real."""
    db = await _db()
    for hint in BAR_ORDER_SUPPLIER_HINTS:
        sup = await db.suppliers.find_one(
            {"name": {"$regex": hint, "$options": "i"}, "id": {"$ne": "_house"}}, {"_id": 0}
        )
        if sup:
            return sup
    return await db.suppliers.find_one({"id": {"$ne": "_house"}}, {"_id": 0})


def _bar_order_items(products: list, limit: float) -> tuple:
    """Produtos do bar com custo de aquisição, a encher o teto mensal sem o passar."""
    srv = _srv()
    items, total = [], 0.0
    for prod in random.sample(products, k=min(len(products), 15)):
        cost = float(prod.get("cost_price") or round(float(prod.get("price") or 0) * 0.88, 2))
        if cost <= 0:
            continue
        qty = min(int((limit - total) // cost), random.randint(4, 24))
        if qty <= 0:
            continue
        items.append(
            srv.SupplierOrderItemIn(product_id=prod["id"], quantity=qty, unit_cost=round(cost, 2))
        )
        total = round(total + cost * qty, 2)
        if limit - total < 1:
            break
    return items, total


async def _do_supplier_month(run: dict, day: str, products: list) -> None:
    """Uma vez por mês: despesas de água, luz e internet + encomenda do bar (até 159 €)."""
    srv = _srv()
    db = await _db()
    month = day[:7]
    if await db.supplier_expenses.count_documents({"pilot": True, "pilot_month": month}):
        return
    if await db.supplier_orders.count_documents({"pilot": True, "pilot_month": month}):
        return

    for bill in SUPPLIER_BILLS:
        supplier = await _supplier_named(bill["supplier"])
        exp = await _action(
            run,
            "despesa_fornecedor",
            None,
            [],
            lambda b=bill, s=supplier: srv.create_supplier_expense(
                srv.SupplierExpenseIn(
                    supplier_id=(s or {}).get("id"),
                    description=b["description"],
                    amount=b["amount"],
                    due_date=f"{month}-{int(b['due_day']):02d}",
                    recurring="monthly",
                    note="Piloto · despesa mensal",
                ),
                PILOT_ACTOR,
            ),
        )
        if exp:
            await db.supplier_expenses.update_one(
                {"id": exp["id"]},
                {"$set": {"pilot": True, "pilot_day": day, "pilot_month": month}},
            )
            run["supplier_expenses"] += 1
            run["amount_suppliers"] = round(
                run["amount_suppliers"] + float(exp.get("amount") or 0), 2
            )

    supplier = await _bar_supplier()
    items, _total = _bar_order_items(products, BAR_ORDER_LIMIT)
    if not supplier or not items:
        run["warnings"].append(
            {
                "kind": "encomenda_bar",
                "status": 0,
                "detail": "Sem fornecedor ou produtos para a encomenda mensal do bar",
            }
        )
        return
    order = await _action(
        run,
        "encomenda_bar",
        None,
        [it.product_id for it in items],
        lambda: srv.create_supplier_order(
            srv.SupplierOrderIn(
                supplier_id=supplier["id"],
                items=items,
                paid=False,
                note="Piloto · encomenda mensal do bar",
            ),
            PILOT_ACTOR,
        ),
    )
    if order:
        await db.supplier_orders.update_one(
            {"id": order["id"]},
            {"$set": {"pilot": True, "pilot_day": day, "pilot_month": month}},
        )
        run["supplier_orders"] += 1
        run["amount_suppliers"] = round(
            run["amount_suppliers"] + float(order.get("total") or 0), 2
        )


# ---------------------------------------------------------------- dia
async def generate_day(day: str, settings: Optional[dict] = None) -> dict:
    srv = _srv()
    db = await _db()
    settings = settings or await get_settings()
    members = await _members()
    products = await _products()

    run = {
        "day": day,
        "started_at": _now_iso(),
        "finished_at": None,
        "orders": 0,
        "sales": 0,
        "payments": 0,
        "supplier_expenses": 0,
        "supplier_orders": 0,
        "amount_orders": 0.0,
        "amount_sales": 0.0,
        "amount_payments": 0.0,
        "amount_suppliers": 0.0,
        "errors": [],
        "warnings": [],
        "client_deltas": {},
        "stock_deltas": {},
    }
    if not members or not products:
        run["errors"].append(
            {
                "kind": "dados",
                "status": 0,
                "detail": "Sem sócios ativos ou sem produtos com stock suficiente para simular",
            }
        )
        run["finished_at"] = _now_iso()
        await db.pilot_runs.update_one({"day": day}, {"$set": run}, upsert=True)
        await save_settings(last_day=day)
        return run

    srv.PILOT_DAY = day
    try:
        for _ in range(int(settings.get("sales_per_day") or 0)):
            await _do_counter_sale(run, day, members, products)
        for _ in range(int(settings.get("orders_per_day") or 0)):
            await _do_app_order(run, day, members, products)
        await _resolve_pilot_orders(run, day)
        payment_kinds = ["numerario", "mbway", "numerario", "pontos", "cotas"]
        random.shuffle(payment_kinds)
        for i in range(int(settings.get("payments_per_day") or 0)):
            await _do_payment(run, day, members, payment_kinds[i % len(payment_kinds)])
        await _do_supplier_month(run, day, products)
    finally:
        srv.PILOT_DAY = None

    run["finished_at"] = _now_iso()
    run["warnings"] = run["warnings"][:40]
    run["errors"] = run["errors"][:40]
    await db.pilot_runs.update_one({"day": day}, {"$set": run}, upsert=True)
    await save_settings(last_day=day)
    return run


async def run_pending(max_days: int = 1) -> list:
    settings = await get_settings()
    if settings.get("busy"):
        return []
    days = (await pending_days(settings))[: max(1, int(max_days))]
    runs = []
    await save_settings(busy=True)
    try:
        for day in days:
            runs.append(await generate_day(day, settings))
        await ensure_supplier_month()
    finally:
        await save_settings(busy=False)
    return runs


async def close_open_orders() -> int:
    """Aprova e entrega os pedidos do piloto que ainda estejam em aberto.

    Em fase de teste a direção autorizou estas decisões, por isso a fila de
    `/pedidos` nunca fica com pedidos simulados à espera.
    """
    db = await _db()
    open_count = await db.consumption_requests.count_documents(
        {"pilot": True, "status": {"$in": ["pending", "approved"]}}
    )
    if not open_count:
        return 0
    run = {"errors": [], "warnings": [], "client_deltas": {}, "stock_deltas": {}}
    day = _today().isoformat()
    await _resolve_pilot_orders(run, day)
    for entry in run["warnings"] + run["errors"]:
        logger.warning("Piloto: pedido em aberto não fechado · %s", entry)
    await _merge_run(day, run)
    return open_count


async def _merge_run(day: str, run: dict) -> None:
    """Soma ao dia em db.pilot_runs as contagens e os efeitos medidos (saldo/stock).

    Assim o relatório de integridade e o reset continuam a bater certo quando uma
    ação é aplicada fora do dia que a gerou.
    """
    db = await _db()
    stored = await db.pilot_runs.find_one({"day": day}, {"_id": 0}) or {
        "day": day,
        "orders": 0,
        "sales": 0,
        "payments": 0,
        "supplier_expenses": 0,
        "supplier_orders": 0,
        "amount_orders": 0.0,
        "amount_sales": 0.0,
        "amount_payments": 0.0,
        "amount_suppliers": 0.0,
        "errors": [],
        "warnings": [],
        "client_deltas": {},
        "stock_deltas": {},
    }
    for field in ("orders", "sales", "payments", "supplier_expenses", "supplier_orders"):
        stored[field] = int(stored.get(field) or 0) + int(run.get(field) or 0)
    for field in ("amount_orders", "amount_sales", "amount_payments", "amount_suppliers"):
        stored[field] = round(float(stored.get(field) or 0) + float(run.get(field) or 0), 2)
    for cid, delta in (run.get("client_deltas") or {}).items():
        agg = stored.setdefault("client_deltas", {}).setdefault(
            cid, {f: 0.0 for f in CLIENT_FIELDS}
        )
        for field in CLIENT_FIELDS:
            agg[field] = round(agg[field] + float(delta.get(field) or 0), 2)
    for pid, qty in (run.get("stock_deltas") or {}).items():
        stored.setdefault("stock_deltas", {})[pid] = int(
            stored["stock_deltas"].get(pid, 0)
        ) + int(qty)
    stored["finished_at"] = _now_iso()
    await db.pilot_runs.update_one({"day": day}, {"$set": stored}, upsert=True)


async def ensure_supplier_month() -> bool:
    """Garante as despesas e a encomenda do mês corrente, mesmo com o dia já gerado."""
    settings = await get_settings()
    if not settings.get("active"):
        return False
    products = await _products()
    if not products:
        return False
    day = _today().isoformat()
    run = {
        "supplier_expenses": 0,
        "supplier_orders": 0,
        "amount_suppliers": 0.0,
        "errors": [],
        "warnings": [],
        "client_deltas": {},
        "stock_deltas": {},
    }
    await _do_supplier_month(run, day, products)
    for entry in run["warnings"] + run["errors"]:
        logger.warning("Piloto: fornecedores do mês · %s", entry)
    if not (run["supplier_expenses"] or run["supplier_orders"]):
        return False
    await _merge_run(day, run)
    return True


async def pilot_loop(interval: int = 45) -> None:
    """Gere o piloto sozinho: cada dia gera a atividade que falta até ao fim do ano."""
    while True:
        try:
            settings = await get_settings()
            if settings.get("active"):
                await run_pending(2)
                await close_open_orders()
        except Exception:  # noqa: BLE001
            logger.exception("Piloto automático falhou")
        await asyncio.sleep(interval)


# ---------------------------------------------------------------- estado
async def status() -> dict:
    db = await _db()
    settings = await get_settings()
    runs = await db.pilot_runs.find({}, {"_id": 0}).sort("day", 1).to_list(500)
    pending = await pending_days(settings) if settings.get("active") else []
    total_days = 0
    if settings.get("start_date") and settings.get("end_date"):
        total_days = (
            date.fromisoformat(settings["end_date"]) - date.fromisoformat(settings["start_date"])
        ).days + 1
    days = [
        {
            "day": r.get("day"),
            "orders": r.get("orders", 0),
            "sales": r.get("sales", 0),
            "payments": r.get("payments", 0),
            "amount_orders": r.get("amount_orders", 0.0),
            "amount_sales": r.get("amount_sales", 0.0),
            "amount_payments": r.get("amount_payments", 0.0),
            "errors": len(r.get("errors") or []),
            "warnings": len(r.get("warnings") or []),
            "finished_at": r.get("finished_at"),
        }
        for r in runs
    ]
    return {
        "settings": settings,
        "days": days,
        "progress": {"done": len(runs), "total": total_days, "pending": len(pending)},
        "totals": {
            "orders": sum(d["orders"] for d in days),
            "sales": sum(d["sales"] for d in days),
            "payments": sum(d["payments"] for d in days),
            "amount_orders": round(sum(d["amount_orders"] for d in days), 2),
            "amount_sales": round(sum(d["amount_sales"] for d in days), 2),
            "amount_payments": round(sum(d["amount_payments"] for d in days), 2),
            "errors": sum(d["errors"] for d in days),
            "warnings": sum(d["warnings"] for d in days),
        },
    }


# ---------------------------------------------------------------- relatório
async def integrity_report() -> dict:
    """Analisa os movimentos do piloto e confirma que os efeitos batem certo."""
    db = await _db()
    srv = _srv()
    runs = await db.pilot_runs.find({}, {"_id": 0}).sort("day", 1).to_list(500)
    sales = await db.sales.find({"pilot": True}, {"_id": 0}).to_list(20000)
    payments = await db.payments.find({"pilot": True}, {"_id": 0}).to_list(20000)
    requests = await db.consumption_requests.find({"pilot": True}, {"_id": 0}).to_list(20000)
    mbways = await db.mbway_payments.find({"pilot": True}, {"_id": 0}).to_list(20000)
    bar_orders = await db.supplier_orders.find({"pilot": True}, {"_id": 0}).to_list(2000)

    checks = []

    def check(check_id: str, label: str, ok: bool, detail: str = "") -> None:
        checks.append({"id": check_id, "label": label, "ok": bool(ok), "detail": detail})

    # 1. Cada venda soma exatamente o total
    bad_sales = [
        s
        for s in sales
        if abs(
            round(sum(float(li.get("subtotal") or 0) for li in s.get("items") or []), 2)
            - round(float(s.get("total") or 0), 2)
        )
        > 0.01
    ]
    check(
        "vendas_totais",
        "Soma das linhas de cada venda = total da venda",
        not bad_sales,
        f"{len(bad_sales)} venda(s) com diferença" if bad_sales else f"{len(sales)} vendas conferidas",
    )

    # 2. Dívida criada = vendas − pagamentos (por sócio, efeito medido)
    measured = {}
    for run in runs:
        for cid, delta in (run.get("client_deltas") or {}).items():
            measured[cid] = round(measured.get(cid, 0.0) + float(delta.get("balance") or 0), 2)
    sales_by = {}
    for s in sales:
        sales_by[s["client_id"]] = round(
            sales_by.get(s["client_id"], 0.0) + float(s.get("total") or 0), 2
        )
    paid_by = {}
    for p in payments:
        credited = float(p.get("total_credited", p.get("amount", 0)) or 0)
        paid_by[p["client_id"]] = round(paid_by.get(p["client_id"], 0.0) + credited, 2)
    balance_diffs = []
    for cid in set(measured) | set(sales_by) | set(paid_by):
        expected = round(sales_by.get(cid, 0.0) - paid_by.get(cid, 0.0), 2)
        actual = measured.get(cid, 0.0)
        if abs(expected - actual) > 0.02:
            balance_diffs.append(f"{cid[:8]} esperado {expected:.2f} € / medido {actual:.2f} €")
    check(
        "saldos",
        "Dívida criada = vendas − pagamentos (por sócio)",
        not balance_diffs,
        "; ".join(balance_diffs[:3]) if balance_diffs else f"{len(measured)} sócios conferidos",
    )

    # 3. Stock abatido = unidades vendidas
    stock_measured = {}
    for run in runs:
        for pid, qty in (run.get("stock_deltas") or {}).items():
            stock_measured[pid] = int(stock_measured.get(pid, 0)) + int(qty)
    stock_expected = {}
    for s in sales:
        for li in s.get("items") or []:
            pid = li.get("product_id")
            if pid:
                stock_expected[pid] = int(stock_expected.get(pid, 0)) - int(li.get("quantity") or 0)
    for o in bar_orders:  # encomendas de fornecedor: o stock que entra
        for li in o.get("items") or []:
            pid = li.get("product_id")
            if pid:
                stock_expected[pid] = int(stock_expected.get(pid, 0)) + int(li.get("quantity") or 0)
    stock_diffs = [
        pid
        for pid in set(stock_measured) | set(stock_expected)
        if int(stock_measured.get(pid, 0)) != int(stock_expected.get(pid, 0))
    ]
    check(
        "stock",
        "Stock = unidades vendidas − encomendas de fornecedor",
        not stock_diffs,
        f"{len(stock_diffs)} produto(s) com diferença"
        if stock_diffs
        else f"{len(stock_expected)} produtos conferidos",
    )

    # 4. Pedidos aprovados/entregues têm venda com o mesmo valor
    sale_map = {s["id"]: s for s in sales}
    bad_requests = []
    for req in requests:
        if req.get("status") in ("approved", "delivered"):
            sale = sale_map.get(req.get("sale_id"))
            if not sale or abs(float(sale.get("total") or 0) - float(req.get("total") or 0)) > 0.01:
                bad_requests.append(req["id"][:8])
    check(
        "pedidos",
        "Cada pedido aprovado/entregue tem a venda correspondente",
        not bad_requests,
        f"{len(bad_requests)} pedido(s) sem venda" if bad_requests else f"{len(requests)} pedidos conferidos",
    )

    # 4b. Encomenda mensal do bar dentro do teto
    over = [
        f"{o.get('pilot_month') or o.get('pilot_day')}: {float(o.get('total') or 0):.2f} €"
        for o in bar_orders
        if float(o.get("total") or 0) > BAR_ORDER_LIMIT + 0.01
    ]
    check(
        "encomenda_bar",
        f"Encomenda mensal do bar dentro de {BAR_ORDER_LIMIT:.0f} €",
        not over,
        "; ".join(over[:3]) if over else f"{len(bar_orders)} encomenda(s) conferida(s)",
    )

    # 5. Nenhum produto com stock negativo
    negative = await db.products.find(
        {"quantity": {"$lt": 0}}, {"_id": 0, "name": 1, "quantity": 1}
    ).to_list(20)
    check(
        "stock_negativo",
        "Nenhum produto com stock negativo (inventário do clube)",
        not negative,
        ", ".join(f"{p.get('name')} ({p.get('quantity')})" for p in negative)
        if negative
        else "sem stock negativo",
    )

    # 6. MBWay confirmado gera sempre pagamento
    bad_mbway = [
        m["id"][:8] for m in mbways if m.get("status") == "confirmed" and not m.get("payment_id")
    ]
    check(
        "mbway",
        "Cada MBWay confirmado gerou um pagamento",
        not bad_mbway,
        f"{len(bad_mbway)} confirmação(ões) sem pagamento"
        if bad_mbway
        else f"{len(mbways)} pedidos MBWay conferidos",
    )

    # 7. Cada pagamento abateu no máximo o que foi entregue (+ pontos)
    bad_payments = []
    for p in payments:
        amount = float(p.get("amount") or 0)
        points_value = float(p.get("points_value") or 0)
        credited = float(p.get("total_credited", amount) or 0)
        change = float(p.get("change_returned") or 0)
        tip = float(p.get("tip") or 0)
        if credited < -0.01 or credited + change + tip > amount + points_value + 0.02:
            bad_payments.append(
                f"#{p.get('tx_number', '—')} entregue {amount:.2f} € / abatido {credited:.2f} €"
            )
    check(
        "pagamentos",
        "Cada pagamento abateu no máximo o valor entregue (numerário + pontos)",
        not bad_payments,
        "; ".join(bad_payments[:3])
        if bad_payments
        else f"{len(payments)} pagamentos conferidos",
    )

    errors = [
        {"day": r.get("day"), **e} for r in runs for e in (r.get("errors") or [])
    ]
    warnings = [
        {"day": r.get("day"), **w} for r in runs for w in (r.get("warnings") or [])
    ]
    balances = await srv._account_balances()
    totals = {
        "days": len(runs),
        "orders": sum(int(r.get("orders") or 0) for r in runs),
        "sales": sum(int(r.get("sales") or 0) for r in runs),
        "payments": sum(int(r.get("payments") or 0) for r in runs),
        "amount_orders": round(sum(float(r.get("amount_orders") or 0) for r in runs), 2),
        "amount_sales": round(sum(float(r.get("amount_sales") or 0) for r in runs), 2),
        "amount_payments": round(sum(float(r.get("amount_payments") or 0) for r in runs), 2),
        "supplier_expenses": sum(int(r.get("supplier_expenses") or 0) for r in runs),
        "supplier_orders": sum(int(r.get("supplier_orders") or 0) for r in runs),
        "amount_suppliers": round(sum(float(r.get("amount_suppliers") or 0) for r in runs), 2),
        "errors": len(errors),
        "warnings": len(warnings),
    }
    return {
        "settings": await get_settings(),
        "totals": totals,
        "checks": checks,
        "all_ok": all(c["ok"] for c in checks),
        "errors": errors[:120],
        "warnings": warnings[:120],
        "balances": {
            "cash": balances.get("cash_balance", 0.0),
            "bank": balances.get("bank_balance", 0.0),
            "mbway": balances.get("mbway_balance", 0.0),
        },
    }


# ---------------------------------------------------------------- limpeza
async def reset_pilot(actor_email: str) -> dict:
    """Remove toda a atividade do piloto e repõe saldos e stock ao estado anterior."""
    db = await _db()
    srv = _srv()
    runs = await db.pilot_runs.find({}, {"_id": 0}).to_list(500)
    client_deltas = {}
    stock_deltas = {}
    for run in runs:
        for cid, delta in (run.get("client_deltas") or {}).items():
            agg = client_deltas.setdefault(cid, {f: 0.0 for f in CLIENT_FIELDS})
            for field in CLIENT_FIELDS:
                agg[field] = round(agg[field] + float(delta.get(field) or 0), 2)
        for pid, qty in (run.get("stock_deltas") or {}).items():
            stock_deltas[pid] = int(stock_deltas.get(pid, 0)) + int(qty)

    for cid, delta in client_deltas.items():
        inc = {field: -value for field, value in delta.items() if abs(float(value or 0)) > 0.001}
        if inc:
            await db.clients.update_one({"id": cid}, {"$inc": inc})
    for pid, qty in stock_deltas.items():
        if qty:
            await db.products.update_one({"id": pid}, {"$inc": {"quantity": -int(qty)}})

    request_ids = [
        r["id"]
        for r in await db.consumption_requests.find({"pilot": True}, {"_id": 0, "id": 1}).to_list(
            20000
        )
    ]
    removed = {}
    for coll in PILOT_COLLECTIONS:
        res = await db[coll].delete_many({"pilot": True})
        removed[coll] = res.deleted_count
    if request_ids:
        extra = await db.socio_messages.delete_many({"request_id": {"$in": request_ids}})
        removed["socio_messages"] = removed.get("socio_messages", 0) + extra.deleted_count

    for cid in client_deltas:
        try:
            await srv._sync_quota_paid_status(cid)
        except Exception:  # noqa: BLE001
            logger.exception("Piloto: falha ao sincronizar cotas de %s", cid)

    await db.pilot_runs.delete_many({})
    await save_settings(active=False, accelerated=False, busy=False, last_day=None)
    await srv._audit(
        "pilot_reset",
        actor_email,
        entity="pilot",
        summary=(
            f"Modo piloto limpo · {removed.get('sales', 0)} vendas, "
            f"{removed.get('payments', 0)} pagamentos, "
            f"{removed.get('consumption_requests', 0)} pedidos removidos · "
            f"{len(client_deltas)} sócios e {len(stock_deltas)} produtos repostos"
        ),
    )
    return {"removed": removed, "clients": len(client_deltas), "products": len(stock_deltas)}
