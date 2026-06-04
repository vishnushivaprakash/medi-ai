import { useState, useEffect } from "react";
import { api } from "../utils/api";
import { Shield, Sparkles, Play, Network, RefreshCw } from "lucide-react";

export const AdminDashboard = () => {

  const [graphData, setGraphData] = useState<{ nodes: any[]; links: any[] } | null>(null);
  const [selectedNode, setSelectedNode] = useState<any>(null);
  const [hoveredNode, setHoveredNode] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  // Model test form state
  const [testFeatures, setTestFeatures] = useState({
    age: 78,
    num_medications: 3,
    historical_adherence: 0.85,
    missed_doses_last_month: 2,
    intake_time_of_day: 2, // Evening
    daily_routine_index: 0.8,
  });
  const [modelResult, setModelResult] = useState<any>(null);

  const fetchGraph = async () => {
    setLoading(true);
    try {
      const data = await api.getGraphData();
      setGraphData(data);
    } catch (e) {
      console.error("Failed to load knowledge graph data", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGraph();
  }, []);

  const handleTestModel = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.predictAdherence(testFeatures);
      setModelResult(res);
    } catch (e) {
      console.error("Prediction test failed", e);
    }
  };

  // Node Type colors mapping
  const getNodeColor = (type: string) => {
    switch (type) {
      case "Medication":
        return "fill-brand-500 stroke-brand-400";
      case "Ingredient":
        return "fill-purple-500 stroke-purple-400";
      case "Disease":
        return "fill-red-500 stroke-red-400";
      case "SideEffect":
        return "fill-orange-500 stroke-orange-400";
      case "AllergyGroup":
        return "fill-teal-500 stroke-teal-400";
      default:
        return "fill-slate-500 stroke-slate-400";
    }
  };

  // SVG dimensions for Knowledge Graph Viewer
  const width = 600;
  const height = 400;

  // Simple static circular/ring positioning mapping for visual graph nodes,
  // to avoid complex layout engine load issues while remaining interactive and beautiful.
  const getCoordinates = (index: number, total: number) => {
    const radius = 130;
    const centerX = width / 2;
    const centerY = height / 2;
    const angle = (index / total) * 2 * Math.PI;
    return {
      x: centerX + radius * Math.cos(angle) + (index % 2 === 0 ? 20 : -20),
      y: centerY + radius * Math.sin(angle) + (index % 3 === 0 ? 15 : -15),
    };
  };

  // Pre-calculate positions
  const nodesWithPos = graphData?.nodes.map((node, idx) => {
    const coords = getCoordinates(idx, graphData.nodes.length);
    return { ...node, ...coords };
  }) || [];

  const getLinksWithPos = () => {
    if (!graphData) return [];
    return graphData.links.map(link => {
      const sourceNode = nodesWithPos.find(n => n.id === link.source);
      const targetNode = nodesWithPos.find(n => n.id === link.target);
      return {
        ...link,
        sourceX: sourceNode?.x || 0,
        sourceY: sourceNode?.y || 0,
        targetX: targetNode?.x || 0,
        targetY: targetNode?.y || 0,
      };
    });
  };

  const linksWithPos = getLinksWithPos();

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto p-4 sm:p-6">
      
      {/* Admin stats */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-900 text-white p-6 rounded-3xl shadow-xl shadow-slate-950/20">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center text-white border border-slate-700">
            <Shield className="w-5 h-5 text-brand-400" />
          </div>
          <div>
            <span className="text-xs font-bold tracking-widest uppercase text-slate-400">Admin Control Console</span>
            <h2 className="text-xl font-extrabold font-sans mt-0.5">MediAI System Configuration</h2>
          </div>
        </div>
        <button 
          onClick={fetchGraph}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh Graph Data
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Knowledge Graph Card (Visual) */}
        <div className="lg:col-span-2 glass-card p-6 border-brand-500/10 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 border-b border-slate-200/50 dark:border-slate-800/50 pb-3">
              <div className="flex items-center gap-2">
                <Network className="w-5 h-5 text-brand-500" />
                <h3 className="font-bold text-slate-800 dark:text-slate-100 font-sans">Healthcare Knowledge Graph Viewer</h3>
              </div>
            </div>
            
            {/* SVG Visualizer */}
            <div className="relative border border-slate-200/40 dark:border-slate-800/40 bg-slate-50 dark:bg-slate-950/40 rounded-2xl overflow-hidden h-[420px] flex items-center justify-center">
              {loading && (
                <div className="absolute inset-0 bg-slate-900/10 dark:bg-slate-950/40 backdrop-blur-sm z-10 flex items-center justify-center text-slate-400 font-semibold text-xs">
                  <RefreshCw className="w-5 h-5 animate-spin mr-2" /> Redrawing clinical graph...
                </div>
              )}
              
              {graphData ? (
                <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full">
                  {/* Draw link arrows and lines */}
                  {linksWithPos.map((link, idx) => {
                    const isRelated = selectedNode && (selectedNode.id === link.source || selectedNode.id === link.target);
                    return (
                      <g key={idx}>
                        <line
                          x1={link.sourceX}
                          y1={link.sourceY}
                          x2={link.targetX}
                          y2={link.targetY}
                          className={`stroke-2 transition-all ${
                            isRelated 
                              ? "stroke-brand-500 dark:stroke-brand-400 opacity-90 stroke-3" 
                              : "stroke-slate-300 dark:stroke-slate-700 opacity-30"
                          }`}
                        />
                        {/* Edge hover label */}
                        {isRelated && (
                          <text
                            x={(link.sourceX + link.targetX) / 2}
                            y={(link.sourceY + link.targetY) / 2 - 4}
                            textAnchor="middle"
                            className="text-[9px] fill-slate-400 font-bold bg-white"
                          >
                            {link.relation}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Draw nodes */}
                  {nodesWithPos.map((node) => {
                    const isSelected = selectedNode?.id === node.id;
                    const isHovered = hoveredNode?.id === node.id;
                    
                    return (
                      <g 
                        key={node.id} 
                        transform={`translate(${node.x}, ${node.y})`}
                        className="cursor-pointer"
                        onClick={() => setSelectedNode(selectedNode?.id === node.id ? null : node)}
                        onMouseEnter={() => setHoveredNode(node)}
                        onMouseLeave={() => setHoveredNode(null)}
                      >
                        <circle
                          r={isSelected ? 14 : isHovered ? 12 : 9}
                          className={`${getNodeColor(node.type)} stroke-2 transition-all`}
                        />
                        {/* Text label */}
                        <text
                          y={20}
                          textAnchor="middle"
                          className={`text-[9px] font-extrabold font-sans tracking-wide transition-all ${
                            isSelected 
                              ? "fill-brand-500 dark:fill-brand-400 text-xs" 
                              : "fill-slate-650 dark:fill-slate-350"
                          }`}
                        >
                          {node.id}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              ) : (
                <span className="text-xs text-slate-400 font-semibold">Graph representation unavailable</span>
              )}

              {/* Legend overlay */}
              <div className="absolute bottom-3 left-3 bg-white/80 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200/50 dark:border-slate-800/50 p-2.5 rounded-xl text-[9px] flex flex-wrap gap-2 max-w-[280px]">
                <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-brand-500" /> Meds</div>
                <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-purple-500" /> Active Ingredient</div>
                <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" /> Disease</div>
                <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-orange-500" /> Side Effect</div>
                <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-teal-500" /> Allergies</div>
              </div>
            </div>
          </div>
          
          <div className="mt-4 text-xs bg-slate-50 dark:bg-slate-900/40 p-4 border border-slate-250/20 rounded-xl text-left">
            {selectedNode ? (
              <div>
                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-slate-800 dark:text-slate-200">Node: {selectedNode.id}</h4>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 font-bold text-slate-500 uppercase">{selectedNode.type}</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {selectedNode.desc || "No custom medical descriptions provided in Knowledge Graph."}
                </p>
                {selectedNode.class && (
                  <span className="text-[9px] font-bold text-brand-500 mt-2 block">Drug Class: {selectedNode.class}</span>
                )}
              </div>
            ) : (
              <span className="text-slate-400 italic">Click a node on the graph above to view detailed medical relationships.</span>
            )}
          </div>
        </div>

        {/* Model validation playground */}
        <div className="glass-card p-6 border-brand-500/10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4 border-b border-slate-200/50 dark:border-slate-800/50 pb-3">
              <Sparkles className="w-5 h-5 text-brand-500" />
              <h3 className="font-bold text-slate-800 dark:text-slate-100 font-sans">Adherence AI Model Tester</h3>
            </div>

            <form onSubmit={handleTestModel} className="flex flex-col gap-3 text-xs">
              <div className="flex flex-col gap-1.5">
                <label className="text-slate-400 font-semibold">Patient Age</label>
                <input
                  type="number"
                  value={testFeatures.age}
                  onChange={(e) => setTestFeatures({ ...testFeatures, age: parseInt(e.target.value) || 0 })}
                  className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 font-semibold"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-slate-400 font-semibold">Active Medications count</label>
                <input
                  type="number"
                  value={testFeatures.num_medications}
                  onChange={(e) => setTestFeatures({ ...testFeatures, num_medications: parseInt(e.target.value) || 0 })}
                  className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 font-semibold"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-slate-400 font-semibold">Historical Compliance rate (0 to 1)</label>
                <input
                  type="number"
                  step="0.05"
                  value={testFeatures.historical_adherence}
                  onChange={(e) => setTestFeatures({ ...testFeatures, historical_adherence: parseFloat(e.target.value) || 0 })}
                  className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 font-semibold"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-slate-400 font-semibold">Missed doses last month</label>
                <input
                  type="number"
                  value={testFeatures.missed_doses_last_month}
                  onChange={(e) => setTestFeatures({ ...testFeatures, missed_doses_last_month: parseInt(e.target.value) || 0 })}
                  className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 font-semibold"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-slate-400 font-semibold">Intake Time</label>
                <select
                  value={testFeatures.intake_time_of_day}
                  onChange={(e) => setTestFeatures({ ...testFeatures, intake_time_of_day: parseInt(e.target.value) || 0 })}
                  className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 font-semibold"
                >
                  <option value={0}>Morning (08:00 AM)</option>
                  <option value={1}>Afternoon (01:00 PM)</option>
                  <option value={2}>Evening (06:00 PM)</option>
                  <option value={3}>Night (09:00 PM)</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-slate-400 font-semibold">Routine Index (0 to 1)</label>
                <input
                  type="number"
                  step="0.05"
                  value={testFeatures.daily_routine_index}
                  onChange={(e) => setTestFeatures({ ...testFeatures, daily_routine_index: parseFloat(e.target.value) || 0 })}
                  className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 font-semibold"
                />
              </div>

              <button
                type="submit"
                className="w-full mt-2 py-2.5 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl shadow-md flex items-center justify-center gap-1.5 text-xs transition-all"
              >
                <Play className="w-3.5 h-3.5" /> Validate Adherence ML Model
              </button>
            </form>
          </div>

          {modelResult && (
            <div className="mt-4 p-3 bg-brand-50/50 dark:bg-brand-950/20 border border-brand-100/50 rounded-xl text-left text-xs">
              <span className="text-[10px] text-brand-500 font-bold uppercase block mb-1">Model Inference Output</span>
              <div className="flex justify-between items-center mb-1">
                <span className="font-semibold text-slate-500">Adherence Score:</span>
                <span className="font-extrabold text-slate-800 dark:text-slate-250 text-sm">{modelResult.adherence_score}%</span>
              </div>
              <div className="flex justify-between items-center mb-2">
                <span className="font-semibold text-slate-500">Risk Assessment:</span>
                <span className={`px-2 py-0.5 rounded-full font-bold uppercase text-[9px] ${
                  modelResult.risk_level === "High" ? "bg-red-100 text-red-700" : "bg-health-100 text-health-700"
                }`}>{modelResult.risk_level} Risk</span>
              </div>
              <div className="border-t border-slate-200/50 dark:border-slate-800/50 pt-2 mt-1">
                <span className="text-[9px] font-bold text-slate-400 uppercase block mb-0.5">Recommendations</span>
                <ul className="list-disc pl-3 text-[10px] text-slate-500 dark:text-slate-400 flex flex-col gap-0.5">
                  {modelResult.recommendations.map((rec: string, idx: number) => (
                    <li key={idx}>{rec}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>

      </div>

    </div>
  );
};
