"use client";
import { sendContentSignal, useAnalyticsConsent } from "@/lib/signals";
import {Inbox} from "@/components/tickets/Inbox";
import {TicketDesk} from "@/components/tickets/TicketDesk";
import {Discovery} from "@/components/play/Discovery";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BrandMark } from "@/components/icons";
import { Atmosphere } from "@/components/ui/Atmosphere";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {DeskSketch,deskAction} from "@/components/ui/DeskSketch";
import {SharedPick, WaitHeadline} from "@/components/play/SharedPick";
import {useHomeHistory} from "@/lib/use-home-history";
import { Skeleton } from "@/components/ui/FeedbackPrimitives";
import { StreakFlame } from "@/components/ui/StreakFlame";
import { PwaInstallButton } from "@/components/ui/PwaInstallButton";
import { TopBar, Page } from "@/components/ui/AppShell";
import { StatusDotLink } from "@/components/ui/StatusDotLink";
import { useToast } from "@/components/ui/Toast";
import { LaneChip } from "@/components/lanes/LaneChip";
import { feedback } from "@/lib/feedback";
import { api } from "@/lib/api";
import type { LaneSummary } from "@oddly/shared";
import {
  isAdultConfirmed,
  setAdultConfirmed,
  getSavedDraft,
  saveDraft,
  clearDraft,
  getCompletedResult,
  saveCompletedResult,
  savePendingSubmission,
  getPendingSubmission,
  clearPendingSubmission,
  generateRequestId,
  useNetworkStatus,
  usePlayStore,
} from "@/lib/play-state";
import { OfflineBanner } from "@/components/play/OfflineBanner";
import { FirstRunConsentBanner } from "@/components/ui/FirstRunConsentBanner";
import type { QuestionData } from "@/components/play/QuestionScreen";
import type { TwinMatchData } from "@/components/play/TwinRevealScreen";
import type { OddnessData } from "@/components/play/OddnessScreen";
import { DegradationBanner, type DegradationLevel } from "@/components/ui/DegradationBanner";
import { ModeBPendingScreen } from "@/components/ui/ModeBPendingScreen";
import { FreshnessLabel } from "@/components/ui/OverloadScreens";
import { WidgetErrorBoundary } from "@/components/ui/ResiliencePrimitives";
import { useResultPolling } from "@/lib/use-result-polling";
import dynamic from "next/dynamic";

const LanePicker = dynamic(
  () => import("@/components/lanes/LanePicker").then((m) => m.LanePicker),
  { ssr: false }
);

const AgeGateModal = dynamic(
  () => import("@/components/play/AgeGateModal").then((m) => m.AgeGateModal),
  { ssr: false }
);

const QuestionScreen = dynamic(
  () => import("@/components/play/QuestionScreen").then((m) => m.QuestionScreen),
  { ssr: false }
);

const Under18Screen = dynamic(
  () => import("@/components/play/Under18Screen").then((m) => m.Under18Screen),
  { ssr: false }
);
const ExitConfirmDialog = dynamic(
  () => import("@/components/play/ExitConfirmDialog").then((m) => m.ExitConfirmDialog),
  { ssr: false }
);

const ReviewScreen = dynamic(
  () => import("@/components/play/ReviewScreen").then((m) => m.ReviewScreen),
  { ssr: false }
);
const SearchMapAnimation = dynamic(
  () => import("@/components/play/SearchMapAnimation").then((m) => m.SearchMapAnimation),
  { ssr: false }
);
const TwinRevealScreen = dynamic(
  () => import("@/components/play/TwinRevealScreen").then((m) => m.TwinRevealScreen),
  { ssr: false }
);
const OddnessScreen = dynamic(
  () => import("@/components/play/OddnessScreen").then((m) => m.OddnessScreen),
  { ssr: false }
);
const ShareSheet = dynamic(
  () => import("@/components/share/ShareSheet").then((mod) => mod.ShareSheet),
  { ssr: false }
);
const HomeNxCards = dynamic(
  () => import("@/components/play/HomeNxCards").then((mod) => mod.HomeNxCards),
  { ssr: false }
);
const PushPermissionPrompt = dynamic(
  () => import("@/components/ui/PushPermissionPrompt").then((mod) => mod.PushPermissionPrompt),
  { ssr: false }
);
import type { AnswerPayload, ShareFormat } from "@oddly/shared";
import { Sun, Moon, Sparkles, Trophy, ArrowRight, User, LogOut, Settings, RefreshCw, AlertCircle } from "lucide-react";


type FlowStep =
  | "landing"
  | "lane_picker"
  | "under_18"
  | "question"
  | "review"
  | "searching"
  | "pending_mode_b"
  | "reveal"
  | "oddness";

interface StoredPlayResult {
  submission_id: string;
  waiting?:boolean;
  match: TwinMatchData;
  oddness: OddnessData;
}

function buildStoredPlayResult(
  submissionId: string,
  matchObj: Record<string, any> | null | undefined,
  oddnessObj: Record<string, any> | null | undefined,
  defaultProvisional: boolean,
  isEarlyFlag?: boolean
): StoredPlayResult {
  const sim = typeof matchObj?.similarity_score === "number" ? matchObj.similarity_score : 0;
  const percentile = typeof oddnessObj?.percentile === "number" ? oddnessObj.percentile : null;
  const isEarly =
    typeof isEarlyFlag === "boolean"
      ? isEarlyFlag
      : oddnessObj?.status === "early" || percentile === null;
  return {
    submission_id: submissionId,waiting:!matchObj,
    match: {
      ...matchObj,
      matched_picks: matchObj?.matched_picks??0,
      total_picks: 5,
      dice_coefficient: sim,
      twin_location: matchObj?.twin_location || matchObj?.twin_region || "",
      twin_age_band: matchObj?.twin_age_band,
      is_provisional: matchObj?.is_provisional ?? defaultProvisional,
      total_players_today: matchObj?.total_players_today,
    },
    oddness: {
      percentile,
      tier: (oddnessObj?.tier as any) ?? "Common",
      is_early: isEarly,
      raw_score: oddnessObj?.raw_score,
      rarest_pick: oddnessObj?.rarest_pick,
    },
  };
}

function HomePageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlLane = searchParams.get("lane");
  const { toast } = useToast();
  const cache=useQueryClient();
  const {history:homeHistory,day}=useHomeHistory();
  const isOnline = useNetworkStatus();

  // Lane state & Persistence (Stage B0 / Slice A1 / Decision D1)
  const lastPlayedLaneSlug = usePlayStore((state) => state.lastPlayedLaneSlug);
  const setLastPlayedLaneSlug = usePlayStore((state) => state.setLastPlayedLaneSlug);
  const completedResults = usePlayStore((state) => state.completedResults);

  const [currentLane, setCurrentLane] = useState({
    slug: urlLane || lastPlayedLaneSlug || "everyday",
    name_key: urlLane ? urlLane.charAt(0).toUpperCase() + urlLane.slice(1) : "Everyday",
    accent_token: "violet",
  });
  const hasPlayedBefore = Object.keys(completedResults).length > 0;

  // Derive played lanes today
  const playedLanesToday = React.useMemo(() => {
    const list: string[] = [];
    if (completedResults) {
      for(const result of Object.values(completedResults)){
        const info=result as {lane?:string; closes?:string};
        if(info?.lane&&info.closes&&Date.parse(info.closes)>Date.now())list.push(info.lane);
      }
    }
    return Array.from(new Set(list));
  }, [completedResults,day]);

  // Screen state
  const [step, setStep] = useState<FlowStep>("lane_picker");
  const [pendingRequestId, setPendingRequestId] = useState<string | null>(null);
  const [ageGateOpen, setAgeGateOpen] = useState(false);
  const [exitDialogOpen, setExitDialogOpen] = useState(false);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<AnswerPayload[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<StoredPlayResult | null>(null);
  const [startTime, setStartTime] = useState<number>(0);
  const [isShareSheetOpen, setIsShareSheetOpen] = useState(false);
  const [shareFormat, setShareFormat] = useState<ShareFormat>("story");
  const [pushPromptOpen, setPushPromptOpen] = useState(false);

  // NX-04: Prompt push permission right after first Drop submission
  useEffect(() => {
    if (step !== "reveal") return;
    try {
      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "default" &&
        localStorage.getItem("oddly_push_prompt_dismissed") !== "true"
      ) {
        const t = setTimeout(() => setPushPromptOpen(true), 1200);
        return () => clearTimeout(t);
      }
    } catch {
      // ignore
    }
  }, [step]);

  // Initial 18+ Gate Check
  useEffect(() => {
    if (typeof window !== "undefined") {
      if (!isAdultConfirmed()) {
        setAgeGateOpen(true);
      } else {
        setStep("lane_picker");
      }
    }
  }, []);

  // Fetch runtime configuration (including degradation level)
  const { data: publicConfig } = useQuery({
    queryKey: ["public-config"],
    queryFn: () => api.config.getPublic().catch(() => null),
    staleTime: 60 * 1000,
  });

  const degradationLevel: DegradationLevel =
    (publicConfig?.degradation_level as DegradationLevel) || "L0";

  // Fetch today's drop for active lane (P10V.21)
  const { data: dropData, isLoading: isDropLoading, isError: isDropError, refetch: refetchDrop } = useQuery({
    queryKey: ["today-drop", currentLane.slug],
    queryFn: async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      try {
        const res = await api.drops.getToday(currentLane.slug);
        return res;
      } finally {
        clearTimeout(timeoutId);
      }
    },
    staleTime: 60 * 1000,
    retry: 1,
  });

  useEffect(()=>{
    if((step==="lane_picker"||step==="landing") && dropData?.closes_at && Date.parse(dropData.closes_at)<=Date.now()){
      void refetchDrop();
      void cache.invalidateQueries({queryKey:["lanes-catalogue"]});
    }
  },[day,step,dropData?.closes_at,cache,refetchDrop]);
  const analyticsConsent=useAnalyticsConsent();
  useEffect(()=>{
    if(!analyticsConsent || !dropData?.id || dropData.is_resting || !dropData.questions?.length) return;
    if(step==="lane_picker" || step==="landing") sendContentSignal({action:"drop",id:dropData.id,stage:"exposed"});
    if(step==="question") sendContentSignal({action:"drop",id:dropData.id,stage:"started"});
  },[analyticsConsent,step,dropData?.id,dropData?.is_resting,dropData?.questions?.length]);
  const draftCount=dropData?.id ? getSavedDraft(dropData.id)?.length??0 : 0;
  const activeDropId = dropData?.id ?? `drop-${currentLane.slug}-today`;
  const dropStatus = dropData?.status ?? "live";
  const questions: QuestionData[] =
    dropData?.questions && Array.isArray(dropData.questions)
      ? (dropData.questions as unknown as QuestionData[])
      : [];

  const [useRhythm,setUseRhythm]=useState(false);
  const rhythm=React.useRef<Record<string,number>>({});
  const began=React.useRef<number|null>(null);
  const qid=questions[currentQuestionIndex]?.id;
  useEffect(()=>{
    if(!useRhythm||step!=="question"||!qid||exitDialogOpen)return;
    const frame=requestAnimationFrame(()=>{if(!document.hidden)began.current=performance.now()});
    const discard=()=>{began.current=null};
    document.addEventListener("visibilitychange",discard);
    return ()=>{cancelAnimationFrame(frame);discard();document.removeEventListener("visibilitychange",discard)};
  },[qid,step,useRhythm,exitDialogOpen]);
  const saveResult=React.useCallback((result:StoredPlayResult)=>saveCompletedResult(activeDropId,{...result,lane:currentLane.slug,closes:dropData?.closes_at}),[activeDropId,currentLane.slug,dropData?.closes_at]);
  const resume=React.useRef(false);
  useEffect(()=>{
    if(!resume.current||step!=="question"||!dropData?.id||!questions.length)return;
    resume.current=false;
    const draft=getSavedDraft(dropData.id)?.filter(a=>questions.some(q=>q.id===a.question_id))??[];
    setAnswers(draft);
    const next=questions.findIndex(q=>!draft.some(a=>a.question_id===q.id));
    setCurrentQuestionIndex(next===-1?questions.length-1:next);
    if(next===-1)setStep("review");
  },[step,dropData]);
  // Restore completed state, or replay pending submission on load (R1.5)
  useEffect(() => {
    if (dropData?.id) {
      const completed = getCompletedResult<StoredPlayResult>(activeDropId);
      if (completed) {
        setSubmissionResult(completed);
        return;
      }

      // Replay pending submission on app open or reconnect (R1.5)
      const pending = getPendingSubmission(activeDropId);
      if (pending && isOnline) {
        api.submissions
          .create({
            drop_id: pending.drop_id,
            answers: pending.answers,
            duration_ms: pending.timing_ms,
            request_id: pending.request_id,
          })
          .then((res) => {
            clearPendingSubmission(activeDropId);
            clearDraft(activeDropId);
            const restored = buildStoredPlayResult(
              res.submission_id ?? res.request_id ?? "",
              res.match as any,
              res.oddness as any,
              true,
              (res as any).is_early
            );
            saveResult(restored);
            setSubmissionResult(restored);
          })
          .catch(() => {});
        return;
      }


    }
  }, [activeDropId, isOnline,saveResult]);

  // Background polling for provisional match upgrades & Mode B status (P5.10, Architecture Sec 6.3)
  const { isPolling: isMatchPolling, pollNow: pollMatchNow } = useResultPolling({
    dropId: activeDropId,
    requestId: pendingRequestId || undefined,
    enabled: Boolean(
      dropData?.id && ((step === "reveal" && submissionResult?.submission_id) || step === "pending_mode_b")
    ),
    isModeBPending: step === "pending_mode_b",
    degradationLevel,
    onResult: (updated) => {
      if (!submissionResult || !("match" in updated)) return;
      const next = buildStoredPlayResult(submissionResult.submission_id, updated.match,
        updated.oddness, true);
      saveResult(next);
      setSubmissionResult(next);
    },
    onModeBPersisted: (status) => {
      if (status.status === "persisted") {
        const persistedResult = buildStoredPlayResult(
          status.submission_id || pendingRequestId || "",
          status.match as any,
          status.oddness as any,
          false,
          (status as any).is_early
        );
        saveResult(persistedResult);
        setSubmissionResult(persistedResult);
        setStep("reveal");
      }
    },
  });

  useEffect(() => {
    if (step === "reveal" && dropData?.id && submissionResult?.submission_id) void pollMatchNow();
  }, [step, dropData?.id, submissionResult?.submission_id, pollMatchNow]);

  // Handle Play CTA
  const handleStartPlay = () => {
    if (!isAdultConfirmed()) {
      setAgeGateOpen(true);
      return;
    }
    beginQuestionFlow();
  };

  const beginQuestionFlow = () => {
    feedback.playSound("chime");
    setStartTime(Date.now());
    // Auto-initialize guest profile in background with confirmed age
    api.identity.createGuest().catch(() => {});
    resume.current=true;
    setStep("question");
  };

  const handleAgeConfirm = async () => {
    await api.identity.createGuest();
    setAdultConfirmed();
    setAgeGateOpen(false);
    setStep("lane_picker");
  };

  const handleSelectLane = (lane: LaneSummary, mode?: "play" | "view_twin") => {
    setCurrentLane({
      slug: lane.slug,
      name_key: lane.name_key,
      accent_token: lane.accent_token,
    });
    setLastPlayedLaneSlug(lane.slug);
    setCurrentQuestionIndex(0);setAnswers([]);setSubmissionResult(null);rhythm.current={};
    if (mode === "view_twin") {
      const stored=Object.values(completedResults).find(r=>(r as {lane?:string})?.lane===lane.slug&&Date.parse((r as {closes:string}).closes)>Date.now()) as StoredPlayResult|undefined;
      if (stored) {
        setSubmissionResult(stored);
        setStep("reveal");
        return;
      }
    }
    handleStartPlay();
  };

  const handleUnder18 = () => {
    setAgeGateOpen(false);
    setStep("under_18");
  };

  const handleAnswer = (ans: AnswerPayload) => {
    if(useRhythm&&began.current!==null){
      const ms=Math.round(performance.now()-began.current);
      if(ms>=250&&ms<=30000)rhythm.current[ans.question_id]=ms;
      else delete rhythm.current[ans.question_id];
    }
    setAnswers((prev) => {
      const existingIdx = prev.findIndex((a) => a.question_id === ans.question_id);
      let updated: AnswerPayload[];
      if (existingIdx >= 0) {
        updated = [...prev];
        updated[existingIdx] = ans;
      } else {
        updated = [...prev, ans];
      }
      saveDraft(activeDropId, updated);
      return updated;
    });
  };

  const handleNextQuestion = () => {
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex((prev) => prev + 1);
    } else {
      setStep("review");
    }
  };

  const handlePrevQuestion = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex((prev) => prev - 1);
    } else {
      setExitDialogOpen(true);
    }
  };

  const handleSubmit = async () => {
    if (!isOnline) {
      toast("Please connect to the internet to submit your choices.", "error");
      return;
    }

    setIsSubmitting(true);
    const durationMs = startTime > 0 ? Date.now() - startTime : 35000;
    const requestId = generateRequestId();

    // Persist pending submission immediately before network dispatch (R1.5)
    savePendingSubmission({
      drop_id: activeDropId,
      player_id: "current_player",
      request_id: requestId,
      timing_ms: durationMs,
      answers,
      created_at: Date.now(),
    });

    try {
      const res = await api.submissions.create({
        drop_id: activeDropId,
        answers,
        duration_ms: durationMs, rhythm:useRhythm?rhythm.current:undefined,
        request_id: requestId,
      });

      // Mode B async acceptance handling (Architecture Sec 6.1 & P5.10)
      if ((res as any).mode === "async") {
        setPendingRequestId(requestId);
        clearDraft(activeDropId);
        setStep("pending_mode_b");
        return;
      }

      const processedResult = buildStoredPlayResult(
        res.submission_id ?? res.request_id ?? "",
        res.match as any,
        res.oddness as any,
        true,
        (res as any).is_early
      );

      clearPendingSubmission(activeDropId);
      saveResult(processedResult);
      clearDraft(activeDropId);
      setSubmissionResult(processedResult);
      void cache.invalidateQueries({queryKey:["home-history"]});
      setStep("searching");
    } catch {
      // Offline honest state (Rule 36 / P10V.01): do not fabricate mock result!
      // Pending submission is preserved in local storage and will replay upon reconnect.
      toast("Answers saved on device. Reconnecting to find your twin...", "info");
      setStep("landing");
    } finally {
      setIsSubmitting(false);
    }
  };

  // 1. Under-18 Exclusion Screen
  if (step === "under_18") {
    return <Under18Screen onBack={() => setStep("landing")} />;
  }

  // 2. Question Play Screen (S3) or Honest Resting / Error / Loading States (P10V.21)
  if (step === "question") {
    if (isDropLoading) {
      return (
        <div className="min-h-screen bg-cream flex flex-col justify-center items-center p-4">
          <div className="bg-paper border-[2.5px] border-ink shadow-sticker rounded-l p-6 max-w-md w-full text-center space-y-4 animate-pulse">
            <div className="h-6 w-32 bg-paper/60 rounded-pill mx-auto border-[1.5px] border-ink" />
            <p className="font-display text-sm font-bold text-muted">Loading today&apos;s 5 questions...</p>
          </div>
        </div>
      );
    }

    if (isDropError) {
      return (
        <div className="min-h-screen bg-cream flex flex-col justify-center items-center p-4">
          <div className="bg-paper border-[2.5px] border-ink shadow-sticker rounded-l p-6 max-w-md w-full text-center space-y-4">
            <AlertCircle className="w-8 h-8 text-coral mx-auto stroke-[2.5]" />
            <h2 className="font-display text-xl font-extrabold text-ink">Could Not Load Drop</h2>
            <p className="text-xs text-muted">
              We couldn&apos;t reach today&apos;s questions for {currentLane.name_key}. Please check your connection and retry.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => refetchDrop()}
                className="px-4 py-2 bg-sun text-ink font-display text-xs font-bold rounded-pill border-[2px] border-ink shadow-sticker sticker-press flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={() => setStep("lane_picker")}
                className="px-4 py-2 bg-paper text-ink font-display text-xs font-bold rounded-pill border-[2px] border-ink shadow-sticker sticker-press"
              >
                Pick Lane
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (dropData?.is_resting || (dropData?.status as string) === "resting" || questions.length === 0) {
      return (
        <div className="min-h-screen bg-cream flex flex-col justify-center items-center p-4">
          <div className="bg-paper border-[2.5px] border-ink shadow-sticker rounded-l p-6 max-w-md w-full text-center space-y-4">
            <h2 className="font-display text-xl font-extrabold text-ink">This Lane is Resting Today</h2>
            <p className="text-xs text-muted">
              {(dropData as any)?.message || "Today's 5 picks are resting. Fresh questions drop daily at 07:00 IST."}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setStep("lane_picker")}
                className="px-4 py-2 bg-sun text-ink font-display text-xs font-bold rounded-pill border-[2px] border-ink shadow-sticker sticker-press"
              >
                Choose Another Lane
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (questions[currentQuestionIndex]) {
      const currentQ = questions[currentQuestionIndex];
      const currentAns = answers.find((a) => a.question_id === currentQ.id);

      return (
        <>
          <OfflineBanner isOnline={isOnline} />
          <QuestionScreen
            question={currentQ}
            currentIndex={currentQuestionIndex}
            totalQuestions={questions.length}
            currentAnswer={currentAns}
            answers={answers}
            onAnswer={handleAnswer}
            onNext={handleNextQuestion}
            onBack={handlePrevQuestion}
            onExit={() => setExitDialogOpen(true)}
            onJumpToIndex={(idx) => setCurrentQuestionIndex(idx)}
          />
          <ExitConfirmDialog
            open={exitDialogOpen}
            onOpenChange={setExitDialogOpen}
            onConfirmExit={() => {
              setExitDialogOpen(false);
              setStep("landing");
            }}
          />
        </>
      );
    }
  }

  // 3. Final Review Screen (S4)
  if (step === "review") {
    return (
      <>
        <OfflineBanner isOnline={isOnline} />
        <ReviewScreen
          questions={questions}
          answers={answers}
          isSubmitting={isSubmitting}
          isOnline={isOnline}
          onJumpToQuestion={(idx) => {
            setCurrentQuestionIndex(idx);
            setStep("question");
          }}
          onSubmit={handleSubmit}
          onBack={() => {
            setCurrentQuestionIndex(questions.length - 1);
            setStep("question");
          }}
        />
      </>
    );
  }

  // 4. Searching Radar Screen (S5: 2.0s duration)
  if (step === "searching") {
    return <SearchMapAnimation onComplete={() => setStep("reveal")} />;
  }

  // 4.5. Mode B Pending Screen (S5.5 / R1.5)
  if (step === "pending_mode_b") {
    return (
      <WidgetErrorBoundary>
        <ModeBPendingScreen
          requestId={pendingRequestId || undefined}
          isPolling={isMatchPolling}
          onCheckStatus={pollMatchNow}
          onHome={() => setStep("lane_picker")}
        />
      </WidgetErrorBoundary>
    );
  }

  // 5. Twin Reveal Screen (S6)
  if(step==="reveal"&&submissionResult?.waiting){
    return <main className="max-w-xl mx-auto p-5 space-y-6">
      <h1 className="font-display font-bold text-3xl">Your five are in.</h1>
      <p>{dropData?.closes_at && Date.parse(dropData.closes_at) < Date.now()
        ? "This Drop ended without an eligible Twin. Try another lane or come back for the next five."
        : "No eligible match yet. We’ll keep checking while the Drop is open. Try a prediction or another lane."}</p>
      {dropData?.id&&<Discovery key={dropData.id} id={dropData.id} onRefresh={pollMatchNow}/>}
      <Button onClick={()=>setStep("lane_picker")}>Explore another lane</Button>
    </main>;
  }
  if (step === "reveal" && submissionResult) {
    return (
      <WidgetErrorBoundary>
        <OfflineBanner isOnline={isOnline} />
        {degradationLevel !== "L0" && (
          <div className="max-w-md mx-auto pt-2 px-4 flex justify-end">
            <FreshnessLabel isStale timestamp={Date.now()} />
          </div>
        )}
        <TwinRevealScreen
          activities={dropData?.id?<Discovery key={dropData.id} id={dropData.id} onRefresh={pollMatchNow}/>:undefined}
          match={submissionResult.match}
          oddnessTier={submissionResult.oddness.tier}
          lane={{
            name: currentLane.name_key,
            slug: currentLane.slug,
            accent: currentLane.accent_token,
          }}
          onSeeOddness={() => setStep("oddness")}
          onShare={() => {
            setShareFormat("story");
            setIsShareSheetOpen(true);
          }}
          onClose={() => setStep("lane_picker")}
        />
        <ShareSheet
          isOpen={isShareSheetOpen}
          onClose={() => setIsShareSheetOpen(false)}
          dropId={activeDropId}
          laneSlug={currentLane.slug}
          laneName={currentLane.name_key}
          laneAccent={currentLane.accent_token}
          defaultFormat={shareFormat}
        />
        <PushPermissionPrompt
          open={pushPromptOpen}
          onOpenChange={setPushPromptOpen}
        />
      </WidgetErrorBoundary>
    );
  }

  // 6. Oddness Screen (S7)
  if (step === "oddness" && submissionResult) {
    return (
      <WidgetErrorBoundary>
        <OfflineBanner isOnline={isOnline} />
        {degradationLevel !== "L0" && (
          <div className="max-w-md mx-auto pt-2 px-4 flex justify-end">
            <FreshnessLabel isStale timestamp={Date.now()} />
          </div>
        )}
        <OddnessScreen
          oddness={submissionResult.oddness}
          onBackToTwin={() => setStep("reveal")}
          onShare={() => {
            setShareFormat("square");
            setIsShareSheetOpen(true);
          }}
          onChallenge={() => {
            setShareFormat("link");
            setIsShareSheetOpen(true);
          }}
          onHome={() => setStep("lane_picker")}
        />
        <ShareSheet
          isOpen={isShareSheetOpen}
          onClose={() => setIsShareSheetOpen(false)}
          dropId={activeDropId}
          laneSlug={currentLane.slug}
          laneName={currentLane.name_key}
          laneAccent={currentLane.accent_token}
          defaultFormat={shareFormat}
        />
        <PushPermissionPrompt
          open={pushPromptOpen}
          onOpenChange={setPushPromptOpen}
        />
      </WidgetErrorBoundary>
    );
  }

  // 7. Daily Drop home
  const latestPlay=Object.values(completedResults).find(value=>{
    const item=value as {lane?:string;closes?:string};
    return item?.lane===currentLane.slug && item.closes && Date.parse(item.closes)>Date.now();
  }) as StoredPlayResult|undefined;
  const paired=latestPlay?.match?.is_mutual && latestPlay.match.is_provisional===false;
  const headline=draftCount?"Pick up where you left off.":paired?"Meet your Twin.":playedLanesToday.length?"Your five are in.":null;
  const intro=draftCount?"Resume your saved answers in this lane.":paired?"Open your result to compare picks and choose Keep.":latestPlay?.waiting?"Pairing is still open. Try a prediction while you wait.":playedLanesToday.length?"Check your closest match or play another lane. Final pairing at 7 AM IST.":"Answer five questions. Discover who thinks like you.";
  return (
    <main className="min-h-screen flex flex-col justify-between select-none overflow-x-hidden">
      <div className="sticky top-0 z-30 md:hidden"><TopBar streak={homeHistory?.streak.current} longestStreak={homeHistory?.streak.longest} /></div>
      <OfflineBanner isOnline={isOnline} />
      <DegradationBanner level={degradationLevel} />

      <Page
        variant="fluid"
        lane={currentLane.slug}
        className="flex-1 max-w-6xl md:py-10"
      >
        <section className="grid grid-cols-[54%_46%] sm:grid-cols-[62%_38%] items-center mb-6 md:mb-10">
          <div>
            <div className="flex items-center -my-2"><p className="font-display text-[10px] sm:text-xs font-extrabold uppercase tracking-widest">Daily Drop &middot; 7 AM IST</p><TicketDesk/></div>
            <h1 className={headline ? "font-display text-2xl sm:text-4xl lg:text-5xl tracking-tight font-extrabold leading-tight" : "font-display text-[clamp(28px,10vw,56px)] sm:text-[clamp(38px,6vw,64px)] tracking-tight font-extrabold leading-none"}>
              {headline ?? <WaitHeadline/>}
            </h1>
          </div>
          <div className="sm:row-span-2 grid"><SharedPick/></div>
          <p className="col-span-2 sm:col-span-1 mt-2 text-sm sm:text-lg">{intro}</p>
        </section>
        <div className="relative z-[3] pointer-events-none [&_button]:pointer-events-auto [&_a]:pointer-events-auto [&_summary]:pointer-events-auto [&_label]:pointer-events-auto [&_input]:pointer-events-auto">
        <LanePicker
          selectedSlug={currentLane.slug}
          draftCount={draftCount}
          playedLanesToday={playedLanesToday}
          onSelectLane={handleSelectLane}
        />
        <div className="mt-6 grid sm:grid-cols-2 gap-4 sm:gap-6"><Inbox/>
          <details className="group">
            <summary className={deskAction+" list-none [&::-webkit-details-marker]:hidden"}><DeskSketch kind="settings"/>Matching preferences{useRhythm?" (rhythm on)":""}<span aria-hidden="true" className="ml-auto text-xl group-open:rotate-45">+</span></summary>
            <label className="flex items-center gap-3 p-3 min-h-[44px] text-sm">
              <input type="checkbox" className="size-5 shrink-0 accent-violet" checked={useRhythm} onChange={e=>setUseRhythm(e.target.checked)}/>
              <span><strong>Use my answer rhythm for close ties</strong><br/>Optional for this visit. Similar timing can break ties. Speed earns no points. Times clear after pairing.</span>
            </label>
          </details>
          <details className="group">
            <summary className={deskAction+" list-none [&::-webkit-details-marker]:hidden"}><DeskSketch kind="help"/>How it works<span aria-hidden="true" className="ml-auto text-xl group-open:rotate-45">+</span></summary>
            <p className="p-3 text-sm">Pick a lane and answer five questions. Your closest match can change until pairing at 7 AM IST. If you get a mutual Twin, you can both choose Keep to start an Orbit.</p>
          </details>
        </div>
        <HomeNxCards/>
        </div>
        <FirstRunConsentBanner />
      </Page>

      {/* Footer */}
      <footer className="relative z-20 text-center pb-6 px-4 space-y-2">
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-caption font-bold font-display text-muted">
          <button type="button" onClick={() => router.push("/about")} className="min-h-[44px] px-2 hover:text-ink cursor-pointer">
            About
          </button>
          {publicConfig?.features?.meme_lab === true && (
            <>
              <span>•</span>
              <button type="button" onClick={() => router.push("/memes/new")} className="min-h-[44px] px-2 hover:text-ink cursor-pointer">
                Meme Lab
              </button>
            </>
          )}
          <span>•</span>
          <button type="button" onClick={() => router.push("/history")} className="min-h-[44px] px-2 hover:text-ink cursor-pointer">
            Archive
          </button>
          <span>•</span>
          <button type="button" onClick={() => router.push("/me")} className="min-h-[44px] px-2 hover:text-ink cursor-pointer">
            Settings
          </button>
          <span>•</span>
          <button type="button" onClick={() => router.push("/privacy")} className="min-h-[44px] px-2 hover:text-ink cursor-pointer">
            Privacy
          </button>
          <span>•</span>
          <button type="button" onClick={() => router.push("/terms")} className="min-h-[44px] px-2 hover:text-ink cursor-pointer">
            Terms
          </button>
          <span>•</span>
          <button type="button" onClick={() => router.push("/numbers")} className="min-h-[44px] px-2 hover:text-ink cursor-pointer">
            Numbers
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <StatusDotLink />
          <p className="text-[11px] font-body text-muted">
            A daily game of coincidences &amp; human connection
          </p>
        </div>
      </footer>

      {/* Age Gate Modal */}
      <AgeGateModal
        open={ageGateOpen}
        onOpenChange={setAgeGateOpen}
        onConfirm={handleAgeConfirm}
        onUnder18={handleUnder18}
      />


    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-cream flex items-center justify-center font-display font-bold text-ink">
          <BrandMark size={52}/><span className="sr-only">Loading OmeTwin...</span>
        </div>
      }
    >
      <HomePageInner />
    </Suspense>
  );
}
