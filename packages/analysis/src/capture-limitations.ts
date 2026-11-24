// What the evidence bundle does not contain. Sent to the model in the prompt,
// and read by the claim linter: a model repeating these limits ("no DOM
// snapshot was included") is stating what is missing, not a code cause.
export const CAPTURE_LIMITATIONS =
  'Viewport screenshots and recorded step results only; keyboard-profile steps also list each Tab stop\'s role and name. ' +
  'No DOM snapshot, full accessibility tree, axe results, console log or Playwright trace is included in this prototype.';
