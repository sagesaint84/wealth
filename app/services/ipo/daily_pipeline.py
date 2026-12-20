"""Implementation delegated by the public service facade.

Runtime service references retain existing integration hooks.
"""
from __future__ import annotations

def _run_ipo_daily_pipeline(kind_client, krx_client, dart_client, notifier, target_date_str, dry_run, username, naver_client, market_only, user_side_effects, kind_schedule_snapshot):
    """Runs the daily IPO refresh and notification pipeline."""
    import app.services.ipo.orchestrator as services
    if not target_date_str:
        target_date_str = services.datetime.now(services.KST).strftime("%Y-%m-%d")

    sources_status: dict[str, str] = {}
    market_only_touched_ids: set[str] = set()
    # Refresh always reconciles one immutable in-memory snapshot and writes once.
    market = services.copy.deepcopy(services.read_market_store())

    # Historical snapshots may hold a DART-document number falsely parsed as a
    # general-IPO offer band. Clear that stale data only during enriched
    # refreshes, before score calculation, without changing light refreshes.
    if not market_only:
        services._clear_spac_offer_bands(market.get("ipos", []))

    # 1. Source availability check
    kind = kind_client or services.KindClient()
    krx = krx_client or services.KrxClient()
    naver = naver_client or services.NaverIpoClient()
    dart = dart_client or services.DartClient(username=username)

    # Check DART
    if not dart.is_configured():
        sources_status["dart"] = "source_unavailable (api_key_missing)"
    else:
        sources_status["dart"] = "source_unavailable (implementation_blocker: live DART network disabled)"

    sources_status["kind"] = "pending"

    # Full historical KRX/NAVER scans are intentionally excluded from
    # every routine refresh. They are available only through the explicit
    # Historical Data > KRX full-history reconciliation action.
    sources_status["krx"] = "not_requested (historical_sync_only)"
    sources_status["naver"] = "not_requested (historical_sync_only)"

    # 2. KIND is the routine schedule source in both light and enriched refreshes.
    market_schedule_rows_synced = False
    schedule_from, schedule_to = services._schedule_window(target_date_str)
    kind_snapshot: dict[str, Any] = {}
    try:
        kind_from, kind_to = services._kind_filing_window(target_date_str)
        parsed_items = kind.fetch_pubofr_schedule_items(from_date=kind_from, to_date=kind_to)
        if not isinstance(parsed_items, list) or any(not isinstance(item, dict) for item in parsed_items):
            raise ValueError("KIND schedule response must be a list of objects")
        # Keep the unmodified provider snapshot for the adapter's wider discovery window.
        kind_snapshot["items"] = services.copy.deepcopy(parsed_items)
        items = [services.copy.deepcopy(item) for item in parsed_items
                 if services._kind_item_relevant_to_schedule(item, schedule_from, schedule_to)]
        sources_status["kind"] = f"sync_ok (relevant={len(items)}, parsed={len(parsed_items)})"
        observed_at = services.datetime.now(services.KST).isoformat()
        schedule_market = services.copy.deepcopy(market)
        touched_ids: set[str] = set()
        # Share the discovery union's conservative identity reconciliation, including SPAC aliases.
        from app.services.ipo.source_discovery import _apply_observation
        for item in items:
            item.setdefault("listing_track", "spac" if services.is_spac_ipo(item) else "general")
            item.setdefault("sources", {})["kind"] = {
                "schedule_source": "pubofrprogcom",
                "filing_date": item.get("filing_date"),
                "expected_listing_date": item.get("expected_listing_date"),
                "kind_bz_procs_no": item.get("kind_bz_procs_no"),
                "observed_at": observed_at,
            }
            merged, review_required = _apply_observation(schedule_market, item, source_name="kind")
            if not review_required:
                if merged.get("ipo_id"):
                    touched_ids.add(str(merged["ipo_id"]))
        market = schedule_market
        market_schedule_rows_synced = bool(touched_ids)
        if market_only:
            market_only_touched_ids.update(touched_ids)
    except services.ExternalNetworkDisabled:
        sources_status["kind"] = "source_unavailable (external_network_disabled)"
        kind_snapshot["error"] = sources_status["kind"]
    except Exception as exc:
        services.logger.warning("KIND sync error: %s", exc)
        sources_status["kind"] = f"source_error ({type(exc).__name__})"
        kind_snapshot["error"] = sources_status["kind"]

    if kind_schedule_snapshot is not None:
        kind_schedule_snapshot.update(kind_snapshot)

    # 3 & 4. DART structured / filings & parsed features.  Interactive market
    # refreshes intentionally exclude this expensive enrichment and all user data.
    if market_only:
        sources_status["dart"] = "not_requested (market_only)"
    elif not dart.is_configured():
        sources_status["dart"] = "source_unavailable (api_key_missing)"
    else:
        try:
            existing_store = market
            unresolved = [
                ipo for ipo in existing_store.get("ipos", [])
                if not str(ipo.get("corp_code") or "").strip()
                and (str(ipo.get("stock_code") or "").strip() or services.normalize_company_name(str(ipo.get("company_name") or "")))
            ]
            # corpCode.xml is a large official master; resolve only in the
            # enriched path and only when an IPO still needs a corp code.
            if unresolved:
                corp_master = dart.get_corp_code_master()
                services._resolve_missing_dart_corp_codes(existing_store.get("ipos", []), corp_master)

            # Check market store for candidates needing DART filing/feature sync.
            candidates = [
                ipo for ipo in existing_store.get("ipos", [])
                if ipo.get("corp_code")
            ]

            dart_sync_count = 0
            parser = services.DartSemanticParser()

            for cand in candidates:
                corp_code = str(cand["corp_code"]).strip()
                sub_start = str(cand.get("subscription_start") or "")[:10]
                # Scores may use only information available before subscription opens.
                score_as_of = sub_start if sub_start else target_date_str

                # Determine 1-year search window prior to score_as_of
                try:
                    dt = services.datetime.strptime(score_as_of, "%Y-%m-%d").date() - services.timedelta(days=1)
                    bgn_de = (dt - services.timedelta(days=365)).strftime("%Y%m%d")
                    end_de = dt.strftime("%Y%m%d")
                except Exception:
                    bgn_de = "20210101"
                    end_de = target_date_str.replace("-", "")

                # 1. Fetch filing list
                filings_resp = dart.get_filing_list(
                    corp_code=corp_code,
                    bgn_de=bgn_de,
                    end_de=end_de,
                    pblntf_detail_ty="C001",
                    last_reprt_at="N",
                )
                filings = filings_resp.get("list", [])
                if not filings:
                    continue

                # 2. Point-in-time filing selection
                target_filing = services.select_point_in_time_filing(filings, score_as_of=score_as_of)
                if not target_filing:
                    continue

                rcept_no = target_filing.get("rcept_no")
                source_date = target_filing.get("rcept_dt", score_as_of)

                # 3. Optional structured data from estkRs
                structured_data: dict[str, Any] = {}
                try:
                    estk_resp = dart.get_equity_registration_statements(
                        corp_code=corp_code,
                        bgn_de=bgn_de,
                        end_de=end_de,
                    )
                    structured_data = services.normalize_equity_registration_response(estk_resp)
                except Exception:
                    services.logger.debug("Optional DART structured data fetch failed")

                # 4. Download document ZIP & extract text
                parsed_features: dict[str, Any] = {}
                is_spac = services.is_spac_ipo(cand)
                offer_band: tuple[float, float] | None = None
                offer_band_from_structured = False
                if not is_spac:
                    offer_band = parser.extract_offer_band_from_structured(structured_data)
                    offer_band_from_structured = offer_band is not None
                if rcept_no:
                    try:
                        zip_bytes = dart.download_document_zip(rcept_no)
                        doc_text = services.extract_document_text_from_zip(zip_bytes)
                        parsed_features = parser.parse_document(
                            doc_text=doc_text,
                            rcept_no=rcept_no,
                            source_date=source_date,
                        )
                        if not is_spac and offer_band is None:
                            offer_band = parser.extract_offer_band(doc_text)
                    except Exception:
                        services.logger.warning("DART document extraction/parsing failed")

                if parsed_features or structured_data:
                    dart_meta: dict[str, Any] = {
                        "rcept_no": rcept_no,
                        "source_date": source_date,
                        "report_nm": target_filing.get("report_nm"),
                        "synced_at": services.datetime.now(services.KST).isoformat(),
                    }
                    if structured_data:
                        dart_meta["structured"] = structured_data

                    update_payload = {
                        "ipo_id": cand.get("ipo_id"),
                        "company_name": cand.get("company_name"),
                        "corp_code": corp_code,
                        "features": parsed_features,
                        "sources": {
                            "dart": dart_meta,
                        },
                    }
                    if not is_spac and offer_band is not None:
                        low, high = offer_band
                        update_payload["offer_band_low"] = low
                        update_payload["offer_band_high"] = high
                        band_source = {
                            "value": None,
                            "source": "dart_structured" if offer_band_from_structured else "dart_document",
                            "source_date": source_date,
                            "confidence": "high",
                        }
                        update_payload["sources"]["offer_band_low"] = {**band_source, "value": low}
                        update_payload["sources"]["offer_band_high"] = {**band_source, "value": high}
                    services.merge_ipo_record(market, update_payload)
                    dart_sync_count += 1

            if dart_sync_count > 0:
                sources_status["dart"] = "sync_ok"
            else:
                sources_status["dart"] = "transport_ok"
        except NotImplementedError:
            sources_status["dart"] = "implementation_blocker"
        except services.DartAuthError as exc:
            services.logger.warning("DART authentication error")
            sources_status["dart"] = f"configuration_error ({services._dart_error_code(exc)})"
        except Exception as exc:
            services.logger.warning("DART enrichment failed")
            sources_status["dart"] = f"source_error ({services._dart_error_code(exc)})"

    # 5. Historical listing confirmation is explicit-only.
    # Do not fetch the all-listed KRX master or NAVER's paginated completed IPO
    # history during normal/manual/daily refreshes. The historical-import dialog
    # owns full-history reconciliation and actually applies reviewed KRX changes.
    krx_master: list[dict[str, Any]] = []
    krx_fetch_ok = False
    naver_completed: list[dict[str, Any]] = []
    naver_fetch_ok = False

    # 6. Reconcile: load existing market store (NEVER overwrite with empty if sources fail)
    ipos = market.get("ipos", [])

    if krx_fetch_ok and naver_fetch_ok:
        krx_by_code: dict[str, list[dict[str, Any]]] = {}
        for row in krx_master:
            c = str(row.get("stock_code") or "").strip()
            if c:
                krx_by_code.setdefault(c, []).append(row)

        naver_by_code: dict[str, list[dict[str, Any]]] = {}
        for row in naver_completed:
            c = str(row.get("stock_code") or "").strip()
            if c:
                naver_by_code.setdefault(c, []).append(row)

        candidates: list[dict[str, Any]] = []
        planned: list[tuple[dict[str, Any], dict[str, Any], dict[str, Any], str]] = []
        ambiguous_count = 0

        for ipo in ipos:
            stock_code = str(ipo.get("stock_code") or "").strip()
            if not stock_code:
                continue
            candidates.append(ipo)

            krx_matches = krx_by_code.get(stock_code, [])
            naver_matches = naver_by_code.get(stock_code, [])

            if len(krx_matches) > 1 or len(naver_matches) > 1:
                ambiguous_count += 1
                continue

            if len(krx_matches) != 1 or len(naver_matches) != 1:
                continue

            krx_row = krx_matches[0]
            naver_row = naver_matches[0]

            # Condition C: ipo_status == "상장"
            if str(naver_row.get("ipo_status") or "").strip() != "상장":
                continue

            # Condition D & E: lcalDate valid YYYY-MM-DD and <= target_date_str
            actual_date = str(naver_row.get("actual_listing_date") or "").strip()
            if not actual_date or not services.re.match(r"^\d{4}-\d{2}-\d{2}$", actual_date):
                continue
            try:
                actual_dt = services.datetime.strptime(actual_date, "%Y-%m-%d").date()
                target_dt = services.datetime.strptime(target_date_str, "%Y-%m-%d").date()
                if actual_dt > target_dt:
                    # Future date guard
                    continue
            except Exception:
                continue

            # Condition G: Market consistency
            naver_mkt = str(naver_row.get("market_type") or "").upper().strip()
            krx_mkt = str(krx_row.get("market_code") or krx_row.get("marketCode") or "").upper().strip()
            if naver_mkt == "KOSDAQ" and krx_mkt == "KSQ":
                pass
            elif naver_mkt == "KOSPI" and krx_mkt == "STK":
                pass
            else:
                # Market mismatch or unsupported market
                continue

            planned.append((ipo, naver_row, krx_row, actual_date))

        # Two-phase mutation: apply all planned promotions
        observed_at = services.datetime.now(services.KST).isoformat()
        for ipo, naver_row, krx_row, actual_date in planned:
            ipo["actual_listing_date"] = actual_date
            sources = ipo.setdefault("sources", {})
            sources["naver"] = {
                "listing_confirmation_source": "ipo_progress_LISTING",
                "ipo_code": naver_row.get("raw_ipo_code"),
                "company_name": naver_row.get("company_name"),
                "market_type": naver_row.get("market_type"),
                "ipo_status": naver_row.get("ipo_status"),
                "actual_listing_date": actual_date,
                "gsr_class": naver_row.get("gsr_class"),
                "observed_at": observed_at,
            }
            sources["krx"] = {
                "listing_confirmation_source": "finder_stkisu",
                "short_code": krx_row.get("stock_code"),
                "full_code": krx_row.get("full_code"),
                "company_name": krx_row.get("company_name"),
                "market_code": krx_row.get("market_code") or krx_row.get("marketCode"),
                "observed_at": observed_at,
            }

        sources_status["naver"] = (
            f"sync_ok (completed={len(naver_completed)}, confirmed={len(planned)}, ambiguous={ambiguous_count})"
        )

    from app.services.ipo.daily_pipeline_finalize import finalize_pipeline
    return finalize_pipeline(ipos, market_only, market_only_touched_ids, user_side_effects, username,
                             target_date_str, notifier, dry_run, market_schedule_rows_synced, market, sources_status, services)
