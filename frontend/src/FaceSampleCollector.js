import React, { useRef, useState } from "react";
import Webcam from "react-webcam";
import "./FaceSampleCollector.css";

export default function FaceSampleCollector() {
  const webcamRef = useRef(null);
  const [rollNo, setRollNo] = useState("");
  const [name, setName] = useState("");
  const [captured, setCaptured] = useState([]);
  const [saving, setSaving] = useState(false);
  const [facingMode, setFacingMode] = useState("user"); // 👈 Camera mode

  /** Convert base64 → Blob */
  const dataURLtoBlob = (dataURL) => {
    const [meta, base64] = dataURL.split(",");
    const mime = meta.match(/:(.*?);/)[1];
    const bytes = atob(base64);
    const arr = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
    return new Blob([arr], { type: mime });
  };

  /** Capture frame from webcam */
  const captureImage = () => {
    if (!webcamRef.current) return;
    const imageSrc = webcamRef.current.getScreenshot();
    if (!imageSrc) return;

    const sampleCount = captured.length + 1;
    const filename = `${rollNo}_${name}_${String(sampleCount).padStart(2, "0")}.jpg`;

    setCaptured((prev) => [...prev, { image: imageSrc, filename }]);
  };

  /** Upload captured samples to backend + trigger training */
  const saveSamples = async () => {
    if (!rollNo || !name) {
      alert("Please enter Roll No and Name first!");
      return;
    }

    setSaving(true);
    try {
      for (const sample of captured) {
        const blob = dataURLtoBlob(sample.image);
        const formData = new FormData();
        formData.append("file", blob, sample.filename);
        formData.append("rollNo", rollNo);
        formData.append("name", name);

        await fetch(`${process.env.REACT_APP_API_URL}/face/register`, {
          method: "POST",
          body: formData,
        });
      }

      alert("✅ Samples uploaded & student registered!");
      setCaptured([]);
    } catch (error) {
      console.error("Error while saving samples:", error);
      alert("❌ Failed to save samples.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="collector-container">
      <div className="collector-card">
        <h2>🎓 Face Sample Collector</h2>
        <p className="subtitle">Capture, align & enhance face samples</p>

        <div className="input-row">
          <input
            type="text"
            placeholder="Roll No"
            value={rollNo}
            onChange={(e) => setRollNo(e.target.value)}
          />
          <input
            type="text"
            placeholder="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        {/* ✅ Camera Selector */}
        <div className="input-row">
          <label>Camera: </label>
          <select value={facingMode} onChange={(e) => setFacingMode(e.target.value)}>
            <option value="user">Front</option>
            <option value="environment">Rear</option>
          </select>
        </div>

        <div className="webcam-wrapper">
          <Webcam
            ref={webcamRef}
            audio={false}
            screenshotFormat="image/jpeg"
            width={420}
            height={300}
            videoConstraints={{ facingMode }}
          />
        </div>

        <div className="button-row">
          <button onClick={captureImage}>📸 Capture</button>
          <button onClick={saveSamples} disabled={captured.length === 0 || saving}>
            {saving ? "⏳ Saving..." : "💾 Save & Register"}
          </button>
        </div>

        {captured.length > 0 && (
          <div className="preview-grid">
            {captured.map((sample, idx) => (
              <div key={idx} className="preview-item">
                <img src={sample.image} alt={`sample-${idx}`} />
                <span>{sample.filename}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
