import React, { useState, useEffect, useRef } from "react";
import { api } from "../utils/api";
import { Mic, MicOff, Volume2, HelpCircle, Send, RefreshCw } from "lucide-react";

interface VoiceAssistantProps {
  patientId: string;
  onActionTriggered?: (action: string, data: any) => void;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export const VoiceAssistant: React.FC<VoiceAssistantProps> = ({ patientId, onActionTriggered }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [status, setStatus] = useState("Tap microphone to talk");
  const [voiceSynthesisActive, setVoiceSynthesisActive] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [inputText, setInputText] = useState("");
  
  const recognitionRef = useRef<any>(null);
  const processCommandRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Scroll to bottom when messages update
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  // Initialize Speech Recognition
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = "en-US";

      rec.onstart = () => {
        setIsListening(true);
        setStatus("Listening...");
      };

      rec.onresult = async (event: any) => {
        const text = event.results[0][0].transcript;
        if (processCommandRef.current) {
          await processCommandRef.current(text);
        }
      };

      rec.onerror = (e: any) => {
        console.error("Speech recognition error", e);
        setStatus("Didn't catch that. Try again!");
        setIsListening(false);
      };

      rec.onend = () => {
        setIsListening(false);
        if (!isLoading) {
           setStatus("Tap microphone to talk");
        }
      };

      recognitionRef.current = rec;
    } else {
      setTimeout(() => setStatus("Speech API not supported in this browser."), 0);
    }
  }, []);

  // Update ref to always have the latest processCommand to avoid stale closures
  useEffect(() => {
    processCommandRef.current = processCommand;
  });

  // Process command text with backend
  const processCommand = async (text: string) => {
    if (!text.trim()) return;
    
    setMessages(prev => [...prev, { role: "user", content: text }]);
    setStatus("Responding...");
    setIsLoading(true);

    try {
      const data = await api.sendVoiceCommand(text, patientId);
      
      setMessages(prev => [...prev, { role: "assistant", content: data.response }]);
      setStatus("Tap microphone to talk");
      
      // Trigger Web Speech synthesis
      if (voiceSynthesisActive) {
        speakAloud(data.response);
      }

      // Check if backend returned dashboard action
      if (data.action && onActionTriggered) {
        onActionTriggered(data.action, data.data);
      }
    } catch (e) {
      console.error("Error processing voice command", e);
      setStatus("Error communicating with health agent.");
      setMessages(prev => [...prev, { role: "assistant", content: "Sorry, I encountered a communication error. Please try again." }]);
    } finally {
      setIsLoading(false);
    }
  };

  // Text to Speech
  const speakAloud = (text: string) => {
    // Stop any ongoing speech
    window.speechSynthesis.cancel();
    
    // Clean markdown characters from text for clean pronunciation
    const cleanText = text.replace(/[*#_`]/g, "");
    
    const utterance = new SpeechSynthesisUtterance(cleanText);
    
    // Choose an elderly-friendly warm voice if available
    const voices = window.speechSynthesis.getVoices();
    const naturalVoice = voices.find(v => v.name.includes("Natural") || v.name.includes("Google US English"));
    if (naturalVoice) {
      utterance.voice = naturalVoice;
    }
    
    utterance.rate = 0.95; // slightly slower for elderly clarity
    
    window.speechSynthesis.speak(utterance);
  };

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      try {
        recognitionRef.current?.start();
      } catch (e) {
        console.error("Failed to start speech recognition", e);
      }
    }
  };

  // Manual submit for typing fallback
  const handleManualSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inputText.trim()) {
      processCommand(inputText);
      setInputText("");
    }
  };

  const sampleCommands = [
    "Did I take my medicine today?",
    "When is my next dose?",
    "What is Metformin used for?",
    "Show my missed doses."
  ];

  return (
    <div className="glass-card flex flex-col h-[400px] border-brand-500/10 overflow-hidden relative">
      
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-slate-200/50 dark:border-slate-800/50 bg-brand-50/50 dark:bg-slate-900/40 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-white ${isListening ? 'bg-red-500 animate-pulse' : 'bg-brand-500'}`}>
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-800 dark:text-slate-200">Voice Health Assistant</h3>
            <span className="text-[10px] text-brand-600 dark:text-brand-400 font-bold block">
              {status}
            </span>
          </div>
        </div>
        <button 
          onClick={() => {
            setVoiceSynthesisActive(!voiceSynthesisActive);
            if (voiceSynthesisActive) window.speechSynthesis.cancel();
          }}
          className={`p-2 rounded-xl transition-all ${
            voiceSynthesisActive ? "bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-400" : "bg-slate-100 text-slate-400 dark:bg-slate-800"
          }`}
          title="Toggle voice responses"
        >
          <Volume2 className={`w-4 h-4 ${voiceSynthesisActive ? "animate-pulse" : ""}`} />
        </button>
      </div>

      {/* Message Logs */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3.5">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-slate-400 gap-4 mt-4">
             <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
               <Mic className="w-8 h-8 text-slate-300" />
             </div>
             <p className="text-sm font-medium text-center max-w-[250px]">
               Say your questions aloud or type them below.
             </p>
             <div className="flex flex-col gap-2 w-full mt-2">
                <span className="text-[10px] font-bold uppercase text-center flex items-center justify-center gap-1">
                  <HelpCircle className="w-3 h-3" /> Ask things like:
                </span>
                <div className="grid grid-cols-1 gap-1">
                  {sampleCommands.map(cmd => (
                    <button 
                      key={cmd} 
                      onClick={() => processCommand(cmd)} 
                      className="text-[11px] text-slate-500 hover:text-brand-500 text-center truncate block bg-slate-100/50 dark:bg-slate-900/30 py-1.5 rounded-lg border border-slate-200/20 hover:border-brand-500/20 transition-colors"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
             </div>
          </div>
        )}
        {messages.map((msg, idx) => (
          <div 
            key={idx} 
            className={`flex flex-col max-w-[85%] ${msg.role === "user" ? "self-end items-end" : "self-start items-start"}`}
          >
            <div className={`p-3.5 rounded-2xl text-xs relative group ${
              msg.role === "user" 
                ? "bg-brand-500 text-white rounded-tr-none font-medium" 
                : "bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200/30 rounded-tl-none font-medium shadow-sm"
            }`}>
              <p className="whitespace-pre-line leading-relaxed">{msg.content}</p>
              
              {msg.role === "assistant" && (
                <button
                  onClick={() => speakAloud(msg.content)}
                  className="absolute right-2 bottom-1.5 opacity-0 group-hover:opacity-100 transition-opacity p-1 text-slate-400 hover:text-brand-500"
                  title="Read aloud"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="self-start bg-slate-100 dark:bg-slate-800/85 p-3 rounded-2xl rounded-tl-none border border-slate-200/20 flex items-center gap-2 text-slate-400 text-xs">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            Processing voice command...
          </div>
        )}
        <div ref={scrollRef} />
      </div>

      {/* Input controls */}
      <div className="p-3 border-t border-slate-200/50 dark:border-slate-800/50 bg-white/50 dark:bg-slate-900/50 flex gap-2 items-center">
        <button
          onClick={toggleListening}
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all flex-shrink-0 ${
            isListening 
              ? "bg-red-500 hover:bg-red-600 text-white animate-pulse" 
              : "bg-brand-500 hover:bg-brand-600 text-white"
          }`}
          title={isListening ? "Stop listening" : "Start speaking"}
        >
          {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>
        <form onSubmit={handleManualSubmit} className="flex-1 flex gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type or speak a command..."
            className="flex-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:border-brand-500 transition-colors"
            disabled={isLoading || isListening}
          />
          <button
            type="submit"
            disabled={isLoading || !inputText.trim()}
            className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors flex-shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

    </div>
  );
};
