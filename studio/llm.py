"""Claude access with two interchangeable backends.

- "api": the Anthropic Python SDK (needs ANTHROPIC_API_KEY or `ant auth login`).
  Use this for unattended runs (cron, GitHub Actions).
- "cli": headless Claude Code (`claude -p --json-schema`), which runs on a Claude
  subscription: on your own machine, and in GitHub Actions with the CLAUDE_CODE_OAUTH_TOKEN secret
  (made once with `claude setup-token`).
- "auto": api if credentials are configured, otherwise cli.

Both return a dict validated against the given JSON schema.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile


class LLMError(RuntimeError):
    pass


def clean_secret(value: str | None) -> str:
    """Strip whitespace, line breaks and quotes that often come along when a key is pasted into a secret."""
    return (value or "").strip().strip("\"'").strip()


def _api_available() -> bool:
    return bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN")
                or os.environ.get("ANTHROPIC_PROFILE"))


def resolve_backend(backend: str) -> str:
    if backend == "auto":
        if _api_available():
            return "api"
        if shutil.which("claude"):
            return "cli"
        raise LLMError("No Claude backend: set ANTHROPIC_API_KEY or install Claude Code")
    return backend


def structured(*, system: str, prompt: str, schema: dict, model: str, backend: str = "auto",
               effort: str = "medium", images: list | None = None) -> dict:
    """`images`: optional PNG/JPEG paths Claude should look at (e.g. contact sheets of a rendered video)."""
    backend = resolve_backend(backend)
    if backend == "api":
        return _via_api(system, prompt, schema, model, effort, images)
    if backend == "cli":
        return _via_cli(system, prompt, schema, model, effort, images)
    raise LLMError(f"Unknown backend {backend}")


def _via_api(system: str, prompt: str, schema: dict, model: str, effort: str, images: list | None = None) -> dict:
    import anthropic

    raw = os.environ.get("ANTHROPIC_API_KEY") or ""
    key = clean_secret(raw)
    found = re.search(r"sk-ant-[A-Za-z0-9_-]+", key)
    if found:
        key = found.group(0)  # drops a pasted "ANTHROPIC_API_KEY=" prefix or invisible characters around it
    elif key:
        # Describe the value without revealing it, so a bad secret can be diagnosed from the log.
        raise LLMError(
            "ANTHROPIC_API_KEY does not contain an Anthropic API key (one starts with 'sk-ant-api03-'). "
            f"The secret is {len(raw)} characters long, has {sum(not c.isascii() for c in raw)} non-ASCII "
            f"characters, {sum(c.isspace() for c in raw)} spaces/line breaks, and starts with "
            f"{'a letter' if key[:1].isalpha() else 'a digit' if key[:1].isdigit() else 'a symbol'}. "
            "Create a key at console.anthropic.com > API keys and paste only the key into the GitHub secret.")
    client = anthropic.Anthropic(api_key=key) if key else anthropic.Anthropic()
    kwargs = dict(
        model=model,
        max_tokens=16000,
        system=system,
        messages=[{"role": "user", "content": _content(prompt, images)}],
        output_config={"effort": effort, "format": {"type": "json_schema", "schema": schema}},
    )
    try:
        if model.startswith(("claude-opus-5", "claude-sonnet-5-5", "claude-fable")):
            # Server-side fallback: if a safety classifier declines, the API retries
            # on a suitable fallback model inside the same call.
            response = client.beta.messages.create(
                betas=["server-side-fallback-2026-07-01"], fallbacks="default", **kwargs)
        else:
            response = client.messages.create(**kwargs)
    except anthropic.RateLimitError as e:
        raise LLMError(f"Rate limited: {e}") from e
    except anthropic.APIStatusError as e:
        raise LLMError(f"API error {e.status_code}: {e.message}") from e
    except anthropic.APIConnectionError as e:
        raise LLMError(f"Connection error: {e}") from e

    if response.stop_reason == "refusal":
        raise LLMError(f"Claude declined: {getattr(response, 'stop_details', None)}")
    if response.stop_reason == "max_tokens":
        raise LLMError("Output hit max_tokens")
    text = next((b.text for b in response.content if b.type == "text"), None)
    if text is None:
        raise LLMError("No text block in response")
    return json.loads(text)


def _content(prompt: str, images: list | None):
    if not images:
        return prompt
    import base64
    from pathlib import Path
    blocks = []
    for img in images:
        data = base64.standard_b64encode(Path(img).read_bytes()).decode()
        kind = "image/jpeg" if str(img).lower().endswith((".jpg", ".jpeg")) else "image/png"
        blocks.append({"type": "image", "source": {"type": "base64", "media_type": kind, "data": data}})
    return [*blocks, {"type": "text", "text": prompt}]


_CLI_ALIASES = {"claude-opus-5-5": "opus", "claude-sonnet-5-5": "sonnet", "claude-haiku-5-5": "haiku"}


def _via_cli(system: str, prompt: str, schema: dict, model: str, effort: str = "medium", images: list | None = None) -> dict:
    extra: list[str] = []
    if images:  # the CLI looks at images through its Read tool, limited to their folder
        from pathlib import Path
        folders = sorted({str(Path(i).resolve().parent) for i in images})
        prompt = ("Read each of these image files with the Read tool before answering:\n"
                  + "\n".join(str(Path(i).resolve()) for i in images) + "\n\n" + prompt)
        extra = ["--allowedTools", "Read", *[a for f in folders for a in ("--add-dir", f)]]
    cmd = [
        "claude", "-p", prompt,
        "--output-format", "json",
        "--json-schema", json.dumps(schema),
        "--model", _CLI_ALIASES.get(model, model),
        "--system-prompt", system,
        "--tools", "Read" if images else "",
        *extra,
        "--strict-mcp-config",
        "--no-session-persistence",
        "--effort", effort,
    ]
    # run outside the repo, so its CLAUDE.md, skills and plugins are not loaded into the call
    with tempfile.TemporaryDirectory() as cwd:
        proc = subprocess.run(cmd, capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=1200, cwd=cwd)
    if proc.returncode != 0:
        raise LLMError(f"claude -p failed ({proc.returncode}): {proc.stderr[-800:] or proc.stdout[-800:]}")
    try:
        result = json.loads(proc.stdout)
    except json.JSONDecodeError as e:
        raise LLMError(f"Unparseable claude -p output: {proc.stdout[-500:]}") from e
    if result.get("is_error") or result.get("structured_output") is None:
        raise LLMError(f"claude -p returned no structured output: {str(result)[:800]}")
    return result["structured_output"]
