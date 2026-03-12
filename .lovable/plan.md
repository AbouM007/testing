

## Cost Analysis and Reduction Plan

### Current Cost Breakdown (per LP)
- **1 text call** → `gemini-2.5-flash` → ~$0.001 (negligible)
- **10 image calls** → `gemini-3-pro-image-preview` → ~$0.03–0.08 each = **$0.30–$0.80 total**
- Each failed attempt with retry doubles cost for that block

### Strategies to Reduce Cost

**Strategy 1: Switch image model to `gemini-3.1-flash-image-preview`**
This is the "Nano Banana 2" model — described as "fast image generation with pro-level quality." It should be significantly cheaper and faster than the pro model while maintaining good quality.

**Strategy 2: Reduce block count for "simple" LP type**
The "simple" type doesn't need 10 blocks. We can cut it to 6–7 blocks (drop redundant ones like separate trust badges when shipping already covers trust).

**Strategy 3: Add cost tracking**
Create a `generation_costs` table to log each API call's model, token usage, and block index per project. This gives you exact per-LP cost visibility in the admin panel.

### Estimated savings
- Model switch alone: likely **40–60% reduction** → ~$0.12–$0.35 per LP
- Reducing simple LP to 7 blocks: additional ~30% savings for that type

### Implementation Plan

1. **Create `generation_costs` database table** — columns: `id`, `project_id`, `model`, `block_index`, `input_tokens`, `output_tokens`, `created_at`
2. **Update edge function** — switch model to `gemini-3.1-flash-image-preview`, log usage metadata after each call, trim simple LP to 7 blocks
3. **Add cost summary to admin projects view** — show per-project generation cost

### Trade-off
The flash-image model is newer and slightly less proven than pro. I recommend generating one test LP with the new model to compare quality before fully committing. We can also make the model configurable via `app_settings` so you can switch back easily.

