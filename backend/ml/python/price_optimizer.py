"""
Price Optimization Engine
Analyzes demand (Rating Count) vs price elasticity to suggest optimal
price adjustments.  Uses real Swiggy menu data (swiggy_all_menus_india.csv).
Ingredient cost is estimated at 35% of selling price.
"""
import json, math, os
import pandas as pd
import numpy as np


COST_RATIO = 0.35


def run(data_dir, output_dir):
    menus_path = os.path.join(data_dir, "swiggy_all_menus_india.csv")
    df = pd.read_csv(menus_path)

    # ── Clean ──────────────────────────────────────────────────────
    df = df.dropna(subset=["Dish Name", "Price (INR)", "Rating", "Rating Count"])
    df = df[df["Price (INR)"] > 0]
    df = df[df["Price (INR)"] < 3000]   # clip extreme outliers
    df = df[df["Rating"] > 0]
    df = df[df["Rating Count"] >= 5]
    df["Rating"] = df["Rating"].clip(0, 5)

    # ── Aggregate per dish+category+restaurant ─────────────────────
    def agg_dish(grp):
        # The grouping columns are in the index or passed as group data
        w            = grp["Rating Count"]
        wm_price     = np.average(grp["Price (INR)"],   weights=w)
        wm_rating    = np.average(grp["Rating"],        weights=w)
        total_volume = int(w.sum())
        return pd.Series({
            "selling_price":    round(wm_price, 2),
            "avg_rating":       round(wm_rating, 3),
            "total_volume":     total_volume,
            "restaurant_count": len(grp),
        })

    agg = (
        df.groupby(["Dish Name", "Category", "Restaurant Name"])
          .apply(agg_dish, include_groups=False)
          .reset_index()
          .rename(columns={"Dish Name": "item_name", "Category": "category", "Restaurant Name": "restaurant_name"})
    )

    # ── Cost & Margin ──────────────────────────────────────────────
    agg["ingredient_cost"] = (agg["selling_price"] * COST_RATIO).round(2)
    agg["margin"]          = (agg["selling_price"] - agg["ingredient_cost"]).round(2)
    agg["margin_pct"]      = (agg["margin"] / agg["selling_price"]).round(4)

    # ── Per-restaurant demand score (percentile rank WITHIN restaurant) ──
    # This prevents chains like McDonald's from dominating the global volume scale
    # and making every independent restaurant item look like "low demand".
    agg["demand_pct_rank"] = (
        agg.groupby("restaurant_name")["total_volume"]
           .rank(pct=True)           # 0..1 rank within that restaurant
    ).round(4)

    # Blend in rating as a quality signal (30% weight)
    agg["demand_score"] = (
        agg["demand_pct_rank"] * 0.70 +
        agg["avg_rating"] / 5.0 * 0.30
    ).round(4)

    # Use median split (p50) so actions are spread more evenly across 4 buckets
    v_p50 = agg["demand_score"].quantile(0.50)
    m_p50 = agg["margin_pct"].quantile(0.50)

    suggestions = []
    for _, row in agg.iterrows():
        cur_price  = row["selling_price"]
        margin_pct = row["margin_pct"]
        demand     = row["demand_score"]
        ing_cost   = row["ingredient_cost"]

        hi_demand = demand    >= v_p50
        hi_margin = margin_pct >= m_p50

        if hi_demand and not hi_margin:
            suggested = round(cur_price * 1.10, 0)
            action    = "increase"
            rationale = "High demand with below-average margin — room to raise price"
        elif not hi_demand and hi_margin:
            suggested = round(cur_price * 0.90, 0)
            action    = "decrease"
            rationale = "Healthy margin but low demand — reduce to attract more orders"
        elif not hi_demand and not hi_margin:
            suggested = round(cur_price * 0.88, 0)
            action    = "bundle"
            rationale = "Low performer — bundle with popular item or promote"
        else:  # hi_demand and hi_margin
            suggested = round(cur_price * 1.05, 0)
            action    = "maintain"
            rationale = "Strong performer — small nudge to test ceiling"

        # Never price below the cost-recovery floor.
        floor     = max(ing_cost / 0.7, 5)
        suggested = max(suggested, floor)
        # Round to the nearest ₹5 for a menu-friendly number, but round *up*
        # when that would drop the price back under the floor. Without this,
        # anything under ₹2.50 rounded down to ₹0.
        suggested = round(suggested / 5) * 5
        if suggested < floor:
            suggested = math.ceil(floor / 5) * 5

        delta     = suggested - cur_price
        delta_pct = round((delta / cur_price) * 100, 1) if cur_price > 0 else 0

        suggestions.append({
            "item_id":            abs(hash(row["item_name"])) % 100_000,
            "item_name":          row["item_name"],
            "category":           row["category"],
            "restaurant_name":    row["restaurant_name"],
            "current_price":      round(cur_price, 2),
            "suggested_price":    int(suggested),
            "price_delta":        round(delta, 2),
            "price_delta_pct":    delta_pct,
            "action":             action,
            "rationale":          rationale,
            "est_profit_impact":  round((suggested - ing_cost) * row["total_volume"] * (1 + -1.5 * delta_pct / 100) - (cur_price - ing_cost) * row["total_volume"], 2),
            "demand_score":       round(demand, 4),
            "total_volume":       int(row["total_volume"]),
        })

    suggestions.sort(key=lambda x: x["est_profit_impact"], reverse=True)

    out_path = os.path.join(output_dir, "price_suggestions.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(suggestions, f, indent=2, ensure_ascii=False)

    print(f"  [OK] price_suggestions.json written ({len(suggestions)} items)")
    return suggestions


if __name__ == "__main__":
    base     = os.path.dirname(os.path.abspath(__file__))
    data_dir = os.path.join(base, "..", "..", "..", "datasets")
    out_dir  = os.path.join(base, "..", "..", "data")
    os.makedirs(out_dir, exist_ok=True)
    run(data_dir, out_dir)

