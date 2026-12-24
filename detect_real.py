import argparse
import base64
import math
import os
import threading
import time
import cv2
import requests
from ultralytics import YOLO

# ==================== CONFIGURATION ====================
API_BASE = "http://127.0.0.1:8000"
SCAN_URL = f"{API_BASE}/api/edge/scan"
TELEMETRY_URL = f"{API_BASE}/api/edge/telemetry"

POTHOLE_MODEL_URL = "https://huggingface.co/peterhdd/pothole-detection-yolov8/resolve/main/best.pt"

# Real Hyderabad road fallback waypoints (Tank Bund -> Secretariat -> Khairatabad -> Banjara Hills)
FALLBACK_ROAD_ROUTE = [
    [17.4126, 78.4762],
    [17.4112, 78.4748],
    [17.4095, 78.4731],
    [17.4078, 78.4715],
    [17.4061, 78.4699],
    [17.4048, 78.4680],
    [17.4036, 78.4655],
    [17.4024, 78.4628],
    [17.4015, 78.4596],
    [17.4008, 78.4562],
    [17.4002, 78.4530],
    [17.3997, 78.4495],
]
# =======================================================


def fetch_road_snapped_route(start_lat=17.4126, start_lon=78.4762, end_lat=17.3997, end_lon=78.4495):
    """Fetch real street geometry from OSRM so the moving vehicle follows actual roads."""
    url = (
        f"https://router.project-osrm.org/route/v1/driving/"
        f"{start_lon},{start_lat};{end_lon},{end_lat}?overview=full&geometries=geojson"
    )
    try:
        res = requests.get(url, timeout=4)
        if res.status_code == 200:
            routes = res.json().get("routes", [])
            if routes:
                coords = [[c[1], c[0]] for c in routes[0]["geometry"]["coordinates"]]
                if len(coords) >= 2:
                    print(f"🛣️ Loaded real road route ({len(coords)} street points)")
                    return coords
    except Exception:
        pass
    print("🛣️ Using built-in Hyderabad street waypoints (offline fallback)")
    return FALLBACK_ROAD_ROUTE


def interpolate_along_route(route_pts, progress):
    """Interpolate (lat, lon, heading) smoothly along a multi-point road polyline."""
    if not route_pts:
        return 17.3900, 78.4917, 0.0
    if len(route_pts) == 1:
        return route_pts[0][0], route_pts[0][1], 0.0

    p = max(0.0, min(1.0, progress))
    total_segs = len(route_pts) - 1
    scaled = p * total_segs
    idx = min(int(scaled), total_segs - 1)
    local_t = scaled - idx

    lat1, lon1 = route_pts[idx]
    lat2, lon2 = route_pts[idx + 1]
    lat = round(lat1 + (lat2 - lat1) * local_t, 6)
    lon = round(lon1 + (lon2 - lon1) * local_t, 6)
    heading = round(math.degrees(math.atan2(lon2 - lon1, lat2 - lat1)), 1)
    return lat, lon, heading


def post_async(url, payload, log_prefix=""):
    """Send HTTP POST in a background thread so video playback never stutters."""
    def _send():
        try:
            res = requests.post(url, json=payload, timeout=3)
            if res.status_code == 200 and log_prefix:
                ticket = res.json().get("work_order_ticket")
                print(f"{log_prefix} -> Ticket: {ticket}")
        except Exception as e:
            if log_prefix:
                print(f"⚠️ Dispatch Error: {e}")

    threading.Thread(target=_send, daemon=True).start()


def load_pothole_model():
    local_weights = os.path.join(os.path.dirname(os.path.abspath(__file__)), "weights", "best.pt")
    print("🔄 Loading Pothole Detection model...")
    try:
        return YOLO(POTHOLE_MODEL_URL)
    except Exception:
        if os.path.exists(local_weights):
            print("📦 Loaded local weights/best.pt")
            return YOLO(local_weights)
        raise


def main():
    parser = argparse.ArgumentParser(description="Urban Pulse Edge AI - Pothole Detector")
    parser.add_argument("--video", default="road_sample.mp4", help="Video file path or '0' for webcam")
    parser.add_argument("--vehicle-id", default="BUS-101", help="Vehicle ID shown on map")
    parser.add_argument("--api-url", default=API_BASE, help="Backend API base URL (e.g. your Render URL)")
    args = parser.parse_args()

    api_base = args.api_url.rstrip("/")
    scan_url = f"{api_base}/api/edge/scan"
    telemetry_url = f"{api_base}/api/edge/telemetry"

    pothole_model = load_pothole_model()
    route_points = fetch_road_snapped_route()

    source = 0 if str(args.video) == "0" else args.video
    cap = cv2.VideoCapture(source)
    if not cap.isOpened():
        print(f"❌ Could not open video source: {args.video}")
        return

    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    frame_delay = int(1000 / fps)
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 300

    print(f"🚀 Pothole Edge AI Active on {args.vehicle_id}. Press 'q' to quit.")

    frame_count = 0
    last_telemetry_time = 0.0
    last_sent_time = 0.0

    while cap.isOpened():
        start_time = time.time()
        ret, frame = cap.read()
        if not ret:
            if source == 0:
                break
            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            continue

        frame_count += 1
        if frame_count % 2 != 0:
            continue

        h, w, _ = frame.shape
        if source == 0:
            progress = (frame_count % 400) / 400.0
        else:
            curr_frame = int(cap.get(cv2.CAP_PROP_POS_FRAMES))
            progress = curr_frame / max(1, total_frames)

        curr_lat, curr_lon, heading = interpolate_along_route(route_points, progress)

        # Stream live moving vehicle position every 0.5s
        now = time.time()
        if now - last_telemetry_time >= 0.5:
            last_telemetry_time = now
            post_async(telemetry_url, {
                "vehicle_id": args.vehicle_id,
                "vehicle_type": "BUS",
                "latitude": curr_lat,
                "longitude": curr_lon,
                "speed_kmh": 34.0,
                "heading": heading,
                "mode": "Pothole Edge AI",
                "route_points": route_points if frame_count <= 4 else None,
            })

        annotated_frame = frame.copy()
        results = pothole_model(frame, conf=0.35, verbose=False)

        for r in results:
            for box in r.boxes:
                x1, y1, x2, y2 = map(int, box.xyxy[0])
                conf = float(box.conf[0])
                color = (0, 200, 255)  # Amber/Gold

                if (now - last_sent_time) > 3.0:
                    cropped = frame[max(0, y1 - 12):min(h, y2 + 12), max(0, x1 - 12):min(w, x2 + 12)]
                    snapshot_b64 = ""
                    if cropped.size > 0:
                        _, buf = cv2.imencode(".jpg", cropped)
                        snapshot_b64 = base64.b64encode(buf).decode("utf-8")

                    last_sent_time = now
                    post_async(
                        scan_url,
                        {
                            "bus_id": args.vehicle_id,
                            "issue_type": "Pothole",
                            "confidence": round(conf, 2),
                            "latitude": curr_lat,
                            "longitude": curr_lon,
                            "snapshot_base64": snapshot_b64,
                        },
                        log_prefix=f"🚨 POTHOLE ({curr_lat}, {curr_lon})",
                    )

                cv2.rectangle(annotated_frame, (x1, y1), (x2, y2), color, 3)
                label_text = f"POTHOLE ({conf * 100:.0f}%)"
                cv2.rectangle(annotated_frame, (x1, max(0, y1 - 26)), (x1 + 190, max(26, y1)), color, -1)
                cv2.putText(annotated_frame, label_text, (x1 + 6, max(19, y1 - 7)),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.52, (255, 255, 255), 2)

        cv2.putText(annotated_frame, f"{args.vehicle_id} | GPS: {curr_lat}, {curr_lon}",
                    (12, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (56, 189, 248), 2)

        cv2.imshow(f"Urban Pulse Edge AI - {args.vehicle_id}", annotated_frame)
        elapsed = (time.time() - start_time) * 1000
        wait_time = max(1, int(frame_delay - elapsed))
        if cv2.waitKey(wait_time) & 0xFF == ord("q"):
            break

    cap.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
