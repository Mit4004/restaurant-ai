"""
Revenue Intelligence Engine
Computes contribution margin, sales velocity, popularity score,
profitability score, and Boston Matrix classification for each dish.
Uses real Swiggy menu data (swiggy_all_menus_india.csv).
Ingredient cost is estimated at 35% of selling price (Indian restaurant standard).
"""
import json, os
import pandas as pd
import numpy as np


COST_RATIO = 0.35   # default ingredient cost as fraction of selling price

# Realistic category-based cost ratios for Indian restaurant items.
# These reflect actual F&B industry margins in India:
#   Beverages: low cost (syrups/water/tea) -> high margin
#   Breads: moderate cost (flour, butter) -> good margin
#   Mains/Curries: highest cost (proteins, masalas) -> lower margin
#   Desserts: moderate-low cost -> good margin
#   Starters/Snacks: moderate cost
CATEGORY_COST_MAP = {
    # Beverages
    "Beverages":          0.20,
    "Cold Drinks":        0.18,
    "Juices":             0.22,
    "Milkshakes":         0.25,
    "Lassi":              0.22,
    "Tea/Coffee":         0.18,
    "Mocktails":          0.20,
    # Breads
    "Breads":             0.38,
    "Roti":               0.35,
    "Naan":               0.38,
    # South Indian
    "South Indian":       0.32,
    # Starters & Snacks
    "Starters":           0.42,
    "Snacks":             0.38,
    "Street Food":        0.35,
    "Chaat":              0.30,
    # Rice dishes
    "Rice":               0.40,
    "Biryani":            0.45,
    "Fried Rice":         0.38,
    # Main course (highest cost — proteins & masalas)
    "Main Course":        0.48,
    "Chicken":            0.50,
    "Mutton":             0.52,
    "Seafood":            0.50,
    "Paneer":             0.42,
    # Desserts
    "Desserts":           0.28,
    "Ice Cream":          0.25,
    "Sweets":             0.30,
    # Pizza / Burgers / Fast Food
    "Pizza":              0.38,
    "Burgers":            0.40,
    "Wraps":              0.38,
    "Sandwiches":         0.36,
    # Combo / Thali
    "Thali":              0.44,
    "Combo":              0.42,
    "Recommended":        0.40,
}


def run(data_dir, output_dir):
    menus_path = os.path.join(data_dir, "swiggy_all_menus_india.csv")
    df = pd.read_csv(menus_path)

    # ── Clean ──────────────────────────────────────────────────────
    df = df.dropna(subset=["Dish Name", "Price (INR)", "Rating", "Rating Count"])
    df = df[df["Price (INR)"] > 0]
    df = df[df["Rating"] > 0]
    df = df[df["Rating Count"] >= 5]
    df["Rating"] = df["Rating"].clip(0, 5)
    df["Price (INR)"] = df["Price (INR)"].clip(upper=3000)   # remove outliers

    # ── Aggregate per dish+category ────────────────────────────────
    def agg_dish(grp):
        # Weighted average price (by rating count)
        w  = grp["Rating Count"]
        wm_price  = np.average(grp["Price (INR)"], weights=w)
        wm_rating = np.average(grp["Rating"],      weights=w)
        return pd.Series({
            "selling_price":    round(wm_price, 2),
            "avg_rating":       round(wm_rating, 3),
            # total_volume: sum of all rating counts = proxy for orders
            "total_volume":     int(w.sum()),
            "restaurant_count": len(grp),
        })

    agg = (
        df.groupby(["Dish Name", "Category"])
          .apply(agg_dish, include_groups=False)
          .reset_index()
          .rename(columns={"Dish Name": "item_name", "Category": "category"})
    )

    # ── Cost & Margin (category-aware) ──────────────────────────────────
    # Look up each item's category cost ratio; fall back to default COST_RATIO
    agg["cost_ratio"] = agg["category"].map(
        lambda cat: next(
            (v for k, v in CATEGORY_COST_MAP.items() if k.lower() in cat.lower() or cat.lower() in k.lower()),
            COST_RATIO
        )
    )
    agg["ingredient_cost"]      = (agg["selling_price"] * agg["cost_ratio"]).round(2)
    agg["contribution_margin"]  = (agg["selling_price"] - agg["ingredient_cost"]).round(2)
    agg["margin_pct"]           = ((agg["contribution_margin"] / agg["selling_price"]) * 100).round(2)
    agg["total_profit"]         = (agg["contribution_margin"] * agg["total_volume"]).round(2)
    agg["total_revenue"]        = (agg["selling_price"] * agg["total_volume"]).round(2)

    # ── Sales velocity (volume per 1000 restaurants as proxy for rate) ─
    agg["sales_velocity"] = (agg["total_volume"] / agg["restaurant_count"]).round(2)

    # ── Load sentiment scores if available ─────────────────────────
    try:
        sent_path = os.path.join(output_dir, "sentiment_scores.json")
        with open(sent_path, encoding="utf-8") as f:
            sent_data = json.load(f)
        sent = {s["item_name"]: s["sentiment_score"] for s in sent_data}
        agg["sentiment_score"] = agg["item_name"].map(sent).fillna(0.65)
    except Exception:
        agg["sentiment_score"] = 0.65

    # ── Popularity score (volume + sentiment) ─────────────────────
    max_vol = agg["total_volume"].max()
    agg["popularity_score"] = (
        agg["total_volume"] / max_vol * 0.65 +
        agg["sentiment_score"]             * 0.20 +
        agg["avg_rating"] / 5.0            * 0.15
    ).round(4)

    # ── Profitability score ────────────────────────────────────────
    max_profit = agg["total_profit"].max()
    agg["profitability_score"] = (agg["total_profit"] / max_profit).round(4)

    # ── Boston Matrix ──────────────────────────────────────────────
    # Use p50 (median) on BOTH axes so all 4 quadrants are evenly populated.
    # Classification happens on the full agg so thresholds are meaningful.
    pop_med  = agg["popularity_score"].quantile(0.50)
    prof_med = agg["margin_pct"].quantile(0.50)   # use margin_pct (real cost) not profitability_score

    def classify(row):
        hi_pop  = row["popularity_score"] >= pop_med
        hi_prof = row["margin_pct"]        >= prof_med
        if hi_pop  and hi_prof:      return "Star"
        if hi_pop  and not hi_prof:  return "Plow Horse"
        if not hi_pop and hi_prof:   return "Puzzle"
        return "Dog"

    agg["classification"] = agg.apply(classify, axis=1)

    # ── Stable item_id ─────────────────────────────────────────────
    agg["item_id"] = agg["item_name"].apply(lambda x: abs(hash(x)) % 100_000)

    # ── KPIs ───────────────────────────────────────────────────────
    total_rev = agg["total_revenue"].sum()
    total_vol = int(agg["total_volume"].sum())
    
    kpis = {
        "total_revenue":        round(total_rev, 2),
        "total_profit":         round(agg["total_profit"].sum(), 2),
        "total_orders":         total_vol,
        "avg_order_value":      round(total_rev / total_vol, 2) if total_vol > 0 else 0,
        "avg_selling_price":    round(agg["selling_price"].mean(), 2),
        "total_dishes":         int(len(agg)),
        "overall_margin_pct":   round(agg["margin_pct"].mean(), 2),
        "avg_rating":           round(agg["avg_rating"].mean(), 3),
        "star_items":           int((agg["classification"] == "Star").sum()),
        "dog_items":            int((agg["classification"] == "Dog").sum()),
    }

    # ── Simulated Trend (Swiggy represents a snapshot, so we generate a realistic trend) ──
    # Create 30 days of data ending today
    from datetime import datetime, timedelta
    dates = [(datetime.now() - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(29, -1, -1)]
    
    # Use total revenue logic to build a daily float with ~2% variance
    daily_avg_rev = total_rev / 365
    daily_avg_prof = kpis["total_profit"] / 365
    
    np.random.seed(42)
    daily_trend = []
    for d in dates:
        var = np.random.uniform(0.95, 1.05)
        daily_trend.append({
            "date": d,
            "revenue": round(daily_avg_rev * var, 2),
            "profit":  round(daily_avg_prof * (var - 0.02), 2) # Profit swings more
        })

    # ── Category distribution ──────────────────────────────────────
    cat_summary = (
        agg.groupby("category")
           .agg(
               dish_count=("item_name", "count"),
               avg_price=("selling_price", "mean"),
               avg_margin=("margin_pct", "mean"),
               total_volume=("total_volume", "sum"),
               avg_rating=("avg_rating", "mean"),
           )
           .round(2)
           .reset_index()
           .to_dict(orient="records")
    )

    # ── Per-Restaurant Analytics ───────────────────────────────────
    # We aggregate performance per individual restaurant
    # Note: df still has 'Restaurant Name'
    res_agg = (
        df.groupby("Restaurant Name")
          .agg(
              total_revenue=("Price (INR)", lambda p: (p * df.loc[p.index, "Rating Count"]).sum()),
              total_orders=("Rating Count", "sum"),
              avg_rating=("Rating", "mean"),
              dish_count=("Dish Name", "count"),
          )
          .round(2)
          .reset_index()
    )
    res_agg["total_profit"]    = (res_agg["total_revenue"] * (1 - COST_RATIO)).round(2)
    res_agg["avg_order_value"] = (res_agg["total_revenue"] / res_agg["total_orders"]).round(2)
    
    # Generate top items per restaurant (for the private dashboard)
    # This might be slow if we do it for all, so let's do it for the top X restaurants 
    # and especially for our demo target "Domino's Pizza"
    res_top_items = {}
    top_res_names = res_agg.sort_values("total_revenue", ascending=False).head(50)["Restaurant Name"].tolist()
    if "Domino's Pizza" not in top_res_names: top_res_names.append("Domino's Pizza")

    # Columns derived once for the whole market that describe the *dish*, not the
    # store: cost structure, Boston Matrix quadrant, popularity and a stable id.
    # Without these the per-restaurant dashboard has no margin or classification
    # to show, so join them onto every restaurant's item list.
    dish_attrs = agg[[
        "item_name", "category", "cost_ratio", "margin_pct",
        "popularity_score", "profitability_score", "sentiment_score",
        "classification", "item_id",
    ]]

    for r_name in top_res_names:
        r_df = df[df["Restaurant Name"] == r_name]
        items_df_r = (
            r_df.groupby(["Dish Name", "Category"])
                .apply(agg_dish, include_groups=False)
                .reset_index()
                .rename(columns={"Dish Name": "item_name", "Category": "category"})
                .merge(dish_attrs, on=["item_name", "category"], how="left")
        )

        # A dish only this restaurant sells won't be in the market aggregate;
        # fall back to the default cost ratio rather than emitting nulls.
        items_df_r["cost_ratio"] = items_df_r["cost_ratio"].fillna(COST_RATIO)
        items_df_r["margin_pct"] = items_df_r["margin_pct"].fillna(
            (1 - items_df_r["cost_ratio"]) * 100
        ).round(2)
        items_df_r["classification"] = items_df_r["classification"].fillna("Puzzle")
        items_df_r["popularity_score"] = items_df_r["popularity_score"].fillna(0.0)
        items_df_r["profitability_score"] = items_df_r["profitability_score"].fillna(0.0)
        items_df_r["sentiment_score"] = items_df_r["sentiment_score"].fillna(0.65)
        items_df_r["item_id"] = items_df_r["item_id"].fillna(
            items_df_r["item_name"].apply(lambda x: abs(hash(x)) % 100_000)
        ).astype(int)

        # Money figures use THIS restaurant's own price and volume, not the market's
        items_df_r["ingredient_cost"] = (items_df_r["selling_price"] * items_df_r["cost_ratio"]).round(2)
        items_df_r["contribution_margin"] = (items_df_r["selling_price"] - items_df_r["ingredient_cost"]).round(2)
        items_df_r["total_revenue"] = (items_df_r["selling_price"] * items_df_r["total_volume"]).round(2)
        items_df_r["total_profit"] = (items_df_r["contribution_margin"] * items_df_r["total_volume"]).round(2)

        res_top_items[r_name] = (
            items_df_r.sort_values("total_volume", ascending=False)
                      .head(100)  # Limit to 100 items for the restaurant too
                      .to_dict(orient="records")
        )

    restaurant_registry = {
        "stats": res_agg.set_index("Restaurant Name").to_dict(orient="index"),
        "top_items": res_top_items
    }

    # ── Stratified sample: 250 per Boston Matrix quadrant ───────────────
    # This ensures all 4 quadrants (Star, Plow Horse, Puzzle, Dog) are
    # always represented in the frontend, giving the owner a complete picture.
    PER_QUADRANT = 250
    quadrants = ["Star", "Plow Horse", "Puzzle", "Dog"]
    sampled_frames = []
    for q in quadrants:
        q_df = agg[agg["classification"] == q].sort_values("popularity_score", ascending=False)
        sampled_frames.append(q_df.head(PER_QUADRANT))
    items_df = pd.concat(sampled_frames).round(4)

    result = {
        "kpis":             kpis,
        "items":            items_df.to_dict(orient="records"),
        "category_summary": cat_summary,
        "daily_trend":      daily_trend
    }

    # Save outputs
    with open(os.path.join(output_dir, "menu_analytics.json"), "w", encoding="utf-8") as f:
        json.dump(result, f, indent=2, default=str, ensure_ascii=False)
    
    with open(os.path.join(output_dir, "restaurant_registry.json"), "w", encoding="utf-8") as f:
        json.dump(restaurant_registry, f, indent=2, default=str, ensure_ascii=False)

    print(f"  [OK] menu_analytics.json and restaurant_registry.json written")
    return result


if __name__ == "__main__":
    base     = os.path.dirname(os.path.abspath(__file__))
    data_dir = os.path.join(base, "..", "..", "..", "datasets")
    out_dir  = os.path.join(base, "..", "..", "data")
    os.makedirs(out_dir, exist_ok=True)
    run(data_dir, out_dir)

