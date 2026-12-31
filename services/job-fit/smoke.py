import asyncio
import os
import secrets
os.environ["MOCKLITH_FIT_TOKEN"] = secrets.token_hex(32)
from api import Batch, score, token, HTTPException


async def check():
    batch = Batch(profile="Backend engineer Python SQL", jobs=[
        "Python developer building APIs in Django", "Brand marketing and social media manager"])
    try:
        await score(batch, "Bearer invalid")
        raise AssertionError("missing auth")
    except HTTPException as error:
        assert error.status_code == 401
    scores = (await score(batch, "Bearer " + token))["scores"]
    print(scores)
    assert scores[0] > scores[1]


asyncio.run(check())
