"""Make the YouTube token for GitHub Actions on your own computer, without the rest of the project.

    pip install google-auth-oauthlib
    python youtube_token.py path/to/client_secret.json

A browser opens: log in with the Google account that owns the Money Twins channel, pick the channel and allow
access. The script writes youtube_token.json next to it. Paste that file's contents into the GitHub secret
YOUTUBE_TOKEN_JSON, then delete the file. Same scopes as studio/youtube.py.
"""
import sys
from pathlib import Path

from google_auth_oauthlib.flow import InstalledAppFlow

SCOPES = ["https://www.googleapis.com/auth/youtube.upload",
          "https://www.googleapis.com/auth/youtube.readonly"]

client = Path(sys.argv[1] if len(sys.argv) > 1 else "client_secret.json")
if not client.exists():
    sys.exit(f"Missing {client}. Download the Desktop OAuth client JSON from Google Cloud.")
creds = InstalledAppFlow.from_client_secrets_file(str(client), SCOPES).run_local_server(
    port=0, prompt="consent", access_type="offline")
out = Path(__file__).with_name("youtube_token.json")
out.write_text(creds.to_json())
print(f"Saved {out}. Paste its contents into the GitHub secret YOUTUBE_TOKEN_JSON, then delete the file.")
