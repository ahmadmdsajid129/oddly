import { createOddlyClient, OddlyApiClient } from "@oddly/api-client";
import type { AnswerPayload } from "@oddly/shared";

const getBaseUrl = (): string => {
  if (typeof window !== "undefined") {
    // In browser: use relative URL so Next.js rewrites /v1/* to Fastify backend
    return "";
  }
  return process.env.API_URL || "http://localhost:4000";
};

export const rawClient: OddlyApiClient = createOddlyClient({
  baseUrl: getBaseUrl(),
});

// Convenient domain-namespaced wrappers matching play flow patterns
export const api = {
  time: {
    get: () => rawClient.getServerTime(),
  },
  config: {
    getPublic: () => rawClient.getPublicConfig(),
  },
  drops: {
    getToday: (laneSlug?: string) => rawClient.getTodayDrop(laneSlug),
    getByDate: (date: string) => rawClient.getDropByDate(date),
  },
  lanes: {
    list: () => rawClient.getLanes(),
    get: (idOrSlug: string) => rawClient.getLane(idOrSlug),
    expressInterest: (laneId: string, consent = true) => rawClient.expressLaneInterest(laneId, consent),
    getPrefs: () => rawClient.getLanePrefs(),
    updatePrefs: (prefs: { lane_id: string; notify: boolean }[]) => rawClient.updateLanePrefs(prefs),
  },
  identity: {
    createGuest: async () => {
      let did = "did_guest";
      if (typeof window !== "undefined") {
        try {
          did = localStorage.getItem("oddly_did") || "";
          if (!did) {
            did = "did_" + crypto.randomUUID();
            localStorage.setItem("oddly_did", did);
          }
        } catch {
          // ignore
        }
      }
      const res = await rawClient.registerGuest({ did, age_confirmed: true });
      if (typeof window !== "undefined" && res?.player_id) {
        try {
          localStorage.setItem("oddly_player_id", res.player_id);
          if(res.did)localStorage.setItem("oddly_did",res.did);
        } catch {
          // ignore
        }
      }
      return res;
    },
    confirmAge: async () => {
      let did = "";
      if (typeof window !== "undefined") {
        try {
          did = localStorage.getItem("oddly_did") || "";
        } catch {}
      }
      return rawClient.confirmAge(did ? { did } : undefined);
    },
    getMe: () => rawClient.getMe(),
  },
  submissions: {
    create: async (
      data: {
        drop_id: string;
        answers: AnswerPayload[];
        duration_ms?: number;
        rhythm?:Record<string,number>;
        request_id: string;
        player_id?: string;
      },
      maxRetries = 2
    ): Promise<Awaited<ReturnType<typeof rawClient.submitAnswers>>> => {
      let resolvedPlayerId = data.player_id;
      if (!resolvedPlayerId && typeof window !== "undefined") {
        try {
          resolvedPlayerId = localStorage.getItem("oddly_player_id") || undefined;
        } catch {
          // ignore
        }
      }
      if (!resolvedPlayerId) {
        try {
          const guest = await api.identity.createGuest();
          resolvedPlayerId = guest?.player_id;
        } catch {
          // ignore; backend validation will reject if still missing
        }
      }

      let attempt = 0;
      while (true) {
        try {
          return await rawClient.submitAnswers({
            drop_id: data.drop_id,
            player_id: resolvedPlayerId || "guest",
            request_id: data.request_id,
            timing_ms: data.duration_ms, rhythm:data.rhythm,
            answers: data.answers,
          });
        } catch (err: unknown) {
          const error = err as { status?: number; statusCode?: number; error?: string };
          const status = error?.status || error?.statusCode;
          // Handle 409 CONCURRENT_REQUEST by waiting briefly with jitter and replaying with same request_id (R1-PATCH Item 4)
          if ((status === 409 || error?.error === "CONCURRENT_REQUEST") && attempt < maxRetries) {
            attempt++;
            const jitterMs = 500 + Math.floor(Math.random() * 500);
            await new Promise((resolve) => setTimeout(resolve, jitterMs));
            continue;
          }
          throw err;
        }
      }
    },
    getStatus: (requestId: string) => rawClient.getSubmissionStatus(requestId),
  },
  results: {
    get: (dropId: string) => rawClient.getResults(dropId),
    getWithEtag: (dropId: string, etag?: string) => rawClient.getResultsWithEtag(dropId, etag),
  },
  content: {
    get: (locale = "en") => rawClient.getContent(locale),
  },
  pages: {
    get: (slug: string) => rawClient.getPage(slug),
  },
  cards: {
    get: (
      dropId: string,
      format?: "story" | "square" | "link",
      theme?: "dark" | "light" | "mythic"
    ) => rawClient.getCard(dropId, format, theme),
  },
  shares: {
    create: (dropId: string) => rawClient.createShare(dropId),
    get: (shortId: string) => rawClient.getShare(shortId),
  },
  auth: {
    login: (idToken: string, turnstileToken?: string) =>
      rawClient.loginOAuth(idToken, turnstileToken),
    merge: (data: { guest_player_id?: string; guest_did?: string }) =>
      rawClient.mergeGuest(data),
    logout: () => rawClient.logout(),
    getSession: () => rawClient.getSession(),
    refresh: () => rawClient.refreshToken(),
  },
  history: {
    get: (params?: { limit?: number; offset?: number; lane?: string; date?:string }) =>
      rawClient.getHistory(params),
  },
  me: {
    getPreferences: () => rawClient.getPreferences(),
    updatePreferences: (prefs: Parameters<typeof rawClient.updatePreferences>[0]) =>
      rawClient.updatePreferences(prefs),
    exportData: () => rawClient.exportData(),
    deleteAccount: () => rawClient.deleteAccount(),
    getStreaks: () => rawClient.getStreaks(),
    collectorBadges: () => rawClient.getCollectorBadges(),
    shareCollectorBadge: (id: string) => rawClient.shareCollectorBadge(id),
    superTwin: (date?: string) => rawClient.getSuperTwin(date),
  },
  bonus: {
    get: (dropId: string) => rawClient.getBonusRound(dropId),
    submitAnswers: (roundId: string, answers: Record<string, string>) =>
      rawClient.submitBonusAnswers(roundId, answers),
    getResult: (roundId: string) => rawClient.getBonusResult(roundId),
  },
  reports: {
    submit: (data: Parameters<typeof rawClient.submitReport>[0]) =>
      rawClient.submitReport(data),
  },
  keeps: {
    create: (dropId: string) => rawClient.createKeep(dropId),
    getIncoming: () => rawClient.getIncomingKeeps(),
    respond: (id: string, decision: "accept" | "decline", dropDate?: string) =>
      rawClient.respondKeep(id, decision, dropDate),
  },
  orbits: {
    list: () => rawClient.getOrbits(),
    get: (id: string) => rawClient.getOrbit(id),
    subjectSync: (id: string) => rawClient.getOrbitSubjectSync(id),
    getDoors: (id: string) => rawClient.getOrbitDoors(id),
    startTrial: (id: string) => rawClient.startOrbitTrial(id),
    submitTrialAnswers: (
      id: string,
      answers: Array<{ prompt_id: string; choice: string }>,
      trialId?: string
    ) => rawClient.submitOrbitTrialAnswers(id, answers, trialId),
    confirmChat: (id: string) => rawClient.confirmChat(id),
    express: (id: string, expressionKey: string) =>
      rawClient.sendOrbitExpression(id, expressionKey),
    end: (id: string) => rawClient.endOrbit(id),
  },
  globe: {
    get: (lane?: string) => rawClient.getGlobe(lane),
  },
  telepathy: {
    get: (orbitId: string, dropDate?: string) => rawClient.getTelepathy(orbitId, dropDate),
    guess: (orbitId: string, guessedOption: string, dropDate?: string) =>
      rawClient.submitTelepathyGuess(orbitId, guessedOption, dropDate),
  },
  antitwin: {
    get: (dropId: string, sampleSize?: number, minPool?: number) =>
      rawClient.getAntiTwin(dropId, sampleSize, minPool),
  },
  events: {
    ingest: (
      events: Parameters<typeof rawClient.ingestEvents>[0],
      sessionId?: string
    ) => rawClient.ingestEvents(events, sessionId),
  },
  consents: {
    get: () => rawClient.getConsents(),
    update: (
      purpose: "analytics" | "personalisation",
      granted: boolean,
      policyVersion?: number
    ) => rawClient.updateConsent(purpose, granted, policyVersion),
  },
  memes: {
    getTemplates: () => rawClient.getMemeTemplates(),
    getCorner: () => rawClient.getMemeCorner(),
    submit: (data: Parameters<typeof rawClient.submitMemeCaption>[0]) =>
      rawClient.submitMemeCaption(data),
    getMySubmissions: () => rawClient.getMyMemeSubmissions(),
    rate: (submissionId: string, rating: "funny" | "not_for_me") =>
      rawClient.rateMeme(submissionId, rating),
    delete: (submissionId: string) => rawClient.deleteMemeSubmission(submissionId),
    getFeatured: () => rawClient.getFeaturedMemes(),
  },
  badges: {
    getMine: () => rawClient.getMyBadges(),
  },
  admin: {
    memes: {
      getCandidates: () => rawClient.getDropCandidates(),
      promoteCandidate: (submissionId: string, reason: string, targetDropDate?: string) =>
        rawClient.promoteDropCandidate(submissionId, reason, targetDropDate),
      approveCandidate: (submissionId: string, note: string) =>
        rawClient.approveDropCandidate(submissionId, note),
      rejectCandidate: (submissionId: string, reason: string) =>
        rawClient.rejectDropCandidate(submissionId, reason),
      takedown: (submissionId: string, reason: string, note?: string) =>
        rawClient.takedownMeme(submissionId, reason, note),
      moderate: (
        submissionId: string,
        action: "approve" | "reject" | "retire" | "takedown",
        reason: string,
        note?: string
      ) => rawClient.moderateMeme(submissionId, action, reason, note),
    },
  },
};

export const oddlyApi = rawClient;
