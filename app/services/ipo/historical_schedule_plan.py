"""Plan historical NPay observations without persisting market data."""
from __future__ import annotations
import copy
from datetime import date
from typing import Any
from app.services.ipo.identity import is_spac_ipo, normalize_company_name, spac_name_key
from app.services.ipo.source_observation import _apply_observation, _exact_name_candidates


def plan_npay_historical_storage(observations: list[dict[str, Any]], market: dict[str, Any],
                                *, target_date_str: str) -> dict[str, Any]:
    """Pure offering-level plan; validate merges on copies, never write market/users."""
    from app.services.ipo.identity import find_matching_ipo, generate_ipo_id
    target = date.fromisoformat(target_date_str)
    existing = market.get("ipos", [])
    fields = ("subscription_start", "subscription_end", "expected_listing_date",
              "actual_listing_date", "final_offer_price", "lead_managers")
    groups: dict[str, list[dict[str, Any]]] = {}
    for raw in observations:
        item = copy.deepcopy(raw)
        code = str(item.get("stock_code") or "").strip()
        if not code:
            raise ValueError("Historical observation requires a stock code")
        groups.setdefault(code, []).append(item)
    plan = []
    for code, rows in groups.items():
        reasons = []
        names = {normalize_company_name(str(row.get("company_name") or "")) for row in rows}
        if len(names) != 1 or not all(names):
            reasons.append("observed_name_conflict")
        item = {"stock_code": code, "company_name": rows[0].get("company_name", "")}
        evidence = {}
        for field in fields:
            observed = [row for row in rows if row.get(field) not in (None, "", [])]
            if not observed:
                continue
            if any(row[field] != observed[0][field] for row in observed):
                reasons.append(f"observed_field_conflict:{field}")
                continue
            value = copy.deepcopy(observed[0][field])
            source = observed[0].get("sources", {}).get("npay", {})
            if field.endswith("date") or field.startswith("subscription_"):
                try:
                    if date.fromisoformat(value).isoformat() != value:
                        raise ValueError("Noncanonical date")
                except (ValueError, TypeError):
                    reasons.append(f"invalid_date:{field}")
                    continue
            if field == "actual_listing_date" and not all(
                    row.get("sources", {}).get("npay", {}).get("schedule_source") == "npay_stock_completed_ipo"
                    and row.get("sources", {}).get("npay", {}).get("ipo_status") == "상장"
                    and date.fromisoformat(row[field]) <= target for row in observed):
                reasons.append("actual_listing_completion_evidence_missing")
                continue
            if not source.get("url") or not source.get("observed_at"):
                reasons.append(f"field_provenance_missing:{field}")
            item[field] = value
            evidence[field] = {"source": "npay", "value": value,
                               "url": source.get("url"), "observed_at": source.get("observed_at"),
                               "raw_field": source.get("field_paths", {}).get(field)}
        if item.get("subscription_start") and item.get("subscription_end") and item["subscription_start"] > item["subscription_end"]:
            reasons.append("invalid_subscription_period")
        if (item.get("actual_listing_date") and item.get("expected_listing_date")
                and item["actual_listing_date"] != item["expected_listing_date"]):
            reasons.append("expected_actual_listing_conflict")
        coded = [row for row in existing if str(row.get("stock_code") or "").strip() == code]
        named = _exact_name_candidates(item, existing)
        aliases = [row for row in existing if is_spac_ipo(item) and is_spac_ipo(row)
                   and spac_name_key(row) == spac_name_key(item)]
        match = coded[0] if len(coded) == 1 else None
        basis = "stock_code" if match else None
        if len(coded) > 1:
            reasons.append("duplicate_saved_stock_code")
        if match is None and not coded and len(named) == 1:
            candidate = named[0]
            if (not candidate.get("stock_code") and all(item.get(field) and item[field] == candidate.get(field)
                    for field in ("subscription_start", "subscription_end"))):
                match, basis = candidate, "exact_name_and_complete_subscription_period"
        if match:
            if normalize_company_name(match.get("company_name", "")) not in names:
                reasons.append("saved_name_conflict")
            if not match.get("ipo_id") or sum(row.get("ipo_id") == match.get("ipo_id") for row in existing) != 1:
                reasons.append("saved_ipo_id_conflict")
            for field in fields:
                if item.get(field) not in (None, "", []) and match.get(field) not in (None, "", [], item[field]):
                    reasons.append(f"saved_field_conflict:{field}")
            if (item.get("actual_listing_date") and not item.get("subscription_start")
                    and item["actual_listing_date"] not in (match.get("expected_listing_date"), match.get("actual_listing_date"))):
                reasons.append("listing_offering_link_unproven")
        elif named or aliases:
            reasons.append("name_or_spac_alias_requires_review")
        else:
            if not item.get("subscription_start") or not item.get("subscription_end"):
                reasons.append("new_offering_period_missing")
            matched, review = find_matching_ipo(item, existing)
            if matched or review:
                reasons.append("existing_merge_identity_requires_review")
        patch = {field: copy.deepcopy(item[field]) for field in fields
                 if item.get(field) not in (None, "", []) and (match is None or match.get(field) in (None, "", []))}
        if match and not match.get("stock_code"):
            patch["stock_code"] = code
        proposed_id = match.get("ipo_id") if match else generate_ipo_id(
            company_name=item["company_name"], stock_code=code, subscription_start=item.get("subscription_start"))
        if match is None and any(row.get("ipo_id") == proposed_id for row in existing):
            reasons.append("generated_ipo_id_collision")
        decision = "review_required" if reasons else ("no_change" if match and not patch else
                                                      "supplement" if match else "new_candidate")
        payload = None
        if decision in {"supplement", "new_candidate"}:
            # Reuse the existing merger on a private copy, retaining the selected ID.
            scratch = copy.deepcopy(market)
            payload = {"stock_code": code, "company_name": match["company_name"] if match else item["company_name"], **patch}
            if match is None:
                payload["listing_track"] = "spac" if is_spac_ipo(item) else "general"
            sources = copy.deepcopy(match.get("sources", {})) if match else {}
            sources.setdefault("schedule_fields", {}).update({key: evidence[key] for key in patch if key in evidence})
            sources["npay_historical_observations"] = [copy.deepcopy(row.get("sources", {}).get("npay", {})) for row in rows]
            latest = max(sources["npay_historical_observations"], key=lambda row: str(row.get("observed_at") or ""))
            sources["npay"] = {**latest, "schedule_source": "npay_historical_aggregate"}
            payload["sources"] = sources
            # Supply the full proven period for identity resolution, including
            # already-saved values; the resolver must not need an identity bypass.
            identity_input = copy.deepcopy(payload)
            for field in ("subscription_start", "subscription_end"):
                if item.get(field):
                    identity_input[field] = item[field]
            merged, review = _apply_observation(scratch, identity_input, source_name="npay")
            if review or merged.get("ipo_id") != proposed_id or any(merged.get(key) != value for key, value in patch.items()):
                reasons.append("existing_merge_result_mismatch")
                decision = "review_required"
            allowed = set(patch) | {"sources", "updated_at"}
            if (match and any(merged.get(key) != value for key, value in match.items() if key not in allowed)):
                reasons.append("retained_record_would_change")
                decision = "review_required"
            if len(scratch.get("ipos", [])) != len(existing) + (0 if match else 1):
                reasons.append("unexpected_record_count_change")
                decision = "review_required"
            for original in existing:
                if match and original is match:
                    continue
                if original not in scratch.get("ipos", []):
                    reasons.append("unrelated_market_record_would_change")
                    decision = "review_required"
        plan.append({"stock_code": code, "company_name": item["company_name"], "observation_count": len(rows),
                     "ipo_id": match.get("ipo_id") if match else None, "proposed_ipo_id": proposed_id,
                     "identity_basis": basis, "decision": decision, "reasons": sorted(set(reasons)),
                     "patch": patch if decision in {"supplement", "new_candidate"} else {},
                     "merge_input": identity_input if decision in {"supplement", "new_candidate"} else None,
                     "field_evidence": evidence, "observations": rows})
    for entry in plan:
        if entry["ipo_id"] and sum(row["ipo_id"] == entry["ipo_id"] for row in plan) > 1:
            entry.update(decision="review_required", patch={}, merge_input=None)
            entry["reasons"].append("multiple_codes_target_same_ipo_id")
    counts = {key: sum(row["decision"] == key for row in plan)
              for key in ("new_candidate", "supplement", "no_change", "review_required")}
    return {"plan": plan, "summary": counts,
            "expected_market_record_changes": counts["new_candidate"] + counts["supplement"],
            "storage_write": False}
