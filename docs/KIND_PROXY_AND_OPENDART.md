# OpenDART and KIND server access check

Checked on 2026-12-28 KST from the Oracle Wealth host (`ap-chuncheon-1`, KR).

| Source | Server result | Scope |
| --- | --- | --- |
| OpenDART `list.json`, `corpCode.xml` | HTTP 200 | Network access |
| OpenDART saved user credential | Validated | `company.json` credential check |
| OpenDART company master | 4,033 mapped stock codes | Actual credential |
| OpenDART value-up filings | 000080, 055550, 316140 parsed as `official_qualified`, business year 2025 | Actual credential and current filings |
| OpenDART 005930 | `valueup_filing_not_found` | No positive or negative qualification inferred |
| KIND high-dividend listing | HTTP 403 | Direct Oracle egress |

OpenDART's downloaded filings contained the explicit qualification in adjacent HTML table cells. The previous text-only parser did not retain those cell boundaries and left the first three examples at `high_dividend_value_not_verified`. The parser now requires an exact legal field label and a single adjacent `해당` or `미해당` value. Narrative language and conflicting rows remain unconfirmed. OpenDART does not replace the current KIND listing or prove absence of qualification when no filing is found.

## Optional KIND proxy

The KIND clients for the high-dividend list, ETF disclosures, IPO schedule and listed-company master accept `KIND_PROXY_URL` as an HTTP(S) proxy URL. The public snapshot builder accepts the same setting. OpenDART clients do not use this KIND-specific setting. Leave it unset for direct access.

The proxy must run on a separate, controlled egress IP and permit HTTPS `CONNECT` to `kind.krx.co.kr:443`. A proxy installed on the same Oracle host still has the same public egress IP and cannot establish whether an IP-dependent block would change. No separate proxy endpoint was available during this check, so proxied KIND success has **not** been verified and no proxy is active in production.

When a dedicated endpoint is available, configure the URL as a secret in the container environment and test the high-dividend listing, ETF disclosure, IPO schedule and company master from inside the container. Do not expose proxy credentials in logs or committed files. Confirm KIND access conditions before relying on the endpoint for scheduled collection.
