from fastapi import APIRouter, HTTPException, BackgroundTasks
from pydantic import BaseModel
from datetime import datetime
from bson import ObjectId
from backend.config.db import get_db
import logging

logger = logging.getLogger("MediAI.MedicationRouter")
router = APIRouter(prefix="/api")

class RestockRequest(BaseModel):
    quantity: int

class DispenseRequest(BaseModel):
    status: str = "TAKEN"  # TAKEN or MISSED

class MedicationCreateRequest(BaseModel):
    name: str
    dosage: str
    compartment: int
    stock: int = 30
    active_ingredient: str = ""
    med_class: str = ""
    desc: str = ""

class ScheduleCreateRequest(BaseModel):
    patient_id: str
    medication_name: str
    dosage: str
    compartment: int
    scheduled_time: datetime
    status: str = "PENDING"

class CaregiverModel(BaseModel):
    name: str = ""
    relation: str = ""
    phone: str = ""
    email: str = ""

class RiskProfileModel(BaseModel):
    adherence_score: float = 82.5
    risk_level: str = "Medium"
    predicted_missed_doses: str = "No prediction available."

class PatientCreateRequest(BaseModel):
    patient_id: str
    name: str
    age: int = 0
    allergies: list = []
    diseases: list = []
    daily_routine_consistency: float = 0.8
    caregiver: CaregiverModel = CaregiverModel()
    risk_profile: RiskProfileModel = RiskProfileModel()

def get_db_safe_id(id_str: str):
    """Attempt to convert string to ObjectId, fallback to string."""
    try:
        return ObjectId(id_str)
    except Exception:
        return id_str

@router.get("/medications")
def get_medications():
    db = get_db()
    try:
        meds = list(db["medications"].find({}))
        for m in meds:
            m["_id"] = str(m["_id"])
        return meds
    except Exception as e:
        logger.error(f"Error fetching medications: {e}")
        raise HTTPException(status_code=500, detail="Database error")

@router.post("/medications")
def add_medication(req: MedicationCreateRequest):
    db = get_db()
    try:
        med = db["medications"].find_one({"name": req.name})
        if med:
            raise HTTPException(status_code=400, detail="Medication already exists")
        
        new_med = {
            "name": req.name,
            "dosage": req.dosage,
            "compartment": req.compartment,
            "stock": req.stock,
            "active_ingredient": req.active_ingredient,
            "class": req.med_class,
            "desc": req.desc
        }
        res = db["medications"].insert_one(new_med)
        new_med["_id"] = str(res["_id"] if isinstance(res, dict) else res.inserted_id)
        return new_med
    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        logger.error(f"Error adding medication: {e}")
        raise HTTPException(status_code=500, detail="Database error")

@router.post("/medications/{name}/restock")
def restock_medication(name: str, req: RestockRequest):
    db = get_db()
    try:
        med = db["medications"].find_one({"name": name})
        if not med:
            raise HTTPException(status_code=404, detail="Medication not found")
        
        new_stock = med.get("stock", 0) + req.quantity
        db["medications"].update_one({"name": name}, {"$set": {"stock": new_stock}})
        return {"status": "success", "medication": name, "new_stock": new_stock}
    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        logger.error(f"Error restocking: {e}")
        raise HTTPException(status_code=500, detail="Database error")

@router.get("/patients/{patient_id}")
def get_patient(patient_id: str):
    db = get_db()
    try:
        patient = db["patients"].find_one({"patient_id": patient_id})
        if not patient:
            raise HTTPException(status_code=404, detail="Patient not found")
        if "_id" in patient:
            patient["_id"] = str(patient["_id"])
        return patient
    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        logger.error(f"Error fetching patient: {e}")
        raise HTTPException(status_code=500, detail="Database error")

@router.get("/schedules/{patient_id}")
def get_schedules(patient_id: str):
    db = get_db()
    try:
        schedules = list(db["schedules"].find({"patient_id": patient_id}))
        # Sort schedules by time safely
        def safe_sort_key(s):
            val = s.get("scheduled_time")
            if isinstance(val, datetime):
                return val.isoformat()
            return str(val) if val else ""
        
        schedules.sort(key=safe_sort_key)
        
        for s in schedules:
            s["_id"] = str(s["_id"])
            if isinstance(s.get("scheduled_time"), datetime):
                s["scheduled_time"] = s["scheduled_time"].isoformat()
            if s.get("dispensed_at") and isinstance(s.get("dispensed_at"), datetime):
                s["dispensed_at"] = s["dispensed_at"].isoformat()
        return schedules
    except Exception as e:
        logger.error(f"Error fetching schedules: {e}")
        raise HTTPException(status_code=500, detail="Database error")

@router.post("/schedules")
def create_schedule(req: ScheduleCreateRequest):
    db = get_db()
    try:
        new_schedule = {
            "patient_id": req.patient_id,
            "medication_name": req.medication_name,
            "dosage": req.dosage,
            "compartment": req.compartment,
            "scheduled_time": req.scheduled_time,
            "status": req.status,
            "dispensed_at": None
        }
        res = db["schedules"].insert_one(new_schedule)
        new_schedule["_id"] = str(res["_id"] if isinstance(res, dict) else res.inserted_id)
        if isinstance(new_schedule["scheduled_time"], datetime):
            new_schedule["scheduled_time"] = new_schedule["scheduled_time"].isoformat()
        return new_schedule
    except Exception as e:
        logger.error(f"Error creating schedule: {e}")
        raise HTTPException(status_code=500, detail="Database error")

@router.post("/schedules/{schedule_id}/dispense")
def dispense_schedule(schedule_id: str, req: DispenseRequest, background_tasks: BackgroundTasks):
    db = get_db()
    try:
        sid = get_db_safe_id(schedule_id)
        schedule = db["schedules"].find_one({"_id": sid})
        if not schedule:
            # Fallback check for string ID if ObjectId was used
            schedule = db["schedules"].find_one({"_id": schedule_id})
            if not schedule:
                raise HTTPException(status_code=404, detail="Schedule event not found")
        
        med_name = schedule["medication_name"]
        patient_id = schedule["patient_id"]
        compartment = schedule["compartment"]
        
        # 1. Update Schedule Status
        now = datetime.now()
        db["schedules"].update_one(
            {"_id": schedule["_id"]},
            {"$set": {"status": req.status, "dispensed_at": now}}
        )
        
        # 2. If dispensed/taken, decrease stock of medicine
        if req.status == "TAKEN":
            med = db["medications"].find_one({"name": med_name})
            if med:
                new_stock = max(0, med.get("stock", 1) - 1)
                db["medications"].update_one({"name": med_name}, {"$set": {"stock": new_stock}})
        
        # 3. Create Dispense Log
        log_entry = {
            "patient_id": patient_id,
            "medication_name": med_name,
            "dosage": schedule["dosage"],
            "compartment": compartment,
            "status": "DISPENSED" if req.status == "TAKEN" else "MISSED",
            "timestamp": now,
            "verification_confidence": 1.0,
            "comments": "Logged manually from dashboard" if req.status == "TAKEN" else "Logged as missed"
        }
        db["dispense_logs"].insert_one(log_entry)
        
        # Notify IoT Websockets about the dispense event (broadcast)
        from backend.routers.iot import manager
        background_tasks.add_task(
            manager.broadcast_to_clients,
            {
                "event": "dispensed",
                "compartment": compartment,
                "medication": med_name,
                "status": req.status,
                "timestamp": now.isoformat()
            }
        )

        return {
            "status": "success",
            "message": f"Medication {med_name} marked as {req.status}",
            "compartment": compartment
        }
    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        logger.error(f"Error during dispensing: {e}")
        raise HTTPException(status_code=500, detail="Database error")

@router.get("/logs/{patient_id}")
def get_logs(patient_id: str):
    db = get_db()
    try:
        logs = list(db["dispense_logs"].find({"patient_id": patient_id}))
        logs.sort(key=lambda l: l.get("timestamp", datetime.now()), reverse=True)
        for l in logs:
            l["_id"] = str(l["_id"])
            if isinstance(l.get("timestamp"), datetime):
                l["timestamp"] = l["timestamp"].isoformat()
        return logs
    except Exception as e:
        logger.error(f"Error fetching logs: {e}")
        raise HTTPException(status_code=500, detail="Database error")

@router.get("/analytics/{patient_id}")
def get_analytics(patient_id: str):
    db = get_db()
    try:
        schedules = list(db["schedules"].find({"patient_id": patient_id}))
        
        taken = sum(1 for s in schedules if s.get("status") == "TAKEN")
        missed = sum(1 for s in schedules if s.get("status") == "MISSED")
        pending = sum(1 for s in schedules if s.get("status") == "PENDING")
        total = taken + missed
        
        compliance_rate = (taken / total * 100) if total > 0 else 100.0
        
        # Group by day for simple timeline compliance rate (last 7 days)
        # In a real app we'd group by date, here we generate structured mock charts
        daily_trends = [
            {"day": "Mon", "taken": 3, "missed": 0},
            {"day": "Tue", "taken": 2, "missed": 1},
            {"day": "Wed", "taken": 3, "missed": 0},
            {"day": "Thu", "taken": 3, "missed": 0},
            {"day": "Fri", "taken": 2, "missed": 1},
            {"day": "Sat", "taken": 3, "missed": 0},
            {"day": "Sun", "taken": taken, "missed": missed}
        ]

        return {
            "compliance_rate": round(compliance_rate, 1),
            "taken": taken,
            "missed": missed,
            "pending": pending,
            "total_scheduled": len(schedules),
            "daily_trends": daily_trends
        }
    except Exception as e:
        logger.error(f"Error calculating analytics: {e}")
        raise HTTPException(status_code=500, detail="Database error")
