# Frozen evaluation cases

Each folder under a set is one real finding's evidence, frozen by `pnpm eval:freeze`: the run manifest, the screenshots its evidence bundle sends to the model (hash-checked on load), and `case.json`. No expected answer is stored here; gold labels stay in `eval/ground-truth/`, read only by the scorer.

| Set | Cases | Source | Split |
|---|---|---|---|
| `dev-v2` | dev-v1's four cases + cand-06 pointer_cancel (`submit`) | dev-v1's runs + `run_mwuqdry1_77a871` (2026-11-24, model calls off) | Development |
| `dev-v1` | cand-02 standard, cand-03 reflow320, cand-04 keyboard, cand-05 keyboard (all at `submit`) | Runs made 2026-11-24 with model calls off (`run_mwuow3qb_0d70ab`, `run_mwuowbh1_87f01c`, `run_mwuowjzk_7e6793`, `run_mwuowmei_0cad47`) | Development (decision 0008: cand-05 is not held-out) |

Never rewrite a frozen set; freeze a new one. Live calls on a set: `pnpm eval:run --mode live --set eval/cases/<set> --repeats 3` prints the plan, and `--yes` runs it (Abhinav approves each batch).
