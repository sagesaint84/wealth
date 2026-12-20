"""Session-bound selection, confirmation and edit tickets for the trade journal."""

import hashlib
import json

from itsdangerous import BadData

from app.services import trade_journal_store as store

IMPORT_REQUEST_BYTES = 512 * 1024
CONFIRM_REQUEST_BYTES = 2 * IMPORT_REQUEST_BYTES


def digest(*parts):
    return hashlib.sha256(json.dumps(parts, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def actor(runtime, request):
    return digest(request.state.user_id, runtime.get_current_username(request),
                  request.cookies.get(runtime.COOKIE_NAME, ""))


def sign(runtime, request, kind, data):
    return runtime._serializer.dumps([actor(runtime, request), data], salt="journal-v1-" + kind)


def verify(runtime, request, kind, ticket):
    store.text(ticket, CONFIRM_REQUEST_BYTES if kind == "confirm-v2" else 16000)
    try:
        who, data = runtime._serializer.loads(ticket, salt="journal-v1-" + kind, max_age=runtime.SESSION_MAX_AGE if kind == "edit" else 300)
    except BadData:
        raise store.JournalError("TICKET_EXPIRED", 409) from None
    store.check(who == actor(runtime, request), "DENIED", 403)
    return data
