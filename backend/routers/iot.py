from fastapi import APIRouter, WebSocket, WebSocketDisconnect
import json
import logging

logger = logging.getLogger("MediAI.IoTRouter")
router = APIRouter(prefix="/ws")

class ConnectionManager:
    def __init__(self):
        # We track connections in a list
        self.active_connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        logger.info(f"New WebSocket client connected. Total clients: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
            logger.info(f"WebSocket client disconnected. Total clients: {len(self.active_connections)}")

    async def send_personal_message(self, message: dict, websocket: WebSocket):
        try:
            await websocket.send_json(message)
        except Exception as e:
            logger.error(f"Error sending message to individual client: {e}")

    async def broadcast_to_clients(self, message: dict):
        dead_connections = []
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception as e:
                logger.error(f"Error broadcasting message: {e}")
                dead_connections.append(connection)
        
        # Cleanup broken connections
        for dead in dead_connections:
            self.disconnect(dead)

# Instantiate the global WebSocket manager
manager = ConnectionManager()

@router.websocket("/device")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        # Send initial status check
        await websocket.send_json({"event": "sys_info", "message": "Connected to MediAI IoT Server"})
        
        while True:
            # Receive text data and decode as JSON
            data = await websocket.receive_text()
            try:
                msg = json.loads(data)
                logger.info(f"WebSocket received: {msg}")
                
                # Check message type
                event = msg.get("event")
                
                if event == "dispense_request":
                    # Dashboard requested to dispense a compartment
                    # Broadcast this command to all listening virtual/physical devices
                    await manager.broadcast_to_clients({
                        "event": "command_dispense",
                        "compartment": msg.get("compartment"),
                        "medication": msg.get("medication"),
                        "schedule_id": msg.get("schedule_id")
                    })
                    
                elif event == "device_status":
                    # Device broadcasted its current state (led, buzzer, stock)
                    # Broadcast it back to all dashboard clients to update the UI in real time
                    await manager.broadcast_to_clients({
                        "event": "device_status_sync",
                        "led": msg.get("led"),
                        "buzzer": msg.get("buzzer"),
                        "servo_angle": msg.get("servo_angle"),
                        "stock_count": msg.get("stock_count"),
                        "last_dispensed": msg.get("last_dispensed")
                    })
                
                elif event == "pill_taken_ack":
                    # Virtual/physical device button was pressed to confirm intake
                    # Broadcast to client to refresh lists
                    await manager.broadcast_to_clients({
                        "event": "pill_taken_confirmed",
                        "compartment": msg.get("compartment"),
                        "medication": msg.get("medication"),
                        "status": "TAKEN"
                    })
                else:
                    # Echo/broadcast general event
                    await manager.broadcast_to_clients(msg)
                    
            except json.JSONDecodeError:
                logger.warning(f"WebSocket received non-JSON message: {data}")
                await manager.broadcast_to_clients({"event": "raw_echo", "data": data})
                
    except WebSocketDisconnect:
        manager.disconnect(websocket)
        logger.info("WebSocket connection closed by user.")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        manager.disconnect(websocket)
