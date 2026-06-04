import os
import sys

# Ensure the root project directory is in the Python path
# so that 'from backend...' imports work even when this script is run directly.
root_path = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if root_path not in sys.path:
    sys.path.insert(0, root_path)

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.config.db import init_mongodb
from backend.routers import medication, ai, iot
import logging

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("MediAI.Main")

app = FastAPI(
    title="MediAI Backend API",
    description="IoT Pill Dispenser and Predictive Healthcare Platform API Server",
    version="1.0.0"
)

# Allow CORS for React frontend (development and production)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Startup event handler
@app.on_event("startup")
def startup_event():
    logger.info("Initializing MediAI services...")
    # Initialize MongoDB (or fallback mock database)
    try:
        init_mongodb()
    except Exception as e:
        logger.error(f"Failed database initialization: {e}")
    
    # Initialize Adherence Predictor (automatically trains model if not cached)
    try:
        from backend.services.adherence_service import adherence_predictor
        logger.info("Adherence model loading verified.")
    except Exception as e:
        logger.error(f"Failed adherence model initialization: {e}")
        
    logger.info("MediAI Server startup routines completed.")

# Mount routers
app.include_router(medication.router)
app.include_router(ai.router)
app.include_router(iot.router)

@app.get("/")
def read_root():
    return {
        "status": "healthy",
        "service": "MediAI API Server",
        "timestamp": datetime.datetime.now().isoformat() if "datetime" in globals() else "2026-06-02T18:00:00"
    }

# Ensure datetime is imported for root endpoint
import datetime

if __name__ == "__main__":
    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", 8000))
    logger.info(f"Running MediAI Server at http://{host}:{port}")
    uvicorn.run("backend.main:app", host=host, port=port, reload=True)
