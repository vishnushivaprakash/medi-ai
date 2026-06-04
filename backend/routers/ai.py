from fastapi import APIRouter, File, UploadFile, Form, HTTPException
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timedelta
from backend.services.adherence_service import adherence_predictor
from backend.services.vision_service import pill_vision_service
from backend.services.ai_service import ai_service
from backend.services.graph_service import kg
from backend.config.db import get_db
import logging

logger = logging.getLogger("MediAI.AIRouter")
router = APIRouter(prefix="/api/ai")

class AdherenceRequest(BaseModel):
    age: int
    num_medications: int
    historical_adherence: float
    missed_doses_last_month: int
    intake_time_of_day: int  # 0=Morning, 1=Afternoon, 2=Evening, 3=Night
    daily_routine_index: float

class ChatTurn(BaseModel):
    role: str  # user or assistant
    content: str

class ChatRequest(BaseModel):
    query: str
    history: List[ChatTurn]
    patient_id: Optional[str] = "P001"

class VoiceRequest(BaseModel):
    command: str
    patient_id: Optional[str] = "P001"

@router.post("/predict-adherence")
def predict_adherence(req: AdherenceRequest):
    try:
        prediction = adherence_predictor.predict(
            age=req.age,
            num_medications=req.num_medications,
            historical_adherence=req.historical_adherence,
            missed_doses_last_month=req.missed_doses_last_month,
            intake_time_of_day=req.intake_time_of_day,
            daily_routine_index=req.daily_routine_index
        )
        return prediction
    except Exception as e:
        logger.error(f"Error predicting adherence: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/pill-scanner")
async def scan_pill(image: UploadFile = File(...), expected_medication: Optional[str] = Form(None)):
    try:
        image_bytes = await image.read()
        logger.info(f"Received pill scan upload: {image.filename}, {len(image_bytes)} bytes. Expected: {expected_medication}")
        
        result = pill_vision_service.identify_pill(image_bytes, expected_medication)
        return result
    except Exception as e:
        logger.error(f"Error scanning pill: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/chat")
def chat_with_assistant(req: ChatRequest):
    try:
        # Convert history format
        history_list = [{"role": turn.role, "content": turn.content} for turn in req.history]
        
        response = ai_service.get_chat_response(
            query=req.query,
            history=history_list,
            patient_id=req.patient_id
        )
        return response
    except Exception as e:
        logger.error(f"Error in chat endpoint: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/graph-data")
def get_graph_data():
    try:
        return kg.get_full_graph_data()
    except Exception as e:
        logger.error(f"Error fetching graph data: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/voice")
def process_voice_command(req: VoiceRequest):
    """Processes spoken text commands, queries the database/knowledge graph, and returns TTS friendly text."""
    cmd = req.command.lower().strip()
    db = get_db()
    patient_id = req.patient_id
    
    response_text = ""
    action = None
    data = {}

    try:
        # 1. Command: "Did I take my medicine today?" or similar
        if "did i take" in cmd or "take my medicine today" in cmd:
            today_start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
            taken_schedules = list(db["schedules"].find({
                "patient_id": patient_id,
                "status": "TAKEN",
                "scheduled_time": {"$gte": today_start}
            }))
            
            if taken_schedules:
                med_names = [s["medication_name"] for s in taken_schedules]
                response_text = f"Yes, you have successfully taken the following medications today: {', '.join(set(med_names))}."
            else:
                response_text = "No, you haven't taken any medications today yet. Please check your schedule dashboard."

        # 2. Command: "When is my next dose?" or "next dose"
        elif "next dose" in cmd or "when is my next" in cmd:
            now = datetime.now()
            next_schedule = db["schedules"].find_one({
                "patient_id": patient_id,
                "status": "PENDING",
                "scheduled_time": {"$gte": now}
            })
            if next_schedule:
                time_str = next_schedule["scheduled_time"].strftime("%I:%M %p")
                response_text = f"Your next medication is {next_schedule['medication_name']} {next_schedule['dosage']} scheduled at {time_str} in compartment {next_schedule['compartment']}."
                data = {
                    "schedule_id": str(next_schedule["_id"]),
                    "medication_name": next_schedule["medication_name"],
                    "compartment": next_schedule["compartment"]
                }
                action = "highlight_schedule"
            else:
                response_text = "You do not have any pending doses scheduled for the remainder of today."

        # 3. Command: "Show my missed doses"
        elif "missed doses" in cmd or "missed medicine" in cmd:
            missed_schedules = list(db["schedules"].find({
                "patient_id": patient_id,
                "status": "MISSED"
            }))
            if missed_schedules:
                med_names = [s["medication_name"] for s in missed_schedules]
                response_text = f"You have missed {len(missed_schedules)} doses recently: {', '.join(set(med_names))}. Please notify your caregiver."
            else:
                response_text = "Excellent news! You have not missed any doses in your current schedule."

        # 4. Command: "What is [Medication] used for?" or "What is [Medication]?"
        elif "what is" in cmd or "used for" in cmd:
            # Detect medication name in command
            found_med = None
            for node in kg.G.nodes:
                if kg.G.nodes[node].get("type") == "Medication":
                    if node.lower() in cmd:
                        found_med = node
                        break
            
            if found_med:
                med_info = kg.get_medication_info(found_med)
                response_text = f"{found_med} is a {med_info['class']} medication. It is primarily used to treat {', '.join(med_info['treats'])}."
            else:
                response_text = "I could not identify the medication name in your command. Please ask about Metformin, Aspirin, Lisinopril, or Ibuprofen."

        # 5. Default: Pass to the conversational AI Chatbot
        else:
            # Fetch a response from the general chatbot service
            history = [{"role": "user", "content": req.command}]
            chat_res = ai_service.get_chat_response(req.command, history, patient_id)
            response_text = chat_res["response"]
            if chat_res.get("warnings"):
                response_text = "Warning alert! " + response_text
                
        return {
            "response": response_text,
            "action": action,
            "data": data
        }
    except Exception as e:
        logger.error(f"Error in voice endpoint: {e}")
        raise HTTPException(status_code=500, detail=str(e))
