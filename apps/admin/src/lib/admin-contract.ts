export interface KpiMetric {
  value: number;
  delta: string;
  sparkline: number[];
  not_built?: boolean;
}

export interface InboxItem {
  id: string;
  severity: "danger" | "warn" | "info";
  title: string;
  age: string;
  href: string;
}

export interface LaneHealthRow {
  slug: string;
  status: string;
  tomorrow_scheduled: boolean;
  runway_days: number;
  players_today: number;
}

export interface QueueRow {
  name: string;
  waiting: number;
  active: number;
  failed: number;
  not_built?: boolean;
}

export interface AuditBrief {
  id: string;
  action: string;
  actor: string;
  at: string;
}

export interface AdminOverviewData {
  kpis: {
    players_today: KpiMetric;
    submissions_today: KpiMetric;
    provisional_twins: KpiMetric;
    open_reports: KpiMetric;
    held_text: KpiMetric;
    content_runway_days: KpiMetric;
  };
  inbox: InboxItem[];
  lanes: LaneHealthRow[];
  queues: QueueRow[];
  recent_audit: AuditBrief[];
  degraded_data?: boolean;
}

export interface AdminOverviewEnvelope {
  data: AdminOverviewData;
  page: {
    next_cursor: string | null;
    has_more: boolean;
  };
  meta: {
    request_id: string;
    generated_at: string;
  };
}
