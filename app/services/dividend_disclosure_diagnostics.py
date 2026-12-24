"""Safe source diagnostics. Never expose request URLs or API credentials."""
import httpx


def source_failure(exc: Exception) -> str:
    if isinstance(exc, httpx.TimeoutException):
        return "timeout"
    if isinstance(exc, httpx.HTTPStatusError):
        return f"http_{exc.response.status_code}"
    if isinstance(exc, httpx.RequestError):
        return "network_error"
    return "response_error"
