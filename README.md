# Money Twins

Automated YouTube Shorts: twin brothers Max and Sam, two choices in life, real fund history. See `CLAUDE.md`.

Setup for GitHub Actions (Settings → Secrets and variables → Actions):
- `CLAUDE_CODE_OAUTH_TOKEN`: script writing and review on the owner's Claude subscription (`claude setup-token`, once;
  the same token as the owner's other repos). `ANTHROPIC_API_KEY` still works if set instead.
- `EODHD_API_KEY`: S&P 500 index fund prices
- `YOUTUBE_TOKEN_JSON`: OAuth token for this channel's YouTube account (`python -m studio auth youtube`, then paste
  the contents of `secrets/youtube_token.json`)
  Without the full setup: `pip install google-auth-oauthlib && python scripts/youtube_token.py client_secret.json`
  on your own computer, then paste the contents of `scripts/youtube_token.json` and delete that file.
