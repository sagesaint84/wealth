from __future__ import annotations

from types import ModuleType

from fastapi import APIRouter, Request
from starlette.concurrency import run_in_threadpool


def create_planning_routers(runtime: ModuleType) -> tuple[APIRouter, APIRouter]:
    read_router = APIRouter()
    write_router = APIRouter()

    @read_router.get('/api/trading-costs')
    async def get_trading_costs(request: Request) -> dict:
        from app.services.trading_costs import read
        return await run_in_threadpool(read, runtime._require_authenticated_username(request))

    @write_router.post('/api/trading-costs')
    async def save_trading_costs(request: Request) -> dict:
        from app.services.trading_costs import save
        username = runtime._require_authenticated_username(request)
        try:
            payload = await request.json()
            if not isinstance(payload, dict):
                raise ValueError('입력 형식을 확인하세요.')
            return await run_in_threadpool(save, username, payload)
        except (ValueError, TypeError, KeyError) as exc:
            raise runtime.HTTPException(400, str(exc)) from exc

    @read_router.get('/api/rebalancing/{account_id}')
    async def get_rebalancing(account_id: str, request: Request) -> dict:
        from app.services.account_rebalancing import read_config, snapshot
        username = runtime._require_authenticated_username(request)
        try:
            data = await run_in_threadpool(runtime.get_full_dashboard_for_user, username=username, record_snapshots=False)
            return snapshot(data, read_config(username, account_id), account_id)
        except (ValueError, TypeError, KeyError) as exc:
            raise runtime.HTTPException(400, str(exc)) from exc

    @write_router.post('/api/rebalancing/{operation}')
    async def post_rebalancing(operation: str, request: Request) -> dict:
        from app.services.account_rebalancing import RebalancingConflict, save_targets, simulate
        username = runtime._require_authenticated_username(request)
        try:
            payload = await request.json()
        except ValueError as exc:
            raise runtime.HTTPException(400, 'JSON 입력 형식을 확인하세요.') from exc
        if not isinstance(payload, dict):
            raise runtime.HTTPException(400, '입력 형식을 확인하세요.')
        try:
            if operation == 'targets':
                return await run_in_threadpool(save_targets, username, payload)
            if operation == 'calculate':
                data = await run_in_threadpool(runtime.get_full_dashboard_for_user, username=username, record_snapshots=False)
                from app.services.trading_costs import read
                costs = await run_in_threadpool(read, username) if payload.get('use_saved_costs') is True else None
                return await run_in_threadpool(simulate, data, payload, costs)
            raise runtime.HTTPException(404, '지원하지 않는 작업입니다.')
        except RebalancingConflict as exc:
            raise runtime.HTTPException(409, str(exc)) from exc
        except (ValueError, TypeError, KeyError) as exc:
            raise runtime.HTTPException(400, str(exc)) from exc

    @read_router.get("/api/planning")
    async def get_planning(request: Request) -> dict:
        from app.services.planning import read_planning
        return read_planning(runtime._require_authenticated_username(request))

    @write_router.post("/api/planning/{operation}")
    async def save_planning(operation: str, request: Request) -> dict:
        from app.services.planning import mutate, PlanningConflict
        username = runtime._require_authenticated_username(request)
        payload = await request.json()
        if not isinstance(payload, dict):
            raise runtime.HTTPException(400, "입력 형식이 올바르지 않습니다.")
        try:
            if operation == "snapshot-all":
                source = str(payload.get("source") or "user_confirmed")
                if source not in {"auto", "user_confirmed"}:
                    raise ValueError("기록 출처를 확인하세요.")
                data = runtime.get_full_dashboard_for_user(username=username, record_snapshots=False)
                state, _snapshots = runtime.save_all_owner_net_worth_snapshots(data, username, source=source)
                return state
            return mutate(username, operation, payload)
        except PlanningConflict as exc:
            raise runtime.HTTPException(409, str(exc)) from exc
        except (ValueError, TypeError, KeyError, AttributeError) as exc:
            raise runtime.HTTPException(400, "입력값을 확인하세요. " + str(exc)) from exc

    return read_router, write_router
