from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter(tags=["websocket"])


@router.websocket("/ws/training")
async def training_stream(websocket: WebSocket) -> None:
    await websocket.accept()
    await websocket.send_json(
        {
            "type": "status",
            "module_ready": False,
            "message": "Federated training WebSocket channel connected (Module 3 stream pending).",
        }
    )
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        return
