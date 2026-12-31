"""Run the local API inside a packaged copy of Mocklith."""
import os

import uvicorn
from app.main import app

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=int(os.environ["MOCKLITH_API_PORT"]),
                loop="asyncio", http="h11", ws="none", log_config=None)
