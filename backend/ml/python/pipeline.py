"""
Master ML Pipeline Orchestrator
Run this once to generate all JSON data files consumed by the backend.
Uses real Swiggy datasets:
  - swiggy.csv                  (restaurant-level data)
  - swiggy_all_menus_india.csv  (dish-level menu data)
"""
import os, sys

BASE   = os.path.dirname(os.path.abspath(__file__))
DATA   = os.path.join(BASE, "..", "..", "..", "datasets")
OUTPUT = os.path.join(BASE, "..", "..", "data")
os.makedirs(OUTPUT, exist_ok=True)

sys.path.insert(0, BASE)

REQUIRED_FILES = [
    "swiggy.csv",
    "swiggy_all_menus_india.csv",
]

def validate_datasets():
    missing = []
    for fname in REQUIRED_FILES:
        fpath = os.path.join(DATA, fname)
        if not os.path.exists(fpath):
            missing.append(fname)
    if missing:
        print("[ERR] Missing required dataset files:")
        for f in missing:
            print(f"   • {f}  (expected at: {os.path.join(DATA, f)})")
        sys.exit(1)
    else:
        print(f"  [OK] Datasets validated: {', '.join(REQUIRED_FILES)}")

def main():
    print("=" * 60)
    print("  Restaurant AI — ML Pipeline (Swiggy Real Data)")
    print("=" * 60)

    print("\n[0/4] Validating datasets...")
    validate_datasets()

    # 1. Sentiment (needed by revenue engine for popularity score)
    print("\n[1/4] Running Sentiment Analysis...")
    import sentiment_engine
    sentiment_engine.run(DATA, OUTPUT)

    # 2. Revenue Intelligence
    print("\n[2/4] Running Revenue Intelligence Engine...")
    import revenue_engine
    revenue_engine.run(DATA, OUTPUT)

    # 3. Combo Recommendations
    print("\n[3/4] Running Combo Recommendation Engine...")
    import combo_engine
    combo_engine.run(DATA, OUTPUT)

    # 4. Price Optimization
    print("\n[4/4] Running Price Optimization Engine...")
    import price_optimizer
    price_optimizer.run(DATA, OUTPUT)

    print("\n" + "=" * 60)
    print("  Pipeline complete! All JSON files written to:")
    print(f"  {os.path.abspath(OUTPUT)}")
    print("=" * 60)

if __name__ == "__main__":
    main()

