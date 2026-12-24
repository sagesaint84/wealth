from fastapi import APIRouter, Request, Response
from types import ModuleType
from app.services import user_stock_rights_credentials as credentials


def create_stock_rights_credentials_router(runtime: ModuleType):
    router = APIRouter()

    @router.get("/api/user/stock-rights-config")
    async def get_config(request: Request, response: Response):
        username = runtime.get_current_username(request)
        response.headers["Cache-Control"] = "no-store"
        try:
            return credentials.status(username)
        except ValueError as exc:
            raise runtime.HTTPException(status_code=400, detail=str(exc)) from None

    @router.post("/api/user/stock-rights-config")
    async def save_config(request: Request):
        username = runtime.get_current_username(request)
        try:
            return credentials.save(username, await request.json())
        except ValueError as exc:
            raise runtime.HTTPException(status_code=400, detail=str(exc)) from None

    @router.delete("/api/user/stock-rights-config")
    async def delete_config(request: Request):
        credentials.delete(runtime.get_current_username(request))
        return {"configured": False}

    @router.post("/api/user/stock-rights-config/test")
    async def test_config(request: Request):
        username = runtime.get_current_username(request)
        return await runtime.asyncio.to_thread(credentials.verify, username)

    return router
