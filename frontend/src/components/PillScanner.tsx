import React, { useState } from "react";
import { api } from "../utils/api";
import type { PillScannerResponse } from "../utils/api";
import { Camera, CheckCircle, AlertTriangle, RefreshCw } from "lucide-react";


interface PillScannerProps {
  onVerificationSuccess?: (medication: string) => void;
}

export const PillScanner: React.FC<PillScannerProps> = ({ onVerificationSuccess }) => {
  const [selectedMedication, setSelectedMedication] = useState("Metformin");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [scanResult, setScanResult] = useState<PillScannerResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const medsToSelect = ["Metformin", "Aspirin", "Lisinopril", "Amoxicillin", "Ibuprofen"];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setScanResult(null);
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setError(null);
    setScanResult(null);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith("image/")) {
        setSelectedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
      } else {
        setError("Only image files are supported.");
      }
    }
  };

  const handleScan = async () => {
    if (!selectedFile) {
      setError("Please select or upload a pill image first.");
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const data = await api.scanPill(selectedFile, selectedMedication);
      setScanResult(data);
      
      if (data.verified && onVerificationSuccess) {
        onVerificationSuccess(selectedMedication);
      }
    } catch (e: any) {
      console.error("Scanning error", e);
      setError("Failed to analyze image. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const resetScanner = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setScanResult(null);
    setError(null);
  };

  return (
    <div className="glass-card p-6 border-brand-500/10 flex flex-col justify-between min-h-[400px]">
      
      <div>
        <h3 className="font-bold text-lg text-slate-800 dark:text-slate-200">AI Pill Identification & Scan</h3>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
          Verify medication before dispensing. Place the pill on a flat surface in good lighting.
        </p>
      </div>

      {/* Inputs selection */}
      <div className="my-4 flex flex-col gap-3">
        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
          Medication to Verify
        </label>
        <div className="flex flex-wrap gap-2">
          {medsToSelect.map((med) => (
            <button
              key={med}
              onClick={() => {
                setSelectedMedication(med);
                setScanResult(null);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                selectedMedication === med
                  ? "bg-brand-500 border-brand-400 text-white shadow-sm"
                  : "bg-slate-100/50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
              }`}
            >
              {med}
            </button>
          ))}
        </div>
      </div>

      {/* Drag & Drop File upload / Camera Zone */}
      {!previewUrl ? (
        <div 
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 flex flex-col items-center justify-center text-center cursor-pointer hover:border-brand-500 dark:hover:border-brand-400 transition-colors bg-slate-50/50 dark:bg-slate-900/30"
          onClick={() => document.getElementById("pill-upload-input")?.click()}
        >
          <input 
            type="file" 
            id="pill-upload-input" 
            className="hidden" 
            accept="image/*" 
            onChange={handleFileChange}
          />
          <Camera className="w-10 h-10 text-slate-400 mb-3 animate-pulse" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Drag pill image here or click to snap photo
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Supports JPEG, PNG (Max 5MB)
          </p>
        </div>
      ) : (
        <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-black flex items-center justify-center h-48">
          <img 
            src={previewUrl} 
            alt="Pill scan preview" 
            className="object-contain h-full w-full"
          />
          <button 
            onClick={resetScanner}
            className="absolute top-2 right-2 bg-slate-900/70 hover:bg-slate-900 text-white rounded-lg p-1.5 text-xs transition-colors"
          >
            Clear
          </button>
        </div>
      )}

      {error && (
        <div className="bg-red-50 dark:bg-red-950/30 text-red-600 border border-red-200 dark:border-red-900/50 p-3 rounded-xl text-xs font-semibold my-2 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {error}
        </div>
      )}

      {/* Action Scan Trigger */}
      {previewUrl && !scanResult && (
        <button
          onClick={handleScan}
          disabled={isLoading}
          className="w-full mt-4 py-2.5 bg-brand-500 hover:bg-brand-600 active:bg-brand-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-md flex items-center justify-center gap-2 text-sm"
        >
          {isLoading ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" /> Analyzing Image...
            </>
          ) : (
            <>
              <Camera className="w-4 h-4" /> Analyze & Verify
            </>
          )}
        </button>
      )}

      {/* Result presentation card */}
      {scanResult && (
        <div className="mt-4 flex flex-col gap-3">
          {/* Verdict Alert banner */}
          {scanResult.verified ? (
            <div className="bg-health-50 dark:bg-health-950/30 border border-health-200 dark:border-health-900/50 p-3.5 rounded-xl flex items-start gap-2.5 text-left">
              <CheckCircle className="w-5 h-5 text-health-500 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-bold text-health-800 dark:text-health-400 uppercase tracking-wide">Pill Verified Successfully</h4>
                <p className="text-[11px] text-health-700 dark:text-health-300 mt-0.5">
                  The uploaded pill matches the visual specifications of <strong>{selectedMedication}</strong>. Safe to dispense.
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 p-3.5 rounded-xl flex items-start gap-2.5 text-left">
              <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-bold text-red-800 dark:text-red-400 uppercase tracking-wide">Mismatched Medication!</h4>
                <p className="text-[11px] text-red-700 dark:text-red-300 mt-0.5">
                  AI identified **{scanResult.identified_medication}** but compartment expects **{selectedMedication}**. Dispensing blocked!
                </p>
              </div>
            </div>
          )}

          {/* Details breakdown */}
          <div className="bg-slate-50 dark:bg-slate-900/40 p-3.5 border border-slate-200/50 dark:border-slate-800/50 rounded-xl text-left text-xs grid grid-cols-2 gap-2">
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Color</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">{scanResult.color}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Shape</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">{scanResult.shape}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Imprint Text</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">{scanResult.imprint || "None"}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Confidence Match</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">{Math.round(scanResult.confidence * 100)}%</span>
            </div>
            <div className="col-span-2 border-t border-slate-200/50 dark:border-slate-800/50 pt-2 mt-1">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">AI Analysis Description</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">{scanResult.description}</span>
            </div>
          </div>

          <button 
            onClick={resetScanner}
            className="w-full py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl transition-all"
          >
            Scan Another Pill
          </button>
        </div>
      )}

    </div>
  );
};
