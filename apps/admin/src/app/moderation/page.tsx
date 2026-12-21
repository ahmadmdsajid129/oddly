"use client";

import React, { useEffect, useState } from "react";
import { Card, EmptyState, Skeleton, StatusChip } from "@/components/kit";

type SafetyCase={account_id:string;request_id:string;category:string;review_status:string;created_at:string;strikes:number|null;muted_until:string|null;banned:boolean|null};
function AccountSafetyQueue(){
  const [cases,setCases]=useState<SafetyCase[]>([]);
  const [selected,setSelected]=useState<SafetyCase|null>(null);
  const [reason,setReason]=useState("");
  const [evidence,setEvidence]=useState<unknown>(null);
  const [message,setMessage]=useState("");
  const [model,setModel]=useState<{version:string;evaluation:{evaluationExamples:number;evaluation:{tp:number;fp:number;tn:number;fn:number}}}|null>(null);
  const [feedback,setFeedback]=useState<{pending:number;confirmed:number;reversed:number}|null>(null);
  async function load(){
    try{const r=await fetch("/v1/admin/ops/chat-violations",{cache:"no-store"});if(!r.ok)throw Error("Unable to load chat safety.");const data=await r.json();if(!Array.isArray(data.cases))throw Error("Chat safety response unavailable.");setCases(data.cases);setModel(data.model?.evaluation?.evaluation?data.model:null);setFeedback(data.feedback??null);}catch(e){setMessage(String(e));}
  }
  useEffect(()=>{void load();},[]);
  async function review(action:string){
    if(!selected)return;
    const r=await fetch("/v1/admin/ops/chat-violations/review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({account:selected.account_id,requestId:selected.request_id,action,reason})});
    const result=await r.json();
    if(!r.ok){setMessage(result.error??"Review failed");return;}
    if(action==="reveal")setEvidence(result.evidence??"Evidence expired");
    else{setSelected(null);setEvidence(null);setReason("");await load();}
  }
  return <Card><h2 className="font-display text-lg font-bold">Account-wide chat safety</h2><p className="text-xs text-tx2">Confirmed violations escalate from 24 hours to seven days to a permanent chat restriction. Review uncertain and disputed decisions here.</p>
    {model&&<p className="text-xs text-tx2 mt-2">Local model {model.version} · {model.evaluation.evaluationExamples} synthetic evaluation examples · {model.evaluation.evaluation.tp} unsafe flagged, {model.evaluation.evaluation.fp} safe flagged. Live accuracy is still unmeasured.</p>}
    {feedback&&<p className="text-xs text-tx2 mt-1">Last 30 days · {feedback.pending} awaiting review · {feedback.confirmed} confirmed · {feedback.reversed} reversed. Reviewed holds alone cannot measure missed violations.</p>}
    {message&&<p role="alert">{message}</p>}
    <ul className="divide-y divide-line">{cases.map(c=><li key={c.account_id+c.request_id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"><span>{c.category.replaceAll("_"," ")} · {c.review_status} · {c.strikes??0} strikes · {c.banned?"Permanent":c.muted_until?new Date(c.muted_until).toLocaleString():"No current restriction"}</span><button className="min-h-11 border border-line rounded-m px-3" onClick={()=>{setSelected(c);setReason("");setEvidence(null);}}>Review</button></li>)}</ul>
    {!cases.length&&<p className="text-xs text-tx2 mt-3">No recent safety events.</p>}
    {selected&&<div className="space-y-2 border-t border-line pt-3"><label className="block text-xs">Audit reason<textarea className="w-full border border-line rounded-m p-2 bg-transparent min-h-20" value={reason} maxLength={300} onChange={e=>setReason(e.target.value)}/></label><div className="flex flex-wrap gap-2">{["reveal",...(selected.review_status==="pending"?["confirm"]:[]),...(selected.review_status!=="reversed"?["reverse"]:[])].map(action=><button className="min-h-11 border border-line rounded-m px-3 capitalize" key={action} disabled={reason.trim().length<5} onClick={()=>void review(action)}>{action}</button>)}</div>{evidence!=null&&<pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(evidence,null,2)}</pre>}</div>}
  </Card>;
}

export default function TextSafetyQueuePage() {
  const [loading, setLoading] = useState(true);
  const [held, setHeld] = useState<Array<{ id: string; status: string; created_at: string }>>([]);
  const [g4Enabled, setG4Enabled] = useState(false);
  const [chatCases, setChatCases] = useState<{ id: string; reason: string; created_at: string }[]>(
    []
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [reviewReason, setReviewReason] = useState("");
  const [evidence, setEvidence] = useState<unknown>(null);
  const [chatError, setChatError] = useState("");

  const loadChatCases = async () => {
    try {
      const response = await fetch("/v1/admin/ops/chat-reports", { cache: "no-store" });
      if (!response.ok) throw Error();
      const data=await response.json();
      if(!Array.isArray(data.cases))throw Error("Conversation reports response unavailable");
      setChatCases(data.cases);
    } catch {
      setChatError("Conversation reports are unavailable.");
    }
  };
  async function review(action: string) {
    if (!selected || reviewReason.trim().length < 5) return;
    setChatError("");
    try {
      const response = await fetch("/v1/admin/ops/chat-reports/" + selected, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason: reviewReason }),
      });
      if (!response.ok) throw Error();
      const result = await response.json();
      if (action === "reveal") setEvidence(result.evidence);
      else {
        setSelected(null);
        setEvidence(null);
        setReviewReason("");
        await loadChatCases();
      }
    } catch {
      setChatError("Review could not be saved.");
    }
  }

  useEffect(() => {
    void loadChatCases();
    Promise.all([
      fetch("/v1/admin/ops/held-texts").then((r) => (r.ok ? r.json() : null)),
      fetch("/v1/admin/ops/text-safety").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([h, t]) => {
        setHeld(h?.items ?? []);
        setG4Enabled(Boolean(t?.gate_g4_enabled));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-tx">Text Safety Queue</h1>
          <p className="text-xs text-tx2">
            Held Say It answers, purge backlog, and Gate G4 prerequisites
          </p>
        </div>
        <StatusChip
          status={g4Enabled ? "warn" : "neutral"}
          label={g4Enabled ? "Gate G4 ON" : "Gate G4 OFF"}
        />
      </header>

      <AccountSafetyQueue />
      <Card>
        <h2 className="font-display text-lg font-bold text-tx mb-3">Orbit conversation reports</h2>
        {chatError && (
          <p role="alert" className="text-xs text-tx2">
            {chatError}
          </p>
        )}
        {chatCases.length === 0 ? (
          <p className="text-xs text-tx2">No open conversation cases.</p>
        ) : (
          <ul className="divide-y divide-line">
            {chatCases.map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
              >
                <span>
                  {c.reason} · {new Date(c.created_at).toLocaleString()}
                </span>
                <button
                  className="px-3 min-h-11 border border-line rounded-m"
                  onClick={() => {
                    setSelected(c.id);
                    setEvidence(null);
                    setReviewReason("");
                  }}
                >
                  Review case {c.id}
                </button>
              </li>
            ))}
          </ul>
        )}
        {selected && (
          <div className="border-t border-line pt-3 space-y-3">
            <label className="block text-xs" htmlFor="chat-review-reason">
              Audited review reason
            </label>
            <textarea
              id="chat-review-reason"
              className="w-full min-h-20 rounded-m border border-line p-2 bg-transparent"
              value={reviewReason}
              onChange={(e) => setReviewReason(e.target.value)}
              maxLength={300}
            />
            <div className="flex flex-wrap gap-2">
              {["reveal", "dismiss", "warn"].map((action) => (
                <button
                  key={action}
                  disabled={reviewReason.trim().length < 5}
                  className="min-h-11 border border-line rounded-m px-3 capitalize disabled:opacity-50"
                  onClick={() => void review(action)}
                >
                  {action==="warn"?"Confirm violation":action}
                </button>
              ))}
            </div>
            {evidence != null && (
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words p-3 text-xs border border-line rounded-m">
                {JSON.stringify(evidence, null, 2)}
              </pre>
            )}
          </div>
        )}
      </Card>

      {loading ? (
        <Skeleton className="h-48" />
      ) : held.length === 0 ? (
        <Card>
          <EmptyState
            title="No held free-text entries"
            reason="Gate G4 free-text moderation queue is currently empty."
          />
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-line text-xs">
            {held.map((item) => (
              <li key={item.id} className="py-2.5 flex items-center justify-between">
                <span className="font-mono text-tx">{item.id.slice(0, 8)} (masked)</span>
                <StatusChip status="warn" label={item.status} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
