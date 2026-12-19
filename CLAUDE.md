# Working notes for Claude

## Subagents: pick the model by the kind of work
- Grunt work (mechanical edits, renaming, running and re-running tests,
  screenshots, asset regeneration, straightforward wiring to a clear spec):
  use a smaller model (`haiku` or `sonnet`).
- Critical thinking (design and visual judgement, 3D choreography and
  framing, debugging, architecture, anything where taste or trade-offs
  matter): use the higher model.
- When unsure, split the task: think it through on the higher model, hand
  the mechanical part to the smaller one.
