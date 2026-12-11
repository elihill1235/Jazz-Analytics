Data files the pipeline saves for the website (refresh with: python3 pipeline/run_all.py).

- teams.json: all 30 teams, season + last 10 games
- players.json: Jazz players this season, incl. on/off
- player_careers.json: career history, current Jazz players
- lineups.json: every 5-man Jazz lineup
- schedule.json: full regular-season schedule, all teams

Each file has a "meta" header (when it was pulled, which season) and a "data" list of rows.
