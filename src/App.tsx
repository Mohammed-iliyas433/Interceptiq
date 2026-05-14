import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Shield, 
  Search, 
  Bot, 
  AlertTriangle,
  History,
  Info,
  MessageSquare,
  Smartphone,
  Cpu,
  Zap,
  Network,
  Clock,
  ShieldCheck,
  TrendingUp,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { MOCK_TRANSACTIONS, MOCK_CUSTOMER } from './mockData';
import { Transaction, AnalysisResult } from './types';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const PipelineStep = ({ 
  number,
  label, 
  status, 
  sublabel,
  output
}: { 
  number: number;
  label: string; 
  status: 'pending' | 'running' | 'completed' | 'failed';
  sublabel?: string;
  output?: string;
}) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border-b border-white/5 last:border-0">
      <div 
        className={cn(
          "flex items-center justify-between py-5 px-6 group cursor-pointer transition-colors",
          isOpen ? "bg-[#111523]" : "hover:bg-[#111523]/50"
        )}
        onClick={() => status === 'completed' && setIsOpen(!isOpen)}
      >
        <div className="flex items-center gap-5">
          <div className={cn(
            "w-8 h-8 rounded-lg flex items-center justify-center font-mono text-[11px] font-medium transition-all duration-500",
            status === 'completed' ? "bg-[#F0A500] text-[#060810]" : 
            status === 'running' ? "bg-[#F0A500]/10 text-[#FFD166] border border-[#F0A500]/30 animate-pulse" : 
            "bg-[#111523] text-[#52525B] border border-white/5"
          )}>
            {number}
          </div>
          <div className="min-w-0">
            <p className="font-display font-bold text-[14px] text-[#F4F4F5] uppercase tracking-tight group-hover:text-white transition-colors">{label}</p>
            <p className="font-mono text-[9px] text-[#52525B] uppercase tracking-[0.1em] mt-0.5">{sublabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className={cn(
            "font-mono text-[10px] font-medium uppercase tracking-[0.15em] transition-all",
            status === 'running' ? 'text-[#FFD166]' : status === 'completed' ? 'text-[#F0A500]' : 'text-[#52525B]'
          )}>
            {status === 'running' ? 'Active' : status === 'completed' ? 'Success' : 'Waiting'}
          </span>
          {status === 'completed' && (
            <div className="text-[#52525B] group-hover:text-[#A1A1AA] transition-colors">
              {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </div>
          )}
        </div>
      </div>
      
      <AnimatePresence>
        {isOpen && output && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden bg-[#111523]"
          >
            <div className="pb-5 px-6 pl-[60px]">
              <div className="p-4 bg-[#060810] rounded-xl border border-white/5">
                <p className="font-body text-xs text-[#A1A1AA] leading-relaxed italic">
                   {output}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default function App() {
  const [activeTab, setActiveTab] = useState<'intercept' | 'search' | 'ledger'>('intercept');
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentTxn, setCurrentTxn] = useState<Transaction | null>(MOCK_TRANSACTIONS[0]);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [pipelineStep, setPipelineStep] = useState(0);
  const [pendingTxns, setPendingTxns] = useState<Transaction[]>(MOCK_TRANSACTIONS);
  const [completedTxns, setCompletedTxns] = useState<(Transaction & { result: AnalysisResult; logId: string })[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('interceptiq_ledger');
      return saved ? JSON.parse(saved) : [];
    }
    return [];
  });

  useState(() => {
    // Initializing from localStorage to prevent flash of empty state
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('interceptiq_ledger');
      if (saved) return JSON.parse(saved);
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem('interceptiq_ledger', JSON.stringify(completedTxns));
  }, [completedTxns]);
  const [showConfirmModal, setShowConfirmModal] = useState<string | null>(null);
  const [expandedLedger, setExpandedLedger] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const totalSaved = completedTxns.reduce((sum, txn) => 
    txn.result.decision === 'BLOCK' ? sum + txn.amount : sum, 0);

  const handleAction = (txnId: string, choice: 'BLOCK' | 'SAFE', override: boolean = false) => {
    let txn = pendingTxns.find(t => t.id === txnId);
    
    // Fallback for custom scenarios from search tab
    if (!txn && currentTxn && currentTxn.id === txnId) {
      txn = currentTxn;
    }
    
    if (!txn || !analysisResult) return;

    if (choice === 'SAFE' && analysisResult.risk_score > 80 && !override) {
      setShowConfirmModal(txnId);
      return;
    }

    // Log to ledger with the actual user choice
    setCompletedTxns(prev => [{ 
      ...txn!, 
      result: { ...analysisResult, decision: choice }, 
      logId: `${txn!.id}-${Date.now()}` 
    }, ...prev]);

    setPendingTxns(prev => prev.filter(t => t.id !== txnId));
    setAnalysisResult(null);
    setCurrentTxn(null);
    setShowConfirmModal(null);
    setPipelineStep(0);
  };

  const runPipeline = async (txn: Transaction, context?: string) => {
    setIsProcessing(true);
    setAnalysisResult(null);
    setPipelineStep(1);
    
    let activeTxn = txn;
    
    if (context) {
      activeTxn = {
        id: `QUERY-${Math.random().toString(36).substr(2, 9)}`,
        payee_name: 'AI Risk Simulation',
        payee_vpa: 'analysis@groq.agent',
        amount: 25000,
        description: context,
        type: 'real',
        timestamp: new Date().toISOString()
      };
      setCurrentTxn(activeTxn);
    } else {
      setCurrentTxn(txn);
    }
    
    // Simulate steps for visual feedback
    const timers = [
      setTimeout(() => setPipelineStep(2), 1000),
      setTimeout(() => setPipelineStep(3), 2000),
      setTimeout(() => setPipelineStep(4), 3000),
    ];

    try {
      const response = await fetch('/api/v1/analyse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: context || txn.description || `Transfer to ${txn.payee_name}`,
          customer_profile: MOCK_CUSTOMER
        })
      });
      const data = await response.json();
      
      setTimeout(() => {
        setAnalysisResult(data);
        setIsProcessing(false);
        setPipelineStep(5);
        if (data.risk_score > 60) {
          alert(`EMERGENCY ALERT: High Risk Detected! Please call 1930 for cyber helpline support if you have been pressured. Reason: ${data.reasoning}`);
        }
        scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 4000);

    } catch (e) { 
      setIsProcessing(false); 
      timers.forEach(clearTimeout);
    }
  };

  return (
    <div className="min-h-screen bg-[#060810] text-[#F4F4F5] font-body selection:bg-[#F0A500]/40 selection:text-white antialiased overflow-x-hidden relative">
      <div className="grid-bg" />
      
      {/* Header */}
      <nav className="fixed top-0 w-full z-50 bg-[#060810]/85 backdrop-blur-[20px] border-b border-white/5 h-14">
        <div className="max-w-7xl mx-auto px-8 w-full flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-8 h-8 bg-[#F0A500] rounded-lg flex items-center justify-center">
              <Shield size={16} className="text-[#060810]" />
            </div>
            <div>
              <h1 className="font-display font-extrabold text-[12px] tracking-[0.15em] leading-none uppercase text-[#F4F4F5]">INTERCEPTIQ</h1>
              <p className="font-mono text-[8px] text-[#F0A500] font-medium uppercase tracking-[0.2em] mt-1 opacity-80">UPI Threat Interceptor</p>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="hidden md:flex items-center gap-2">
              <div className="dot" />
              <span className="font-mono text-[9px] font-medium text-[#2DD4A0] uppercase tracking-widest">System Operational</span>
            </div>
            <span className="pill pill-amber hidden sm:inline-flex">Enterprise Ready</span>
          </div>
        </div>
      </nav>

      <main className="pt-32 pb-40 max-w-7xl mx-auto px-6 relative">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/5 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute top-1/2 right-1/4 w-96 h-96 bg-indigo-600/5 rounded-full blur-[120px] pointer-events-none" />
        
        {/* Title Section */}
        <div className="text-center space-y-8 mb-24 relative z-10 px-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="pill pill-amber"
          >
            AI-Powered Payment Security
          </motion.div>
          <motion.h2 
             initial={{ opacity: 0, y: 20 }}
             animate={{ opacity: 1, y: 0 }}
             transition={{ delay: 0.1 }}
             className="text-2xl sm:text-4xl md:text-6xl lg:text-7xl xl:text-8xl font-display font-extrabold tracking-tight text-[#F4F4F5] leading-[1.05] flex flex-col items-center uppercase"
          >
            <span className="block px-2">Real-Time UPI</span>
            <span className="text-[#F0A500] block italic px-2">Threat Interceptor</span>
          </motion.h2>
          <motion.p 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="max-w-xl mx-auto text-[#A1A1AA] text-sm md:text-base font-body leading-relaxed font-light"
          >
            Sophisticated security intelligence monitors every transaction to block fraudulent payments before they reach the bank — ensuring complete financial safety.
          </motion.p>
        </div>

        {/* Global Dashboard Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-0 bg-white/5 border border-white/5 mb-32 md:rounded-xl overflow-hidden backdrop-blur-md relative z-10">
          <div className="bg-[#0F1220] p-10 flex flex-col items-center justify-center text-center group hover:bg-[#111523] transition-colors border-b md:border-b-0 md:border-r border-white/5">
            <span className="font-mono text-4xl md:text-5xl font-light text-[#F4F4F5] mb-3 tracking-tighter select-none">{completedTxns.length}</span>
            <span className="font-mono text-[9px] font-medium text-[#52525B] uppercase tracking-[0.18em]">transactions analysed</span>
          </div>
          <div className="bg-[#0F1220] p-10 flex flex-col items-center justify-center text-center group hover:bg-[#111523] transition-colors border-b md:border-b-0 md:border-r border-white/5">
            <span className="font-mono text-4xl md:text-5xl font-light text-[#F05252] mb-3 tracking-tighter select-none">{completedTxns.filter(t => t.result?.decision === 'BLOCK').length}</span>
            <span className="font-mono text-[9px] font-medium text-[#52525B] uppercase tracking-[0.18em]">threats neutralized</span>
          </div>
          <div className="bg-[#0F1220] p-10 flex flex-col items-center justify-center text-center group hover:bg-[#111523] transition-colors">
            <span className="font-mono text-4xl md:text-5xl font-light text-[#F0A500] mb-3 tracking-tighter select-none">₹{totalSaved.toLocaleString()}</span>
            <span className="font-mono text-[9px] font-medium text-[#52525B] uppercase tracking-[0.18em]">potentially saved</span>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="flex flex-wrap items-center justify-center gap-4 mb-20 relative z-10">
          <button 
            onClick={() => setActiveTab('intercept')} 
            className={cn(
              "font-mono text-[11px] font-medium tracking-[0.12em] uppercase px-8 py-3 rounded-lg flex items-center gap-3 transition-all",
              activeTab === 'intercept' 
                ? "bg-[#F0A500] text-[#060810]" 
                : "bg-transparent text-[#A1A1AA] border border-white/10 hover:border-[#F0A500]/50 hover:text-[#F4F4F5]"
            )}
          >
            <div className="w-1.5 h-1.5 rounded-full bg-current" />
            MODE 1 — GATEWAY DEMO
          </button>
          <button 
            onClick={() => setActiveTab('search')} 
            className={cn(
              "font-mono text-[11px] font-medium tracking-[0.12em] uppercase px-8 py-3 rounded-lg flex items-center gap-3 transition-all",
              activeTab === 'search' 
                ? "bg-[#F0A500] text-[#060810]" 
                : "bg-transparent text-[#A1A1AA] border border-white/10 hover:border-[#F0A500]/50 hover:text-[#F4F4F5]"
            )}
          >
            <div className="w-1.5 h-1.5 rounded-full bg-current" />
            MODE 2 — SCENARIO
          </button>
          <button 
            onClick={() => setActiveTab('ledger')} 
            className={cn(
              "font-mono text-[11px] font-medium tracking-[0.12em] uppercase px-8 py-3 rounded-lg flex items-center gap-3 transition-all",
              activeTab === 'ledger' 
                ? "bg-[#F0A500] text-[#060810]" 
                : "bg-transparent text-[#A1A1AA] border border-white/10 hover:border-[#F0A500]/50 hover:text-[#F4F4F5]"
            )}
          >
            <div className="w-1.5 h-1.5 rounded-full bg-current" />
            SECURITY LEDGER
          </button>
        </div>

        {/* Content Layout */}
        <div className={cn(
          "grid grid-cols-1 gap-10",
          activeTab === 'ledger' ? "lg:grid-cols-1" : "lg:grid-cols-12"
        )}>
          
          {/* Main Content Area */}
          <div className={cn(
            "space-y-10",
            activeTab === 'ledger' ? "lg:col-span-1" : "lg:col-span-4"
          )}>
            <AnimatePresence mode="wait">
              {activeTab === 'intercept' && (
                <motion.div key="intercept" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-8 relative z-10">
                  <div className="flex items-center justify-between px-2">
                    <span className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#52525B]">Select a Transaction</span>
                    <div className="dot" />
                  </div>
                  <div className="space-y-3">
                    {pendingTxns.length === 0 ? (
                      <div className="p-10 text-center bg-[#0F1220] rounded-xl border border-white/5 opacity-50">
                        <ShieldCheck size={24} className="mx-auto mb-4 text-[#2DD4A0]" />
                        <p className="font-mono text-[9px] font-medium uppercase tracking-widest text-[#2DD4A0]">All Systems Secure</p>
                      </div>
                    ) : (
                      pendingTxns.map((txn) => (
                        <button 
                          key={txn.id} 
                          onClick={() => setCurrentTxn(txn)} 
                          className={cn(
                            "w-full p-4 rounded-xl border transition-all text-left relative group overflow-hidden", 
                            currentTxn?.id === txn.id 
                              ? "bg-[#111523] border-[#F0A500]/40 shadow-xl" 
                              : "bg-[#0F1220] border-white/5 hover:border-white/10"
                          )}
                        >
                        <div className="flex items-center justify-between mb-3 relative z-10">
                          <div className="flex items-center gap-3">
                            <div className={cn(
                              "w-10 h-10 rounded-lg flex items-center justify-center transition-all",
                              txn.amount > 20000 ? "bg-red-500/10 text-[#F05252]" : "bg-[#2DD4A0]/10 text-[#2DD4A0]"
                            )}>
                              {txn.amount > 20000 ? <AlertTriangle size={18} /> : <ShieldCheck size={18} />}
                            </div>
                            <div className="min-w-0">
                              <p className="font-display font-bold text-[14px] text-[#F4F4F5] truncate uppercase tracking-tight">{txn.payee_name}</p>
                              <p className="font-mono text-[9px] text-[#52525B] truncate mt-0.5">{txn.payee_vpa}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className={cn("font-mono text-base font-medium", txn.amount > 20000 ? "text-[#F05252]" : "text-[#2DD4A0]")}>₹{txn.amount.toLocaleString()}</p>
                          </div>
                        </div>
                        <div className="flex justify-start relative z-10">
                           <span className={cn(
                             "pill",
                             txn.amount > 20000 ? "pill-threat" : "pill-safe"
                           )}>
                             {txn.amount > 20000 ? "High Risk" : "Safe"}
                           </span>
                        </div>
                      </button>
                    ))
                   )}
                  </div>

                  {currentTxn && (
                    <div className="mt-12 bg-[#0F1220] border border-white/5 rounded-2xl overflow-hidden shadow-2xl relative z-10">
                      <div className="bg-[#111523] px-5 py-4 border-b border-white/5 flex items-center justify-between">
                        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#A1A1AA]">Payment Terminal</span>
                        <div className="flex gap-1">
                          <div className="w-1.5 h-1.5 rounded-full bg-white/5" />
                          <div className="w-1.5 h-1.5 rounded-full bg-white/5" />
                        </div>
                      </div>
                      <div className="p-8 space-y-10">
                        <div className="risk-cell">
                          <div className="risk-key">To Payee</div>
                          <div className="space-y-1">
                            <p className="font-display text-2xl font-bold text-[#F4F4F5] uppercase tracking-tight">{currentTxn.payee_name}</p>
                            <p className="font-mono text-[10px] text-[#52525B]">{currentTxn.payee_vpa}</p>
                          </div>
                        </div>
                        <div className="risk-cell">
                          <div className="risk-key">Request Amount</div>
                          <p className={cn(
                            "font-mono text-4xl md:text-5xl font-light tracking-tighter",
                            currentTxn.amount > 20000 ? "text-[#F05252]" : "text-[#2DD4A0]"
                          )}>₹{currentTxn.amount.toLocaleString()}</p>
                        </div>
                        <button 
                          onClick={() => runPipeline(currentTxn)} 
                          disabled={isProcessing} 
                          className="w-full py-4 bg-[#F0A500] text-[#060810] rounded-lg font-mono text-[11px] font-medium uppercase tracking-[0.12em] transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                        >
                          <Zap size={14} className={cn("fill-current", isProcessing && "animate-pulse")} /> 
                          PAY NOW — TRIGGER INTERCEPTOR
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}

              {activeTab === 'search' && (
                <motion.div key="search" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-8 relative z-10">
                  <div className="flex items-center gap-3 px-2 justify-between">
                    <div className="flex items-center gap-3">
                      <MessageSquare size={16} className="text-[#A1A1AA]" />
                      <span className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#52525B]">Describe Your Scenario</span>
                    </div>
                    <div className="dot" />
                  </div>
                  <div className="bg-[#0F1220] border border-white/5 rounded-2xl p-8 space-y-8 shadow-2xl relative z-10">
                    <div className="space-y-4">
                      <p className="font-mono text-[9px] font-medium text-[#52525B] uppercase tracking-[0.18em]">Select Context Pattern</p>
                      <div className="flex flex-wrap gap-2">
                         {['Bank Officer', 'Amazon Refund', 'KYC Blocked', 'Gift Card'].map(s => (
                           <button 
                            key={s}
                            onClick={() => setSearchQuery(`Incident: Call from ${s}. Requested immediate transfer of 25k to recovery@upi...`)}
                            className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] px-4 py-2 rounded-lg bg-[#111523] border border-white/10 text-[#A1A1AA] hover:border-[#F0A500]/50 hover:text-[#FFD166] transition-all"
                           >
                            {s}
                           </button>
                         ))}
                      </div>
                    </div>
                    <textarea 
                      value={searchQuery} 
                      onChange={(e) => setSearchQuery(e.target.value)} 
                      placeholder="Paste suspicious SMS, call description or transaction link..." 
                      className="w-full h-64 bg-[#060810] border border-white/5 rounded-xl p-6 text-sm font-body text-[#F4F4F5]/80 focus:outline-none focus:border-[#F0A500]/40 transition-all placeholder:text-[#3F3F46] resize-none leading-relaxed shadow-inner" 
                    />
                    <button 
                      onClick={() => runPipeline({} as Transaction, searchQuery)} 
                      disabled={isProcessing || !searchQuery} 
                      className="w-full py-4 bg-[#F0A500] text-[#060810] rounded-lg font-mono text-[11px] font-medium uppercase tracking-[0.12em] shadow-[0_0_20px_rgba(240,165,0,0.1)] flex items-center justify-center gap-3 transition-opacity disabled:opacity-50"
                    >
                      <Search size={14} /> Analyse with AI
                    </button>
                  </div>
                </motion.div>
              )}

              {activeTab === 'ledger' && (
                <motion.div key="ledger" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="space-y-10 relative z-10">
                  <div className="flex items-center justify-between px-2">
                    <div className="flex items-center gap-3 text-[#A1A1AA]">
                      <History size={16} />
                      <span className="font-mono text-[10px] font-medium uppercase tracking-[0.18em]">Comprehensive Audit Logs</span>
                    </div>
                    <div className="flex items-center gap-3">
                       <span className="font-mono text-[10px] font-medium text-[#52525B] uppercase tracking-widest">Live Sync</span>
                       <div className="dot" />
                    </div>
                  </div>

                  {completedTxns.length === 0 ? (
                    <div className="py-40 text-center bg-[#0F1220] rounded-2xl border border-white/5 opacity-50">
                      <History size={48} strokeWidth={1} className="mx-auto mb-6 text-[#52525B]" />
                      <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#52525B]">No Records in Tactical Ledger</p>
                    </div>
                  ) : (
                      <div className="flex overflow-x-auto gap-6 pb-12 pt-4 px-2 snap-x snap-mandatory scroll-smooth no-scrollbar">
                        {completedTxns.map((ctxn) => (
                          <div 
                            key={ctxn.logId} 
                            onClick={() => {
                              setExpandedLedger(expandedLedger === ctxn.logId ? null : ctxn.logId);
                              setCurrentTxn(ctxn);
                              setAnalysisResult(ctxn.result);
                            }}
                            className={cn(
                              "relative group bg-[#0F1220] border border-white/5 rounded-2xl p-8 transition-all duration-500 cursor-pointer overflow-hidden min-w-[320px] md:min-w-[400px] snap-center",
                              expandedLedger === ctxn.logId 
                                ? "border-[#F0A500]/40 ring-1 ring-[#F0A500]/20 z-10" 
                                : "hover:border-white/10 hover:bg-[#111523]"
                            )}
                          >
                            <div className="flex justify-between items-start mb-10 relative z-10">
                               <div className={cn(
                                 "pill",
                                 ctxn.result.decision === 'BLOCK' ? "pill-threat" : "pill-safe"
                               )}>
                                 {ctxn.result.decision}ED
                               </div>
                               <span className="font-mono text-[10px] text-[#52525B] uppercase tracking-widest">{new Date(ctxn.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>

                            <div className="space-y-6 mb-10 relative z-10">
                              <div className="min-w-0">
                                <p className="font-display text-xl font-bold text-[#F4F4F5] uppercase tracking-tight group-hover:text-white transition-colors truncate">{ctxn.payee_name || 'System Scan'}</p>
                                <p className="font-mono text-[10px] text-[#52525B] tracking-tight mt-1 truncate">{ctxn.payee_vpa || 'manual_query'}</p>
                              </div>
                              <div className="flex items-baseline gap-2">
                                <span className={cn(
                                  "font-mono text-3xl font-light tracking-tighter",
                                  ctxn.result.decision === 'BLOCK' ? "text-[#F05252]" : "text-[#F4F4F5]"
                                )}>₹{ctxn.amount?.toLocaleString()}</span>
                              </div>
                            </div>
                            
                            <div className="flex items-center justify-between pt-6 border-t border-white/5 relative z-10">
                               <div className="space-y-1">
                                 <span className="font-mono text-[9px] font-medium text-[#52525B] uppercase tracking-[0.18em] block">Risk Index</span>
                                 <div className={cn(
                                   "font-mono text-2xl font-light tracking-tighter transition-all",
                                   ctxn.result.risk_score > 80 ? "text-[#F05252]" : ctxn.result.risk_score > 40 ? "text-[#F0A500]" : "text-[#2DD4A0]"
                                 )}>
                                   {ctxn.result.risk_score}<span className="text-[10px] opacity-20 ml-1">/100</span>
                                 </div>
                               </div>
                               <div className="flex gap-2">
                                 <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-[#52525B] group-hover:text-[#F0A500] transition-colors">
                                   <History size={14} />
                                 </div>
                                 <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-[#52525B]">
                                   <ChevronDown size={14} className={cn("transition-transform duration-500", expandedLedger === ctxn.logId && "rotate-180")} />
                                 </div>
                               </div>
                            </div>

                            <AnimatePresence>
                              {expandedLedger === ctxn.logId && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  className="overflow-hidden mt-6"
                                >
                                  <div className="pt-6 border-t border-white/5 space-y-4">
                                    <div className="p-4 bg-[#060810] rounded-xl border border-white/5">
                                      <p className="font-mono text-[8px] font-medium text-[#52525B] uppercase tracking-[0.18em] mb-2">Agent Logic</p>
                                      <p className="font-body text-xs text-[#A1A1AA] leading-relaxed italic">{ctxn.result.reasoning}</p>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2 font-mono text-[9px]">
                                      <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                                        <span className="text-[#52525B] block mb-0.5">REFERENCE</span>
                                        <span className="text-[#A1A1AA] truncate block uppercase">{ctxn.logId.split('-')[0]}</span>
                                      </div>
                                      <div className="bg-white/5 p-2 rounded-lg border border-white/5 text-right">
                                        <span className="text-[#52525B] block mb-0.5">DATE</span>
                                        <span className="text-[#A1A1AA] block">{new Date(ctxn.timestamp).toLocaleDateString()}</span>
                                      </div>
                                    </div>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        ))}
                      </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right Column: Engine */}
          {activeTab !== 'ledger' && (
            <div className="lg:col-span-8 space-y-8" ref={scrollRef}>
              
              {(isProcessing || analysisResult) ? (
                <div className="space-y-8 relative z-10">
                  <div className="bg-[#0F1220] border border-white/5 rounded-2xl p-8 md:p-12 shadow-2xl relative overflow-hidden transition-all duration-700">
                  
                  <div className="flex items-center justify-between mb-12 relative z-10">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-[#111523] border border-white/5 rounded-xl flex items-center justify-center text-[#F0A500]">
                        <Zap size={18} />
                      </div>
                      <h3 className="font-display font-extrabold text-xl uppercase tracking-tight text-[#F4F4F5]">Execution Pipeline</h3>
                    </div>
                    {isProcessing && (
                      <div className="flex items-center gap-2 px-4 py-1.5 bg-[#F0A500]/5 rounded-full border border-[#F0A500]/20">
                        <div className="dot" />
                        <span className="font-mono text-[9px] font-medium text-[#F0A500] uppercase tracking-[0.18em]">Agents Standby</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-px bg-white/5 border border-white/5 rounded-xl overflow-hidden relative z-10">
                    <PipelineStep 
                      number={1} 
                      label="Contextual Analyser" 
                      sublabel="Extracts transaction entities and detects linguistic fraud signatures." 
                      status={pipelineStep >= 1 ? (pipelineStep > 1 ? 'completed' : 'running') : 'pending'} 
                      output={analysisResult?.steps?.[0]?.output}
                    />
                    <PipelineStep 
                      number={2} 
                      label="Threat Matcher" 
                      sublabel="Cross-references identifiers against global real-time fraud registries." 
                      status={pipelineStep >= 2 ? (pipelineStep > 2 ? 'completed' : 'running') : 'pending'} 
                      output={analysisResult?.steps?.[1]?.output}
                    />
                    <PipelineStep 
                      number={3} 
                      label="Risk Engine" 
                      sublabel="Calculates multi-dimensional risk vectors to determine security level." 
                      status={pipelineStep >= 3 ? (pipelineStep > 3 ? 'completed' : 'running') : 'pending'} 
                      output={analysisResult?.steps?.[2]?.output}
                    />
                    <PipelineStep 
                      number={4} 
                      label="Defense Agent" 
                      sublabel="Deploys targeted countermeasures and generates preventive alerts." 
                      status={pipelineStep >= 4 ? (pipelineStep > 4 ? 'completed' : 'running') : 'pending'} 
                      output={analysisResult?.steps?.[3]?.output}
                    />
                  </div>

                  <AnimatePresence>
                    {analysisResult && !isProcessing && (
                      <motion.div 
                        initial={{ opacity: 0, y: 20 }} 
                        animate={{ opacity: 1, y: 0 }} 
                        className="mt-12 pt-12 border-t border-white/5 space-y-12 relative z-10"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                          <div className="space-y-6">
                            <div className="flex items-center gap-2 font-mono text-[10px] font-medium text-[#52525B] uppercase tracking-[0.18em]">
                               <TrendingUp size={14} className="text-[#F0A500]" /> Final Assessment
                            </div>
                            <div className="flex flex-col gap-6">
                              <div className="relative">
                                <div className={cn(
                                  "font-mono text-8xl md:text-9xl font-light tracking-tighter leading-none select-none italic",
                                  analysisResult.risk_score > 80 ? "text-[#F05252]" : 
                                  analysisResult.risk_score > 40 ? "text-[#F0A500]" : 
                                  "text-[#2DD4A0]"
                                )}>
                                  {analysisResult.risk_score}
                                </div>
                                <span className="absolute -top-1 -right-4 font-mono text-[11px] font-medium text-[#52525B]">/100</span>
                              </div>
                              <div className="space-y-3">
                                <div className={cn(
                                  "pill text-base px-10 py-3 block text-center",
                                  analysisResult.decision === 'BLOCK' ? "pill-threat" : 
                                  analysisResult.decision === 'HOLD' ? "pill-amber" : 
                                  "pill-safe"
                                )}>
                                  {analysisResult.decision}ED
                                </div>
                                <p className="font-mono text-[9px] font-medium text-[#52525B] uppercase tracking-[0.2em]">{analysisResult.timestamp}</p>
                              </div>
                            </div>
                          </div>

                          <div className="space-y-6">
                            <div className="flex items-center justify-between">
                               <span className="font-mono text-[10px] font-medium text-[#52525B] uppercase tracking-[0.18em]">Defense Logic</span>
                               <div className="dot" />
                            </div>
                            <div className="bg-[#111523] border border-white/5 p-8 rounded-xl shadow-2xl relative overflow-hidden">
                              <p className="font-body text-base font-light italic leading-relaxed text-[#A1A1AA] relative z-10">
                                "{analysisResult.alert_message || analysisResult.reasoning.substring(0, 80) + '...'}"
                              </p>
                              <div className="mt-8 flex gap-3 relative z-10">
                                <button 
                                  onClick={() => handleAction(currentTxn?.id || '', 'BLOCK')}
                                  className="flex-1 py-3 bg-red-500/10 text-[#F05252] border border-red-500/20 rounded-lg font-mono text-[10px] font-medium uppercase tracking-widest hover:bg-red-500/20 transition-all"
                                >
                                  BLOCK
                                </button>
                                <button 
                                  onClick={() => handleAction(currentTxn?.id || '', 'SAFE')}
                                  className="flex-1 py-3 bg-[#2DD4A0]/10 text-[#2DD4A0] border border-[#2DD4A0]/20 rounded-lg font-mono text-[10px] font-medium uppercase tracking-widest hover:bg-[#2DD4A0]/20 transition-all"
                                >
                                  SAFE
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="p-8 bg-[#111523] rounded-xl border border-white/5 relative overflow-hidden group/logic">
                           <div className="absolute top-0 left-0 w-0.5 h-full bg-[#F0A500]" />
                           <h4 className="font-mono text-[9px] font-medium text-[#52525B] uppercase tracking-[0.18em] mb-4 flex items-center gap-2">
                             <Bot size={14} /> Pipeline Logic Execution
                           </h4>
                           <p className="font-body text-base font-light text-[#A1A1AA] leading-relaxed">
                             {analysisResult.reasoning}
                           </p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  </div>
                </div>
              ) : (
                <>
                  <div className="bg-[#0F1220] border border-white/5 rounded-2xl p-20 flex flex-col items-center justify-center text-center group relative overflow-hidden backdrop-blur-xl">
                    <div className="relative mb-8">
                      <div className="w-20 h-20 bg-[#111523] border border-white/5 rounded-2xl flex items-center justify-center text-[#52525B] group-hover:text-[#F0A500] transition-colors duration-500">
                        <Shield size={40} strokeWidth={1} />
                      </div>
                    </div>
                    <div className="space-y-4 max-w-sm relative">
                      <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#52525B]">Security Node Standby</h3>
                      <p className="font-mono text-[11px] text-[#A1A1AA] uppercase tracking-[0.1em] leading-relaxed">
                        Agent network operational.<br />
                        Initiate a scan to begin real-time intercept.
                      </p>
                    </div>
                  </div>

                  <div className="bg-[#0F1220] border border-white/5 rounded-2xl p-8 relative overflow-hidden backdrop-blur-3xl">
                     <div className="flex items-center justify-between mb-12 relative">
                       <div className="flex gap-1.5">
                          <div className="w-2 h-2 rounded-full bg-[#F05252]" />
                          <div className="w-2 h-2 rounded-full bg-[#F0A500]" />
                          <div className="w-2 h-2 rounded-full bg-[#2DD4A0]" />
                       </div>
                       <h3 className="font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-[#52525B]">Node State Inspector</h3>
                       <div className="pill border-white/10 text-[9px] font-mono">V2.4-STABLE</div>
                     </div>
                     
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-10 pt-8 border-t border-white/5">
                        <div className="space-y-6">
                           <p className="font-mono text-[9px] font-medium text-[#52525B] uppercase tracking-[0.18em]">Telemetry</p>
                           <div className="space-y-4">
                             <div className="risk-cell">
                               <div className="risk-key text-[9px]">txn_uuid</div>
                               <p className="font-mono text-xs text-[#F4F4F5]">{currentTxn?.id || '875388328-T1'}</p>
                             </div>
                             <div className="risk-cell">
                               <div className="risk-key text-[9px]">risk_velocity</div>
                               <p className="font-mono text-xs text-[#F4F4F5]">0.024 Hz</p>
                             </div>
                           </div>
                        </div>
                        <div className="space-y-6">
                           <p className="font-mono text-[9px] font-medium text-[#52525B] uppercase tracking-[0.18em]">Vectors</p>
                           <div className="space-y-4">
                             <div className="risk-cell">
                               <div className="risk-key text-[9px]">target_vpa</div>
                               <p className="font-mono text-xs text-[#F4F4F5] truncate">{currentTxn?.payee_vpa || 'helpdesk@sbi'}</p>
                             </div>
                             <div className="risk-cell">
                               <div className="risk-key text-[9px]">auth_level</div>
                               <p className="font-mono text-xs text-[#F4F4F5]">Tier-3 Secured</p>
                             </div>
                           </div>
                        </div>
                     </div>
                  </div>

                  {/* Architecture Node Map */}
                  <div className="pt-16 text-center space-y-10">
                     <h4 className="font-mono text-[9px] font-medium text-[#52525B] uppercase tracking-[0.5em] italic">Infrastructure Blueprint</h4>
                     <div className="flex flex-wrap items-center justify-center gap-10 md:gap-16 opacity-30 hover:opacity-100 transition-opacity duration-700">
                       {[
                         { icon: Smartphone, label: 'Consumer', sub: 'Client' },
                         { icon: Network, label: 'Gateway', sub: 'API Hub' },
                         { icon: Cpu, label: 'Risk', sub: 'Neural' },
                         { icon: Zap, label: 'Verified', sub: 'Bank' },
                         { icon: ShieldCheck, label: 'Defense', sub: 'Fraud Block' }
                       ].map((node, i) => (
                         <div key={i} className="flex flex-col items-center gap-4 group">
                           <div className="w-12 h-12 rounded-xl border border-white/5 flex items-center justify-center group-hover:border-[#F0A500]/40 group-hover:bg-[#F0A500]/5 transition-all">
                              <node.icon size={20} className="text-[#52525B] group-hover:text-[#F0A500] transition-colors" />
                           </div>
                           <div className="space-y-1">
                             <p className="font-mono text-[9px] font-medium text-[#A1A1AA] uppercase tracking-widest">{node.label}</p>
                           </div>
                         </div>
                       ))}
                     </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Info Bar */}
      <footer className="fixed bottom-0 w-full bg-[#060810]/80 backdrop-blur-md border-t border-white/5 py-6 hidden md:block z-50">
        <div className="max-w-7xl mx-auto px-10 flex items-center justify-between text-[9px] font-black text-white/10 uppercase tracking-[0.4em]">
          <div className="flex items-center gap-10">
            <span>© 2024 INTERCEPTIQ SECURITY • ALL RIGHTS RESERVED</span>
          </div>
          <div className="flex items-center gap-8 font-mono">
            <a href="#" className="hover:text-[#F0A500] transition-colors">Privacy Policy</a>
            <a href="#" className="hover:text-[#F0A500] transition-colors">Terms of Service</a>
            <a href="#" className="hover:text-[#F0A500] transition-colors">Security Audit</a>
            <div className="flex items-center gap-2">
              <div className="w-1 h-1 bg-[#2DD4A0] rounded-full animate-pulse" />
              <span className="text-[#2DD4A0]/40">System Operational</span>
            </div>
          </div>
        </div>
      </footer>

      {/* High-Risk Confirmation Modal */}
      <AnimatePresence>
        {showConfirmModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-[#060810]/95 backdrop-blur-[20px]"
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-[#0F1220] border border-red-500/20 rounded-2xl p-10 max-w-lg w-full shadow-2xl overflow-hidden relative"
            >
              <div className="absolute top-0 left-0 w-full h-1 bg-red-500/40" />
              <div className="flex flex-col items-center text-center space-y-8">
                <div className="w-16 h-16 bg-red-500/10 text-[#F05252] rounded-2xl flex items-center justify-center animate-pulse border border-red-500/20">
                  <AlertTriangle size={32} />
                </div>
                <div className="space-y-4">
                  <h3 className="font-display text-3xl font-extrabold tracking-tight uppercase text-[#F05252]">High Risk Override</h3>
                  <p className="font-body text-sm font-light text-[#A1A1AA] leading-relaxed px-4">
                    Our AI Agents have detected <span className="text-[#F05252] font-bold">CRITICAL RISK ({analysisResult?.risk_score}/100)</span>. Proceeding may result in irrevocable loss of funds.
                  </p>
                </div>
                <div className="w-full space-y-3 pt-6 border-t border-white/5">
                   <button 
                     onClick={() => setShowConfirmModal(null)}
                     className="w-full py-4 bg-[#F4F4F5] text-[#060810] rounded-lg font-mono text-[11px] font-medium uppercase tracking-widest hover:bg-white transition-all shadow-xl"
                   >
                     ABORT TRANSACTION
                   </button>
                   <button 
                     onClick={() => handleAction(showConfirmModal, 'SAFE', true)}
                     className="w-full py-4 bg-transparent text-[#F05252] border border-red-500/20 rounded-lg font-mono text-[10px] font-medium uppercase tracking-widest hover:bg-red-500/10 transition-all italic"
                   >
                     I Accept Risks, Proceed
                   </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
