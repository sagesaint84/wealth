"""Assemble the application's HTTP routes in registration order."""

from __future__ import annotations

from types import ModuleType

from fastapi import APIRouter


def register_application_routes(runtime: ModuleType) -> None:
    app = runtime.app

    def expose(*routers: APIRouter) -> None:
        vars(runtime).update(
            {route.name: route.endpoint for router in routers for route in router.routes}
        )

    def register(router: APIRouter) -> None:
        app.include_router(router)
        expose(router)

    # Some routes are exposed later than they are registered. Keep those steps separate.
    from app.routers.site_files import create_site_file_routers
    runtime.create_site_file_routers = create_site_file_routers

    root_assets_router, site_pages_router, site_samples_router = create_site_file_routers(runtime)
    runtime.root_assets_router = root_assets_router
    runtime.site_pages_router = site_pages_router
    runtime.site_samples_router = site_samples_router
    register(root_assets_router)

    app.router.lifespan_context = runtime.app_lifespan

    # 로그인 / 멀티유저 인증

    from app.services.auth_session import create_auth_session
    runtime.create_auth_session = create_auth_session

    vars(runtime).update(create_auth_session(runtime))

    from app.services.backup_security import create_backup_security
    runtime.create_backup_security = create_backup_security

    vars(runtime).update(create_backup_security(runtime))

    app.middleware("http")(runtime.require_login)

    from app.routers.auth import (
        FORCE_PASSWORD_PAGE_HTML,
        LOGIN_PAGE_HTML,
        _sanitize_return_to,
        create_auth_router,
    )
    runtime.FORCE_PASSWORD_PAGE_HTML = FORCE_PASSWORD_PAGE_HTML
    runtime.LOGIN_PAGE_HTML = LOGIN_PAGE_HTML
    runtime._sanitize_return_to = _sanitize_return_to
    runtime.create_auth_router = create_auth_router

    auth_router = create_auth_router(runtime)
    runtime.auth_router = auth_router
    register(auth_router)

    from app.routers.user_openapi import create_user_openapi_routers
    runtime.create_user_openapi_routers = create_user_openapi_routers

    user_openapi_read_router, user_openapi_management_router = create_user_openapi_routers(runtime)
    runtime.user_openapi_read_router = user_openapi_read_router
    runtime.user_openapi_management_router = user_openapi_management_router
    register(user_openapi_read_router)

    from app.routers.notification_settings import create_notification_settings_router
    runtime.create_notification_settings_router = create_notification_settings_router

    notification_settings_router = create_notification_settings_router(runtime)
    runtime.notification_settings_router = notification_settings_router
    register(notification_settings_router)

    from app.routers.toss_wts_session import create_toss_wts_session_router
    runtime.create_toss_wts_session_router = create_toss_wts_session_router

    toss_wts_session_router = create_toss_wts_session_router(runtime)
    runtime.toss_wts_session_router = toss_wts_session_router
    register(toss_wts_session_router)

    from app.routers.notification_integrations import create_notification_integrations_router
    runtime.create_notification_integrations_router = create_notification_integrations_router

    notification_integrations_router, notification_integration_helpers = create_notification_integrations_router(
        runtime
    )
    runtime.notification_integrations_router = notification_integrations_router
    runtime.notification_integration_helpers = notification_integration_helpers
    app.include_router(notification_integrations_router)
    vars(runtime).update(notification_integration_helpers)
    expose(notification_integrations_router)

    # KFTC Open Banking Phase 1 API (Per-User Scope)

    from app.routers.kftc_openbanking import create_kftc_openbanking_router
    runtime.create_kftc_openbanking_router = create_kftc_openbanking_router

    kftc_openbanking_router = create_kftc_openbanking_router(runtime)
    runtime.kftc_openbanking_router = kftc_openbanking_router
    register(kftc_openbanking_router)

    from app.routers.krx_credentials import create_krx_credentials_router
    runtime.create_krx_credentials_router = create_krx_credentials_router

    krx_credentials_router = create_krx_credentials_router(runtime)
    runtime.krx_credentials_router = krx_credentials_router
    register(krx_credentials_router)

    from app.routers.stock_rights_credentials import create_stock_rights_credentials_router
    register(create_stock_rights_credentials_router(runtime))

    register(user_openapi_management_router)

    from app.routers.admin_users import create_admin_users_router
    runtime.create_admin_users_router = create_admin_users_router

    admin_users_router = create_admin_users_router(runtime)
    runtime.admin_users_router = admin_users_router
    register(admin_users_router)

    # 기존 기능

    from app.routers.holdings import HoldingCreate, create_holdings_routers
    runtime.HoldingCreate = HoldingCreate
    runtime.create_holdings_routers = create_holdings_routers

    register(site_pages_router)

    from app.services.dashboard_composition import create_dashboard_composition
    runtime.create_dashboard_composition = create_dashboard_composition

    vars(runtime).update(create_dashboard_composition(runtime))

    from app.routers.accounts import create_accounts_routers
    runtime.create_accounts_routers = create_accounts_routers

    # Resolve these dependencies at request time to preserve existing Python callers and patches.
    portfolio_route_dependencies = {
        "get_current_username": lambda request: runtime.get_current_username(request),
        "financial_user_locks": lambda *args: runtime.financial_user_locks(*args),
        "read_portfolio": lambda **kwargs: runtime.read_portfolio(**kwargs),
        "write_portfolio": lambda data, **kwargs: runtime.write_portfolio(data, **kwargs),
        "get_family_members": lambda data: runtime.get_family_members(data),
    }
    runtime.portfolio_route_dependencies = portfolio_route_dependencies
    display_order_router, account_collection_router, account_changes_router = create_accounts_routers(
        **portfolio_route_dependencies,
        get_dashboard=lambda **kwargs: runtime.get_dashboard(**kwargs),
    )
    runtime.display_order_router = display_order_router
    runtime.account_collection_router = account_collection_router
    runtime.account_changes_router = account_changes_router

    app.include_router(display_order_router)

    from app.routers.dashboard_overview import create_dashboard_overview_router
    runtime.create_dashboard_overview_router = create_dashboard_overview_router
    from app.services.dividend_overview import create_dividend_overview
    runtime.create_dividend_overview = create_dividend_overview

    vars(runtime).update(create_dividend_overview(runtime))
    dashboard_overview_router = create_dashboard_overview_router(runtime)
    runtime.dashboard_overview_router = dashboard_overview_router
    register(dashboard_overview_router)

    from app.routers.financial_income import create_financial_income_router
    runtime.create_financial_income_router = create_financial_income_router

    financial_income_router = create_financial_income_router(runtime)
    runtime.financial_income_router = financial_income_router
    register(financial_income_router)

    from app.routers.actual_dividends import create_actual_dividends_router
    runtime.create_actual_dividends_router = create_actual_dividends_router

    # Keep the existing shared evidence cache and resolve app dependencies at call time.
    actual_dividends_router = create_actual_dividends_router(
        get_current_username=lambda request: runtime.get_current_username(request),
        get_dashboard=lambda **kwargs: runtime.get_dashboard(**kwargs),
        get_root_dir=lambda: runtime.ROOT_DIR,
        log_exception=lambda message: runtime.logger.exception(message),
        get_actual_dividend_summary=lambda *args, **kwargs: runtime.get_actual_dividend_summary(*args, **kwargs),
        _actual_dividend_evidence=lambda records, username: runtime._actual_dividend_evidence(records, username),
        create_dividend_record=lambda *args, **kwargs: runtime.create_dividend_record(*args, **kwargs),
        update_dividend_record=lambda *args, **kwargs: runtime.update_dividend_record(*args, **kwargs),
        delete_dividend_record=lambda *args, **kwargs: runtime.delete_dividend_record(*args, **kwargs),
        import_dividend_file_data=lambda *args, **kwargs: runtime.import_dividend_file_data(*args, **kwargs),
        clear_dividend_records=lambda *args, **kwargs: runtime.clear_dividend_records(*args, **kwargs),
        sync_historical_fx=lambda *args, **kwargs: runtime.sync_historical_fx(*args, **kwargs),
        recalculate_dividend_historical_fx=lambda *args, **kwargs: runtime.recalculate_dividend_historical_fx(*args, **kwargs),
        get_historical_fx_rate=lambda *args, **kwargs: runtime.get_historical_fx_rate(*args, **kwargs),
        get_historical_fx_quote=lambda *args, **kwargs: runtime.get_historical_fx_quote(*args, **kwargs),
        now=lambda: runtime.datetime.now(),
    )
    runtime.actual_dividends_router = actual_dividends_router
    register(actual_dividends_router)

    register(site_samples_router)

    # MoneyLog Unified Calendar API

    from app.routers.moneylog_calendar import create_moneylog_calendar_router
    runtime.create_moneylog_calendar_router = create_moneylog_calendar_router

    moneylog_calendar_router = create_moneylog_calendar_router(runtime)
    runtime.moneylog_calendar_router = moneylog_calendar_router
    register(moneylog_calendar_router)

    # IPO Subsystem API

    from app.routers.ipo_market import create_ipo_market_router
    runtime.create_ipo_market_router = create_ipo_market_router

    ipo_market_router = create_ipo_market_router(
        get_current_username=lambda request: runtime.get_current_username(request),
        log_exception=lambda message: runtime.logger.exception(message),
    )
    runtime.ipo_market_router = ipo_market_router
    register(ipo_market_router)

    from app.routers.notification_integrations import create_telegram_webhook_router
    runtime.create_telegram_webhook_router = create_telegram_webhook_router

    telegram_webhook_router = create_telegram_webhook_router(runtime)
    runtime.telegram_webhook_router = telegram_webhook_router
    register(telegram_webhook_router)

    from app.routers.ipo_applications import (
        _ipo_listing_date,
        _ipo_market_record,
        _ipo_source_broker_ids,
        _ipo_source_brokers,
        _validate_ipo_source_broker,
        create_ipo_applications_router,
    )
    runtime._ipo_listing_date = _ipo_listing_date
    runtime._ipo_market_record = _ipo_market_record
    runtime._ipo_source_broker_ids = _ipo_source_broker_ids
    runtime._ipo_source_brokers = _ipo_source_brokers
    runtime._validate_ipo_source_broker = _validate_ipo_source_broker
    runtime.create_ipo_applications_router = create_ipo_applications_router

    ipo_applications_router = create_ipo_applications_router(
        get_current_username=lambda request: runtime.get_current_username(request),
    )
    runtime.ipo_applications_router = ipo_applications_router
    register(ipo_applications_router)

    # Realized PnL API

    from app.routers.realized_pnl import create_realized_pnl_routers
    runtime.create_realized_pnl_routers = create_realized_pnl_routers

    realized_pnl_router, realized_pnl_import_router = create_realized_pnl_routers(
        get_current_username=lambda request: runtime.get_current_username(request),
        get_dashboard=lambda **kwargs: runtime.get_dashboard(**kwargs),
        get_root_dir=lambda: runtime.ROOT_DIR,
        log_exception=lambda message: runtime.logger.exception(message),
        get_pnl_summary=lambda *args, **kwargs: runtime.get_pnl_summary(*args, **kwargs),
        create_pnl_record=lambda *args, **kwargs: runtime.create_pnl_record(*args, **kwargs),
        update_pnl_record=lambda *args, **kwargs: runtime.update_pnl_record(*args, **kwargs),
        delete_pnl_record=lambda *args, **kwargs: runtime.delete_pnl_record(*args, **kwargs),
        clear_pnl_records=lambda *args, **kwargs: runtime.clear_pnl_records(*args, **kwargs),
        clear_pnl_records_for_broker=lambda *args, **kwargs: runtime.clear_pnl_records_for_broker(*args, **kwargs),
        import_pnl_file_data=lambda *args, **kwargs: runtime.import_pnl_file_data(*args, **kwargs),
        recalculate_pnl_historical_fx=lambda *args, **kwargs: runtime.recalculate_pnl_historical_fx(*args, **kwargs),
    )
    runtime.realized_pnl_router = realized_pnl_router
    runtime.realized_pnl_import_router = realized_pnl_import_router
    app.include_router(realized_pnl_router)

    holdings_clear_router, holdings_collection_router, holding_update_router = create_holdings_routers(
        **portfolio_route_dependencies,
        get_dashboard=lambda **kwargs: runtime.get_dashboard(**kwargs),
    )
    runtime.holdings_clear_router = holdings_clear_router
    runtime.holdings_collection_router = holdings_collection_router
    runtime.holding_update_router = holding_update_router

    app.include_router(holdings_clear_router)

    app.include_router(realized_pnl_import_router)
    expose(realized_pnl_router, realized_pnl_import_router)

    from app.routers.broker_sync import create_broker_status_router
    runtime.create_broker_status_router = create_broker_status_router

    broker_status_router = create_broker_status_router(runtime)
    runtime.broker_status_router = broker_status_router
    register(broker_status_router)

    from app.routers.toss_wts_feed import create_toss_wts_feed_router
    runtime.create_toss_wts_feed_router = create_toss_wts_feed_router

    toss_wts_feed_router = create_toss_wts_feed_router(runtime)
    runtime.toss_wts_feed_router = toss_wts_feed_router
    register(toss_wts_feed_router)

    from app.routers.broker_realized import create_broker_realized_routers
    runtime.create_broker_realized_routers = create_broker_realized_routers
    from app.services.broker_realized_destination import create_broker_realized_destination
    runtime.create_broker_realized_destination = create_broker_realized_destination

    vars(runtime).update(create_broker_realized_destination(runtime))

    kis_realized_router, nh_realized_router, kb_realized_router, kiwoom_realized_router = (
        create_broker_realized_routers(runtime)
    )
    runtime.kis_realized_router = kis_realized_router
    runtime.nh_realized_router = nh_realized_router
    runtime.kb_realized_router = kb_realized_router
    runtime.kiwoom_realized_router = kiwoom_realized_router
    register(kis_realized_router)
    register(nh_realized_router)
    register(kb_realized_router)
    register(kiwoom_realized_router)

    # Family accounts API

    app.include_router(account_collection_router)

    # Register the asset routers in the original savings and real-estate route order.
    from app.routers.real_estate import create_real_estate_router
    runtime.create_real_estate_router = create_real_estate_router
    from app.routers.savings_pension import create_savings_pension_router
    runtime.create_savings_pension_router = create_savings_pension_router

    savings_pension_router = create_savings_pension_router(
        get_current_username=lambda request: runtime.get_current_username(request),
    )
    runtime.savings_pension_router = savings_pension_router
    app.include_router(savings_pension_router)

    real_estate_router = create_real_estate_router(
        get_current_username=lambda request: runtime.get_current_username(request),
        financial_user_locks=lambda *args: runtime.financial_user_locks(*args),
        read_portfolio=lambda username: runtime.read_portfolio(username),
        now=lambda: runtime.datetime.now(),
    )
    runtime.real_estate_router = real_estate_router
    app.include_router(real_estate_router)

    # Keep the original Python endpoint names available to existing callers.
    expose(savings_pension_router, real_estate_router)

    # Family members CRUD API

    from app.routers.family_members import create_family_members_router
    runtime.create_family_members_router = create_family_members_router

    family_members_router = create_family_members_router(**portfolio_route_dependencies)
    runtime.family_members_router = family_members_router

    app.include_router(family_members_router)

    from app.routers.market_data import create_market_data_routers
    runtime.create_market_data_routers = create_market_data_routers

    market_overview_router, market_quotes_router = create_market_data_routers(runtime)
    runtime.market_overview_router = market_overview_router
    runtime.market_quotes_router = market_quotes_router
    register(market_overview_router)

    app.include_router(holdings_collection_router)

    app.include_router(account_changes_router)

    app.include_router(holding_update_router)

    # Keep the original Python endpoint names for direct callers.
    expose(
        display_order_router,
        account_collection_router,
        account_changes_router,
        holdings_clear_router,
        holdings_collection_router,
        holding_update_router,
        family_members_router,
    )

    from app.routers.data_transfer import create_data_transfer_router
    runtime.create_data_transfer_router = create_data_transfer_router

    data_transfer_router = create_data_transfer_router(runtime)
    runtime.data_transfer_router = data_transfer_router
    register(data_transfer_router)

    from app.routers.demo_reset import create_demo_reset_router
    runtime.create_demo_reset_router = create_demo_reset_router

    demo_reset_router = create_demo_reset_router(runtime)
    runtime.demo_reset_router = demo_reset_router
    register(demo_reset_router)

    from app.routers.planning import create_planning_routers
    runtime.create_planning_routers = create_planning_routers

    planning_read_router, planning_write_router = create_planning_routers(runtime)
    runtime.planning_read_router = planning_read_router
    runtime.planning_write_router = planning_write_router
    register(planning_read_router)

    from app.routers.color_preferences import create_color_preferences_router
    runtime.create_color_preferences_router = create_color_preferences_router

    color_preferences_router = create_color_preferences_router(runtime)
    runtime.color_preferences_router = color_preferences_router
    register(color_preferences_router)

    register(planning_write_router)

    from app.routers.asset_records import create_asset_records_router
    runtime.create_asset_records_router = create_asset_records_router

    asset_records_router = create_asset_records_router(runtime)
    runtime.asset_records_router = asset_records_router
    register(asset_records_router)

    from app.routers.broker_sync import create_broker_sync_routers
    runtime.create_broker_sync_routers = create_broker_sync_routers

    broker_sync_router, all_accounts_sync_router = create_broker_sync_routers(runtime)
    runtime.broker_sync_router = broker_sync_router
    runtime.all_accounts_sync_router = all_accounts_sync_router
    register(broker_sync_router)
    from app.routers.trade_journal import create_journal_router
    register(create_journal_router(runtime))

    from app.routers.price_refresh import create_price_refresh_routers
    runtime.create_price_refresh_routers = create_price_refresh_routers
    from app.services.portfolio_price_refresh import create_portfolio_price_refresh
    runtime.create_portfolio_price_refresh = create_portfolio_price_refresh

    refresh_prices_for_user, refresh_fx_for_user = create_portfolio_price_refresh(runtime)
    runtime.refresh_prices_for_user = refresh_prices_for_user
    runtime.refresh_fx_for_user = refresh_fx_for_user

    fx_refresh_router, prices_refresh_router = create_price_refresh_routers(runtime)
    runtime.fx_refresh_router = fx_refresh_router
    runtime.prices_refresh_router = prices_refresh_router
    register(fx_refresh_router)

    register(prices_refresh_router)

    register(market_quotes_router)

    register(all_accounts_sync_router)

    # Attach the ledger routes in their original position in the app.
    from app.routers.ledger import create_ledger_router
    runtime.create_ledger_router = create_ledger_router

    ledger_router = create_ledger_router(
        get_current_username=lambda request: runtime.get_current_username(request),
        get_root_dir=lambda: runtime.ROOT_DIR,
    )
    runtime.ledger_router = ledger_router
    register(ledger_router)

    from app.routers.ipo_web_actions import (
        ACTION_LANDING_HTML,
        _render_action_card,
        _validate_same_origin_request,
        create_ipo_web_actions_router,
    )
    runtime.ACTION_LANDING_HTML = ACTION_LANDING_HTML
    runtime._render_action_card = _render_action_card
    runtime._validate_same_origin_request = _validate_same_origin_request
    runtime.create_ipo_web_actions_router = create_ipo_web_actions_router

    ipo_web_actions_router = create_ipo_web_actions_router(runtime)
    runtime.ipo_web_actions_router = ipo_web_actions_router
    register(ipo_web_actions_router)

    # Web boundary only; the Docker executor is installed separately on Oracle.
    from app.system_update import register_update_routes
    runtime.register_update_routes = register_update_routes
    register_update_routes(
        app,
        app_version=runtime.APP_VERSION,
        secret=runtime.SECRET_KEY,
        username=runtime.get_current_username,
        origin=runtime._validate_same_origin_request,
        session_current=runtime._updater_session_current,
    )
