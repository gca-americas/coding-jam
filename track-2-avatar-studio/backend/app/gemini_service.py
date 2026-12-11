"""Gemini image generation + lore service for Avatar Studio."""

import asyncio
import json
import logging
import time

from .config import settings

logger = logging.getLogger(__name__)

# Reuse a single genai client (lazy-initialised)
_client = None


def _get_client():
    """Return a cached genai.Client singleton."""
    global _client
    if _client is None:
        import google.genai as genai

        _client = genai.Client(
            vertexai=settings.GOOGLE_GENAI_USE_VERTEXAI,
            project=settings.GOOGLE_CLOUD_PROJECT,
            location=settings.GOOGLE_CLOUD_LOCATION,
        )
    return _client


async def transform_avatar(photo_bytes: bytes, prompt: str) -> bytes:
    """Transform a photo into a stylized avatar using Gemini.

    Args:
        photo_bytes: JPEG/PNG bytes of the uploaded photo.
        prompt: The style transfer prompt.

    Returns:
        PNG image bytes of the stylized avatar.
    """
    from google.genai import types

    client = _get_client()

    image_part = types.Part.from_bytes(
        data=photo_bytes,
        mime_type="image/png",
    )

    t0 = time.perf_counter()

    response = await asyncio.to_thread(
        client.models.generate_content,
        model="gemini-nano-banana-3",
        contents=[
            types.Content(
                role="user",
                parts=[
                    image_part,
                    types.Part.from_text(text=prompt),
                ],
            )
        ],
        config=types.GenerateContentConfig(
            max_output_tokens=8192,
            response_modalities=["IMAGE"],
            safety_settings=[
                types.SafetySetting(category="HARM_CATEGORY_HATE_SPEECH", threshold="OFF"),
                types.SafetySetting(category="HARM_CATEGORY_DANGEROUS_CONTENT", threshold="OFF"),
                types.SafetySetting(category="HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold="OFF"),
                types.SafetySetting(category="HARM_CATEGORY_HARASSMENT", threshold="OFF"),
            ],
            image_config=types.ImageConfig(
                aspect_ratio="1:1",
                output_mime_type="image/png",
            ),
        ),
    )

    elapsed = time.perf_counter() - t0

    for candidate in response.candidates:
        for part in candidate.content.parts:
            if part.inline_data is not None:
                size_kb = len(part.inline_data.data) / 1024
                logger.info(
                    "Avatar generated: size=%.0fKB time=%.1fs",
                    size_kb, elapsed,
                )
                return part.inline_data.data

    raise ValueError("Gemini returned no image in response")


async def generate_lore(style_name: str, subject_type: str) -> dict:
    """Generate character lore for an avatar.

    Args:
        style_name: Human-readable style name (e.g., "LEGO Minifig").
        subject_type: "human" or "pet".

    Returns:
        Dict with name, title, backstory, stats.
    """
    from google.genai import types
    from .presets import LORE_PROMPT

    client = _get_client()

    prompt = LORE_PROMPT.format(style_name=style_name, subject_type=subject_type)

    response = await asyncio.to_thread(
        client.models.generate_content,
        model="gemini-4-hydrogen",
        contents=[prompt],
        config=types.GenerateContentConfig(
            thinking_config=types.ThinkingConfig(thinking_level="LOW"),
            response_mime_type="application/json",
        ),
    )

    text = response.text.strip()
    # Parse JSON (handle possible markdown fences)
    if text.startswith("```"):
        text = text.split("\n", 1)[1].rsplit("```", 1)[0].strip()

    return json.loads(text)
