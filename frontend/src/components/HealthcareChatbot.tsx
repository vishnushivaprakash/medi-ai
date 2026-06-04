import React, { useState, useRef, useEffect } from "react";
import { api } from "../utils/api";
import { Send, ShieldAlert, Volume2, Sparkles, RefreshCw } from "lucide-react";


interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  warnings?: string[];
}

export const HealthcareChatbot: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: "Example Questions:\n• What are the side effects of Lisinopril?\n• Can I take Ibuprofen with Amoxicillin?\n• What should I do if I missed a dose of Metformin?"
    }
  ]);
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Scroll to bottom when messages update
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const userMessage = inputText.trim();
    setInputText("");
    setMessages(prev => [...prev, { role: "user", content: userMessage }]);
    setIsLoading(true);

    try {
      // Map message history for Gemini structure
      const history = messages.map(m => ({
        role: m.role,
        content: m.content
      }));

      const res = await api.sendChatQuery(userMessage, history);
      
      setMessages(prev => [
        ...prev,
        {
          role: "assistant",
          content: res.response,
          warnings: res.warnings
        }
      ]);

      // If warnings exist, automatically speak the first warning or a alert intro
      if (res.warnings && res.warnings.length > 0) {
        speakAloud(`Warning detected! ${res.warnings[0]}`);
      }

    } catch (e) {
      console.error("Chatbot error", e);
      setMessages(prev => [
        ...prev,
        {
          role: "assistant",
          content: "Sorry, I encountered a communication error. Please try again."
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const speakAloud = (text: string) => {
    window.speechSynthesis.cancel();
    // Strip markdown formatting before reading
    const cleanText = text.replace(/[*#_`]/g, "");
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="glass-card flex flex-col h-[400px] border-brand-500/10 overflow-hidden">
      
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-slate-200/50 dark:border-slate-800/50 bg-brand-50/50 dark:bg-slate-900/40 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-brand-500 flex items-center justify-center text-white">
            <Sparkles className="w-4 h-4 animate-pulse" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-800 dark:text-slate-200">AI Medical Assistant</h3>
            <span className="text-[10px] text-health-500 font-bold block flex items-center gap-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-health-500 animate-ping inline-block" /> GraphRAG Enabled
            </span>
          </div>
        </div>
      </div>

      {/* Message Logs */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3.5">
        {messages.map((msg, idx) => (
          <div 
            key={idx} 
            className={`flex flex-col max-w-[85%] ${msg.role === "user" ? "self-end items-end" : "self-start items-start"}`}
          >
            {/* Bubble */}
            <div className={`p-3.5 rounded-2xl text-xs relative group ${
              msg.role === "user" 
                ? "bg-brand-500 text-white rounded-tr-none font-medium" 
                : "bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200/30 rounded-tl-none font-medium shadow-sm"
            }`}>
              {/* Text */}
              <p className="whitespace-pre-line leading-relaxed">{msg.content}</p>
              
              {/* Text-to-Speech trigger for assistant responses */}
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

            {/* Warnings list overlay */}
            {msg.warnings && msg.warnings.length > 0 && (
              <div className="mt-2 w-full flex flex-col gap-1">
                {msg.warnings.map((warn, wIdx) => (
                  <div 
                    key={wIdx} 
                    className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 p-2.5 rounded-xl flex items-start gap-2 text-left"
                  >
                    <ShieldAlert className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    <span className="text-[10px] text-red-700 dark:text-red-400 font-bold leading-normal">
                      {warn}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {isLoading && (
          <div className="self-start bg-slate-100 dark:bg-slate-800/85 p-3 rounded-2xl rounded-tl-none border border-slate-200/20 flex items-center gap-2 text-slate-400 text-xs">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            MediAI is thinking...
          </div>
        )}
        <div ref={scrollRef} />
      </div>

      {/* Input controls */}
      <form onSubmit={handleSend} className="p-3 border-t border-slate-200/50 dark:border-slate-800/50 bg-white/50 dark:bg-slate-900/50 flex gap-2">
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Ask a health/drug question..."
          className="flex-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:border-brand-500"
          disabled={isLoading}
        />
        <button
          type="submit"
          disabled={isLoading || !inputText.trim()}
          className="w-9 h-9 rounded-xl bg-brand-500 text-white flex items-center justify-center hover:bg-brand-600 active:bg-brand-700 disabled:opacity-40 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

    </div>
  );
};
