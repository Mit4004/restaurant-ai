import json

with open('backend/data/sentiment_scores.json', encoding='utf-8') as f:
    s = json.load(f)
print(f'sentiment_scores.json: {len(s)} items')
print('  Top 3:', [(x["item_name"], x["sentiment_score"], x["sentiment_label"]) for x in s[:3]])

with open('backend/data/menu_analytics.json', encoding='utf-8') as f:
    m = json.load(f)
print(f'menu_analytics.json: {len(m["items"])} dishes, {len(m["category_summary"])} categories')
print('  KPIs:', m["kpis"])
print('  Sample Star item:', next((x["item_name"] for x in m["items"] if x["classification"]=="Star"), "none"))

with open('backend/data/combo_rules.json', encoding='utf-8') as f:
    c = json.load(f)
print(f'combo_rules.json: {len(c)} combos')
if c:
    print('  Sample combo:', c[0]["items"], '| price:', c[0]["combo_price"])

with open('backend/data/price_suggestions.json', encoding='utf-8') as f:
    p = json.load(f)
print(f'price_suggestions.json: {len(p)} items')
if p:
    sample = p[0]
    print('  Top impact item:', sample["item_name"])
    print('  Current:', sample["current_price"], '-> Suggested:', sample["suggested_price"])
    print('  Action:', sample["action"], '| Est profit impact:', sample["est_profit_impact"])
