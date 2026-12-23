def confirm_npay_schedule(rows):
    for row in rows:
        sources = row.setdefault("sources", {})
        fields = sources.setdefault("schedule_fields", {})
        for key in ("subscription_start", "subscription_end", "final_offer_price"):
            if row.get(key):
                fields[key] = {"source": "npay", "value": row[key]}
    return rows
