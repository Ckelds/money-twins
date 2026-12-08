"""YouTube upload through the official YouTube Data API v3.

Setup (once):
1. Google Cloud console: create a project, enable "YouTube Data API v3".
2. OAuth consent screen (External, add yourself as test user), then create an
   OAuth client ID of type "Desktop app". Download it as secrets/client_secret.json.
3. Run `python -m studio auth youtube` on your own computer (opens a browser).
   This writes secrets/youtube_token.json, which contains a refresh token.

Notes:
- videos.insert costs 1,600 quota units by Google's quota calculator (default
  10,000/day), so about 6 uploads per project per day. Check your console.
- Until your API project passes Google's compliance audit, every upload from it
  is locked to private. That is fine here: private uploads are the review queue.
"""
from __future__ import annotations

import json
import os
from pathlib import Path

from .config import SECRETS_DIR

SCOPES = ["https://www.googleapis.com/auth/youtube.upload",
          "https://www.googleapis.com/auth/youtube.readonly"]
TOKEN = SECRETS_DIR / "youtube_token.json"
CLIENT = SECRETS_DIR / "client_secret.json"


def authorize() -> None:
    from google_auth_oauthlib.flow import InstalledAppFlow

    if not CLIENT.exists():
        raise SystemExit(f"Missing {CLIENT}. Download the Desktop OAuth client JSON from Google Cloud.")
    flow = InstalledAppFlow.from_client_secrets_file(str(CLIENT), SCOPES)
    creds = flow.run_local_server(port=0, prompt="consent", access_type="offline")
    TOKEN.parent.mkdir(parents=True, exist_ok=True)
    TOKEN.write_text(creds.to_json())
    print(f"Saved {TOKEN}. For GitHub Actions, store its contents as the YOUTUBE_TOKEN_JSON secret.")


def _credentials():
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials

    raw = os.environ.get("YOUTUBE_TOKEN_JSON")
    if raw:
        creds = Credentials.from_authorized_user_info(json.loads(raw), SCOPES)
    elif TOKEN.exists():
        creds = Credentials.from_authorized_user_file(str(TOKEN), SCOPES)
    else:
        raise SystemExit("No YouTube credentials. Run `python -m studio auth youtube` first.")
    if not creds.valid:
        creds.refresh(Request())
    return creds


def _service():
    from googleapiclient.discovery import build

    return build("youtube", "v3", credentials=_credentials(), cache_discovery=False)


def upload(video: Path, metadata: dict, yt_cfg: dict, privacy: str = "private",
           publish_at: str | None = None) -> str:
    from googleapiclient.http import MediaFileUpload

    status = {
        "privacyStatus": "private" if publish_at else privacy,
        "selfDeclaredMadeForKids": yt_cfg.get("made_for_kids", False),
        # Disclose synthetic media (AI voice). YouTube says the label alone does not
        # affect reach or monetization.
        "containsSyntheticMedia": yt_cfg.get("contains_synthetic_media", True),
    }
    if publish_at:
        status["publishAt"] = publish_at  # RFC3339, video must be private until then
    body = {
        "snippet": {
            "title": metadata["title"],
            "description": metadata["description"],
            "tags": metadata.get("tags", []),
            "categoryId": yt_cfg.get("category_id", "25"),
            "defaultLanguage": yt_cfg.get("default_language", "en"),
            "defaultAudioLanguage": yt_cfg.get("default_language", "en"),
        },
        "status": status,
    }
    request = _service().videos().insert(
        part="snippet,status", body=body,
        media_body=MediaFileUpload(str(video), mimetype="video/mp4", chunksize=8 * 1024 * 1024, resumable=True),
    )
    response = None
    while response is None:
        progress, response = request.next_chunk()
        if progress:
            print(f"  uploaded {int(progress.progress() * 100)}%")
    return response["id"]


def set_thumbnail(video_id: str, image: Path) -> None:
    """Custom thumbnail (the channel must be phone-verified, or YouTube refuses it)."""
    from googleapiclient.http import MediaFileUpload

    _service().thumbnails().set(videoId=video_id, media_body=MediaFileUpload(str(image), mimetype="image/png")).execute()


def set_visibility(video_id: str, privacy: str = "public", publish_at: str | None = None, yt_cfg: dict | None = None) -> None:
    yt = _service()
    current = yt.videos().list(part="status", id=video_id).execute()["items"][0]["status"]
    # videos.list never returns containsSyntheticMedia, and videos.update writes the whole status back: set the AI
    # disclosure again here, or every publish would silently remove it
    current["containsSyntheticMedia"] = (yt_cfg or {}).get("contains_synthetic_media", True)
    current["privacyStatus"] = "private" if publish_at else privacy
    if publish_at:
        current["publishAt"] = publish_at
    yt.videos().update(part="status", body={"id": video_id, "status": current}).execute()
