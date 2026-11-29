# 0014: Device simulators, watching the test, and how far to trust a result

Date: 2026-11-29 · Status: built on `feat/demo-scenarios` at the owner's request

1. **Simulated phone and laptop frames** around every screen, before and after. They are drawings around real screenshots or the live prototype; the screen's own pixels are never changed, and the label still says it isn't a real phone.
2. **The problem is marked on the screen.** The runner records where each control was (`targetBox`, optional, for drawing only; it isn't evidence, isn't in the model's input, and decides nothing). A control that can't be seen gets a dashed mark at the *other* version's recorded position, labelled as such. With no recorded position nothing is drawn.
3. **Watching the test.** `run.live` (optional) points at the latest real screenshot. It is written without waiting, so showing progress doesn't slow the browser. Versions that finish between two polls show their last real screen.
4. **Who does what is stated.** The browser tests, fixed rules compare, the AI explains, a checker reads the AI's answer rule by rule, the person decides. The UI never says the AI tested anything.
5. **How far to trust this** shows, for that kind of check only, the published detection counts and the AI's accepted-and-right tries. It says when the release was itself in the evaluated set, that we built the apps and planted the problems, and that AI numbers were measured before the checker fix. Checks with no evaluation say so. It is a track record, not a confidence score for this result.
