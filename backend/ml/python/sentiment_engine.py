"""
Sentiment Analysis Engine
Uses real Swiggy menu data (swiggy_all_menus_india.csv) to derive
per-dish sentiment scores from ratings.  Weighted by Rating Count
so dishes with many reviews carry more statistical weight.
"""
import json, os
import pandas as pd
import numpy as np


def run(data_dir, output_dir):
    menus_path = os.path.join(data_dir, "swiggy_all_menus_india.csv")
    df = pd.read_csv(menus_path)

    # ── Clean ──────────────────────────────────────────────────────
    df = df.dropna(subset=["Dish Name", "Price (INR)", "Rating"])
    df = df[df["Price (INR)"] > 0]
    df = df[df["Rating"] > 0]                  # drop unrated items
    df = df[df["Rating Count"] >= 5]           # minimum review threshold
    df["Rating"] = df["Rating"].clip(0, 5)

    # ── Weighted sentiment score (0–1) ─────────────────────────────
    # Use Rating Count as weight → items with 1000 reviews matter more
    # than items with 5 reviews
    def weighted_mean(grp):
        w   = grp["Rating Count"]
        r   = grp["Rating"]
        wm  = np.average(r, weights=w) if w.sum() > 0 else r.mean()
        return pd.Series({
            "sentiment_score": round(wm / 5.0, 4),   # normalize to [0, 1]
            "avg_rating":      round(wm, 3),
            "review_count":    int(w.sum()),
            "variant_count":   len(grp),              # how many restaurants serve this dish
        })

    agg = (
        df.groupby(["Dish Name", "Category"])
          .apply(weighted_mean, include_groups=False)
          .reset_index()
    )

    # ── Sentiment label ────────────────────────────────────────────
    def label(s):
        if s >= 0.82: return "Excellent"
        if s >= 0.70: return "Positive"
        if s >= 0.55: return "Neutral"
        return "Negative"

    agg["sentiment_label"] = agg["sentiment_score"].apply(label)

    # ── Rename to match backend expectations ───────────────────────
    agg = agg.rename(columns={"Dish Name": "item_name", "Category": "category"})

    # Add a synthetic item_id (stable hash based on name)
    agg["item_id"] = agg["item_name"].apply(lambda x: abs(hash(x)) % 100_000)

    # Sort by sentiment descending
    agg = agg.sort_values("sentiment_score", ascending=False)

    result = agg.to_dict(orient="records")
    out_path = os.path.join(output_dir, "sentiment_scores.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)

    print(f"  [OK] sentiment_scores.json written ({len(result)} dishes, weighted-rating method)")
    return result


if __name__ == "__main__":
    base     = os.path.dirname(os.path.abspath(__file__))
    data_dir = os.path.join(base, "..", "..", "..", "datasets")
    out_dir  = os.path.join(base, "..", "..", "data")
    os.makedirs(out_dir, exist_ok=True)
    run(data_dir, out_dir)

