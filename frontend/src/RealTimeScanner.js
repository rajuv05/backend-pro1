import React, { useRef, useState, useEffect, useCallback } from "react";
import Webcam from "react-webcam";
import axios from "axios";
import "./RealTimeScanner.css";

export default function RealTimeScanner() {
  const webcamRef = useRef(null);
  const canvasRef = useRef(null);

  const [message, setMessage] = useState("Waiting for scan...");
  const [faces, setFaces] = useState([]);
  const [glowType, setGlowType] = useState(""); // "", "success", "fail"
  const [isScanning, setIsScanning] = useState(true);
  const [selectedLecture, setSelectedLecture] = useState("None");
  const [facingMode, setFacingMode] = useState("user"); // front/back camera

  // 🔍 Zoom states
  const [zoom, setZoom] = useState(1);
  const [maxZoom, setMaxZoom] = useState(1);

  /** Convert screenshot to Blob */
  const dataURLtoBlob = (dataURL) => {
    const [meta, base64] = dataURL.split(",");
    const mime = meta.match(/:(.*?);/)[1];
    const bytes = atob(base64);
    const arr = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
    return new Blob([arr], { type: mime });
  };

  /** Glow helper */
  const triggerGlow = (type) => {
    setGlowType(type);
    setTimeout(() => setGlowType(""), 1200);
  };

  /** Attendance API */
  const markAttendance = async (identity, rollNo, lecture) => {
    try {
      await axios.post(
        "http://localhost:8080/face/recognize",
        null,
        { params: { name: identity, rollNo, lecture } }
      );
      setMessage(`✅ Marked ${identity} (${lecture})`);
      triggerGlow("success");
    } catch (err) {
      console.error("Attendance error:", err);
      setMessage("❌ Attendance failed");
      triggerGlow("fail");
    }
  };

  /** Frame → backend */
  const captureAndSend = useCallback(async () => {
    if (!webcamRef.current) return;
    if (selectedLecture === "None") {
      setMessage("⚠️ Select a lecture to start scanning");
      return;
    }

    const imageSrc = webcamRef.current.getScreenshot();
    if (!imageSrc) return;

    const blob = dataURLtoBlob(imageSrc);
    const formData = new FormData();
    formData.append("file", blob, "frame.jpg");
    formData.append("lecture", selectedLecture);

    try {
      const { data } = await axios.post(
        "http://localhost:8080/face/recognize",
                formData,

        { headers: { "Content-Type": "multipart/form-data" } }
      );

      const msg = data.message || "❌ No response";
      setMessage(msg);
      setFaces(data.faces || []);

      if (data.faces?.length > 0) {
        data.faces.forEach((f) => {
          if (f.identity !== "Unknown" && f.rollNo) {
            markAttendance(f.identity, f.rollNo, selectedLecture);
          }
        });
      }

      if (msg.toLowerCase().includes("marked") || msg.includes("✅")) {
        triggerGlow("success");
      } else if (
        msg.toLowerCase().includes("unknown") ||
        msg.toLowerCase().includes("no recog") ||
        msg.includes("❌")
      ) {
        triggerGlow("fail");
      }
    } catch (err) {
      console.error("🚨 Backend error:", err);
      setMessage("⚠️ Backend error");
      triggerGlow("fail");
    }
  }, [selectedLecture]);

  /** Faster scanning loop */
  useEffect(() => {
    let interval;
    if (isScanning && selectedLecture !== "None") {
      interval = setInterval(() => captureAndSend(), 1000);
    }
    return () => clearInterval(interval);
  }, [captureAndSend, isScanning, selectedLecture]);

  /** Draw faces */
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    faces.forEach((f) => {
      const pad = 4;
      ctx.beginPath();
      ctx.lineWidth = 3;
      ctx.strokeStyle = f.identity !== "Unknown" ? "#00ff88" : "#ff0044";
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 8;
      ctx.rect(f.x + pad, f.y + pad, f.width - pad * 2, f.height - pad * 2);
      ctx.stroke();

      ctx.shadowBlur = 0;
      const gradient = ctx.createLinearGradient(0, 0, 160, 0);
      gradient.addColorStop(0, "#ffffff");
      gradient.addColorStop(1, "#00aaff");
      ctx.fillStyle = gradient;
      ctx.font = "16px Poppins, sans-serif";
      ctx.fillText(
        f.identity !== "Unknown"
          ? `${f.identity} (${Number(f.confidence ?? f.distance ?? 0).toFixed(
              1
            )})`
          : "Unknown",
        f.x + pad,
        f.y - 6
      );
    });
  }, [faces]);

  /** Handle zoom slider change */
  const handleZoomChange = async (e) => {
    const newZoom = parseFloat(e.target.value);
    setZoom(newZoom);

    const video = webcamRef.current?.video;
    if (video) {
      const [track] = video.srcObject.getVideoTracks();
      try {
        await track.applyConstraints({ advanced: [{ zoom: newZoom }] });
      } catch (err) {
        console.warn("Zoom not supported:", err);
      }
    }
  };

  /** Get camera zoom capabilities whenever camera changes */
  useEffect(() => {
    const checkZoomSupport = async () => {
      if (facingMode !== "environment") {
        setMaxZoom(1);
        setZoom(1);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { exact: "environment" } },
        });
        const track = stream.getVideoTracks()[0];
        const capabilities = track.getCapabilities();
        if (capabilities.zoom) {
          setMaxZoom(capabilities.zoom.max);
          setZoom(capabilities.zoom.min || 1);
        } else {
          setMaxZoom(1);
          setZoom(1);
        }
        track.stop();
      } catch (err) {
        console.warn("Zoom capability check failed:", err);
        setMaxZoom(1);
      }
    };

    checkZoomSupport();
  }, [facingMode]);

  return (
    <div className="scanner-container">
      <div className="scanner-card">
        <h2>👁️ Real-Time Scanner</h2>
        <p className="subtitle">Fast face recognition & attendance</p>
        <p className="scan-message">{message}</p>

        {/* Lecture Selector */}
        <div className="lecture-select">
          <label>Select Lecture:</label>
          <select
            value={selectedLecture}
            onChange={(e) => setSelectedLecture(e.target.value)}
          >
            <option value="None">-- Select Lecture --</option>
            <option value="MCE">MCE</option>
            <option value="DSGT">DSGT</option>
            <option value="COA">COA</option>
            <option value="AOA">AOA</option>
            <option value="OE">OE</option>
            <option value="ED">ED</option>
            <option value="ESE">ESE</option>
          </select>
        </div>

        {/* Camera Selector */}
        <div className="camera-toggle">
          <label>Camera:</label>
          <select
            value={facingMode}
            onChange={(e) => setFacingMode(e.target.value)}
          >
            <option value="user">Front Camera</option>
            <option value="environment">Rear Camera</option>
          </select>
        </div>

        {/* Webcam & Overlay */}
        <div
          className={`webcam-wrapper ${
            glowType === "success"
              ? "success-glow"
              : glowType === "fail"
              ? "fail-glow"
              : ""
          }`}
        >
          <Webcam
            audio={false}
            ref={webcamRef}
            screenshotFormat="image/jpeg"
            width={640}
            height={480}
            videoConstraints={{ facingMode }}
          />
          <canvas ref={canvasRef} width={640} height={480} className="overlay" />
        </div>

        {/* ✅ Zoom Slider only if rear cam & zoom supported */}
        {facingMode === "environment" && maxZoom > 1 && (
          <div className="zoom-control">
            <label>Zoom:</label>
            <input
              type="range"
              min="1"
              max={maxZoom}
              step="0.1"
              value={zoom}
              onChange={handleZoomChange}
              style={{ width: "80%", marginTop: "10px" }}
            />
          </div>
        )}

        {faces.length > 0 && (
          <div className="faces-list">
            {faces.map((f, i) => (
              <div key={i} className="face-card">
                <strong>
                  #{i + 1}: {f.identity}{" "}
                  {f.confidence && `(${Number(f.confidence).toFixed(1)})`}
                </strong>
              </div>
            ))}
          </div>
        )}

        <button
          className="toggle-scan-btn"
          onClick={() => setIsScanning((s) => !s)}
        >
          {isScanning ? "⏸ Pause" : "▶️ Resume"}
        </button>
      </div>
    </div>
  );
}
