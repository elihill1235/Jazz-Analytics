# model/

The matchup model's code: the "formulas" that turn stats into a projected Jazz margin.

- `matchup.py`: the model itself, one function per component.
- `preview.py`: runs the model for a game and prints a readable breakdown. Run it with `python3 model/preview.py`.

The numbers the model uses (weights, home court, rest) live in `config/model_weights.yaml`. Per-game inputs (Vegas spread, injuries) go in `config/game_inputs.yaml`. You can change both without touching this code.
