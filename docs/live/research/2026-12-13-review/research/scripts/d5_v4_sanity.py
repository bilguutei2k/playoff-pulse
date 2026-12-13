# D5 sanity: the known +0.58 / +0.21 split, recomputed from the 2026-11-23 study's stored per-game
# outputs (v4 told participation, told-{2016..2024}.json and games.csv; seasons up to 2023-24 only),
# with the study's own regression (intercept, HC1), then the same on 2021-22 to 2023-24 only, and the
# two-tier form (28+ against the rest) the protocol asks for.
import json, sys
import numpy as np
import pandas as pd
SRC = "/Users/bilguutei/dev/548-research-out"
g = pd.read_csv(f"{SRC}/games.csv", dtype={"id": str})
assert g.season.max() <= 2024
rows = []
for s in range(2016, 2025):
    rows += json.load(open(f"{SRC}/told-{s}.json"))
t = pd.DataFrame(rows); t["id"] = t.id.astype(str)
d = g[["id", "season", "etDate", "margin"]].merge(t.drop(columns=[c for c in ["season", "etDate", "margin", "y"] if c in t.columns]), on="id")
d = d[d.muToldP.notna() & d.A_H.notna() & d.A_A.notna()].copy()
d["res"] = d.margin - d.muToldP
d["x"] = d.A_A - d.A_H
for k in range(3):
    d[f"x{k}"] = d[f"A{k}_A"] - d[f"A{k}_H"]
d["xrest"] = d.x1 + d.x2

def hc1(sub, cols):
    X = np.column_stack([np.ones(len(sub)), sub[cols].to_numpy(float)]); y = sub.res.to_numpy(float)
    b = np.linalg.lstsq(X, y, rcond=None)[0]; e = y - X @ b
    inv = np.linalg.inv(X.T @ X); meat = X.T @ (X * (e ** 2)[:, None]); n, k = X.shape
    cov = inv @ meat @ inv * n / (n - k)
    return {c: [round(float(b[i + 1]), 4), round(float(np.sqrt(cov[i + 1, i + 1])), 4)] for i, c in enumerate(cols)}

def clustered(sub, cols):
    X = np.column_stack([np.ones(len(sub)), sub[cols].to_numpy(float)]); y = sub.res.to_numpy(float)
    b = np.linalg.lstsq(X, y, rcond=None)[0]; e = y - X @ b
    inv = np.linalg.inv(X.T @ X); n, k = X.shape
    meat = np.zeros((k, k)); G = 0
    for _, idx in sub.reset_index(drop=True).groupby("etDate").groups.items():
        sg = X[idx].T @ e[idx]; meat += np.outer(sg, sg); G += 1
    cov = inv @ meat @ inv * (G / (G - 1)) * ((n - 1) / (n - k))
    return {c: [round(float(b[i + 1]), 4), round(float(np.sqrt(cov[i + 1, i + 1])), 4)] for i, c in enumerate(cols)}

dev = d[d.season >= 2022]
out = {
    "source": "v4 told participation, 2026-11-23 study stored outputs (seasons 2015-16 to 2023-24)",
    "allSeasons": {"games": int(len(d)), "overall_HC1": hc1(d, ["x"]), "threeTiers_HC1": hc1(d, ["x0", "x1", "x2"]),
                    "twoTier_HC1": hc1(d, ["x0", "xrest"]), "twoTier_dateClustered": clustered(d, ["x0", "xrest"]),
                    "overall_dateClustered": clustered(d, ["x"])},
    "devSeasons2022to2024": {"games": int(len(dev)), "overall_dateClustered": clustered(dev, ["x"]), "twoTier_dateClustered": clustered(dev, ["x0", "xrest"]),
                             "bySeason_twoTier": {int(s): clustered(x, ["x0", "xrest"]) for s, x in dev.groupby("season")}},
}
json.dump(out, open("/Users/bilguutei/dev/548-review-research/d5/v4-known-split.json", "w"), indent=2)
print(json.dumps(out, indent=1))
