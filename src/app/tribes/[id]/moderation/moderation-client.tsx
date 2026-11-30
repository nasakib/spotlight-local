'use client';

import { useState } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useToast } from '@/shared/hooks/use-toast';
import {
  banUserAction,
  dismissReportAction,
  escalateReportAction,
  overrideFalsePositiveAction,
  restoreContentAction,
  unlockContentAction,
  warnUserAction,
  type ModerationReport,
} from '@/app/pulse/actions/moderation';
import { Button } from '@/components/ui/button';
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Unlock,
  UserX,
} from 'lucide-react';
import type { TribeModerationDecisionRecord } from '@/features/tribes/server/moderation-policy';

type ReportActionFn = (idToken: string, tribeId: string, reportId: string, adminNotes?: string) => Promise<{
  success?: boolean;
  error?: string;
  decision?: TribeModerationDecisionRecord;
  reportStatus?: ModerationReport['status'];
}>;

type DecisionActionFn = (idToken: string, tribeId: string, decisionId: string, adminNotes?: string) => Promise<{
  success?: boolean;
  error?: string;
  decision?: TribeModerationDecisionRecord;
}>;

function formatConfidence(confidence?: number | null): string {
  if (typeof confidence !== 'number') return 'n/a';
  return `${Math.round(confidence * 100)}%`;
}

function getActionLabel(action: TribeModerationDecisionRecord['action']): string {
  switch (action) {
    case 'hide':
      return 'Hidden';
    case 'lock':
      return 'Locked';
    case 'quarantine':
      return 'Quarantined';
    case 'restore':
      return 'Restored';
    case 'unlock':
      return 'Unlocked';
    case 'override_false_positive':
      return 'False Positive';
    case 'dismiss_report':
      return 'Dismissed';
    case 'warn':
      return 'Warned';
    case 'ban':
      return 'Banned';
    case 'escalate':
      return 'Escalated';
    default:
      return 'No Action';
  }
}

export function ModerationClient({
  tribeId,
  initialReports,
  initialDecisions,
}: {
  tribeId: string;
  initialReports: ModerationReport[];
  initialDecisions: TribeModerationDecisionRecord[];
}) {
  const [reports, setReports] = useState<ModerationReport[]>(initialReports);
  const [decisions, setDecisions] = useState<TribeModerationDecisionRecord[]>(initialDecisions);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const { user } = useUser();
  const { toast } = useToast();

  const handleReportAction = async (reportId: string, actionFn: ReportActionFn, actionName: string) => {
    if (!user) return;
    setLoadingAction(reportId + actionName);
    try {
      const idToken = await user.getIdToken();
      const res = await actionFn(idToken, tribeId, reportId);
      if (res.success) {
        toast({ title: `Report ${actionName} successfully.` });
        setReports((prev) => prev.map((report) => (
          report.id === reportId
            ? { ...report, status: res.reportStatus || (actionName === 'dismissed' ? 'dismissed' : 'action_taken') }
            : report
        )));
        if (res.decision) {
          setDecisions((prev) => [res.decision!, ...prev]);
        }
      } else {
        toast({ title: res.error || `Failed to ${actionName} report`, variant: 'destructive' });
      }
    } catch {
      toast({ title: 'An error occurred.', variant: 'destructive' });
    } finally {
      setLoadingAction(null);
    }
  };

  const handleDecisionAction = async (decisionId: string, actionFn: DecisionActionFn, actionName: string) => {
    if (!user) return;
    setLoadingAction(decisionId + actionName);
    try {
      const idToken = await user.getIdToken();
      const res = await actionFn(idToken, tribeId, decisionId);
      if (res.success && res.decision) {
        toast({ title: `${actionName} completed.` });
        setDecisions((prev) => [res.decision!, ...prev]);
      } else {
        toast({ title: res.error || `Failed to ${actionName.toLowerCase()}`, variant: 'destructive' });
      }
    } catch {
      toast({ title: 'An error occurred.', variant: 'destructive' });
    } finally {
      setLoadingAction(null);
    }
  };

  const pendingReports = reports.filter(r => r.status === 'pending');
  const resolvedReports = reports.filter(r => r.status !== 'pending');
  const latestDecisionByContentId = new Map<string, TribeModerationDecisionRecord>();
  decisions.forEach((decision) => {
    if (!latestDecisionByContentId.has(decision.sourceContentId)) {
      latestDecisionByContentId.set(decision.sourceContentId, decision);
    }
  });

  return (
    <div className="w-full max-w-4xl mx-auto py-6 px-4">
      <div className="flex items-center gap-3 mb-8">
        <ShieldAlert className="h-8 w-8 text-primary" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Moderation Queue</h1>
          <p className="text-sm text-muted-foreground">Review reported tribe content and the automated decisions generated from AI and report signals.</p>
        </div>
      </div>

      <h2 className="text-lg font-semibold mb-4 border-b pb-2">Pending Reports ({pendingReports.length})</h2>
      {pendingReports.length === 0 ? (
        <p className="text-muted-foreground text-sm mb-8">No pending reports.</p>
      ) : (
        <div className="space-y-4 mb-8">
          {pendingReports.map(report => (
            <ReportCard
              key={report.id}
              report={report}
              loadingAction={loadingAction}
              onAction={handleReportAction}
              latestDecision={latestDecisionByContentId.get(report.targetId)}
            />
          ))}
        </div>
      )}

      <h2 className="text-lg font-semibold mb-4 border-b pb-2">Resolved Reports ({resolvedReports.length})</h2>
      {resolvedReports.length === 0 ? (
        <p className="text-muted-foreground text-sm">No resolved reports.</p>
      ) : (
        <div className="space-y-4 opacity-75">
          {resolvedReports.map(report => (
            <ReportCard
              key={report.id}
              report={report}
              loadingAction={loadingAction}
              onAction={handleReportAction}
              latestDecision={latestDecisionByContentId.get(report.targetId)}
              disabled
            />
          ))}
        </div>
      )}

      <h2 className="text-lg font-semibold mb-4 mt-10 border-b pb-2">Decision Log ({decisions.length})</h2>
      {decisions.length === 0 ? (
        <p className="text-muted-foreground text-sm">No automated or manual decisions have been logged yet.</p>
      ) : (
        <div className="space-y-4">
          {decisions.map((decision) => (
            <DecisionCard
              key={decision.id}
              decision={decision}
              isLatest={latestDecisionByContentId.get(decision.sourceContentId)?.id === decision.id}
              loadingAction={loadingAction}
              onRestore={handleDecisionAction}
              onUnlock={handleDecisionAction}
              onOverride={handleDecisionAction}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ReportCard({
  report,
  loadingAction,
  onAction,
  latestDecision,
  disabled = false,
}: {
  report: ModerationReport;
  loadingAction: string | null;
  onAction: (reportId: string, actionFn: ReportActionFn, actionName: string) => void;
  latestDecision?: TribeModerationDecisionRecord;
  disabled?: boolean;
}) {
  return (
    <div className="bg-card border rounded-xl p-5 shadow-sm">
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 className="font-semibold flex items-center gap-2">
            Target: <span className="text-primary capitalize">{report.targetType}</span>
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            Reported actor: {report.reportedUserName || report.reportedUserId || 'Unknown'} • Reason: <span className="capitalize">{report.reason}</span> • {new Date(report.createdAt).toLocaleString()}
          </p>
        </div>
        <div className="px-2 py-1 rounded-full text-xs font-semibold bg-muted uppercase">
          {report.status}
        </div>
      </div>

      <div className="bg-muted/50 p-4 rounded-lg mb-4 border border-border/50">
        <p className="text-xs font-bold uppercase text-muted-foreground mb-2">Reported Content Preview</p>
        <p className="text-sm whitespace-pre-wrap">{report.targetPreview || 'Preview unavailable for this content type.'}</p>
      </div>

      {latestDecision && (
        <div className="mb-4 rounded-lg border border-primary/15 bg-primary/5 p-4 text-sm">
          <div className="flex items-center gap-2 font-semibold text-primary">
            <Bot className="h-4 w-4" />
            Latest Decision: {getActionLabel(latestDecision.action)}
          </div>
          <p className="mt-2 text-muted-foreground">{latestDecision.reasonSummary}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            {latestDecision.decisionMode === 'automatic' ? 'Automatic' : 'Manual'} • AI confidence {formatConfidence(latestDecision.aiConfidence)} • {latestDecision.reportCount} report{latestDecision.reportCount === 1 ? '' : 's'}
          </p>
        </div>
      )}

      {!disabled && (
        <div className="flex flex-wrap gap-2 pt-2 border-t border-border/30">
          <Button 
            variant="outline" 
            size="sm" 
            disabled={!!loadingAction}
            onClick={() => onAction(report.id, dismissReportAction, 'dismissed')}
          >
            {loadingAction === report.id + 'dismissed' ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <CheckCircle2 className="h-4 w-4 mr-1.5 text-green-600" />}
            Dismiss
          </Button>
          <Button 
            variant="outline" 
            size="sm" 
            disabled={!!loadingAction || !report.reportedUserId}
            onClick={() => onAction(report.id, warnUserAction, 'warned')}
          >
            {loadingAction === report.id + 'warned' ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <AlertTriangle className="h-4 w-4 mr-1.5 text-yellow-600" />}
            Warn
          </Button>
          <Button 
            variant="destructive" 
            size="sm" 
            disabled={!!loadingAction || !report.reportedUserId}
            onClick={() => onAction(report.id, banUserAction, 'banned')}
          >
            {loadingAction === report.id + 'banned' ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <UserX className="h-4 w-4 mr-1.5" />}
            Ban
          </Button>
          <Button 
            variant="secondary" 
            size="sm" 
            className="ml-auto"
            disabled={!!loadingAction}
            onClick={() => onAction(report.id, escalateReportAction, 'escalated')}
          >
            {loadingAction === report.id + 'escalated' ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <ArrowUpRight className="h-4 w-4 mr-1.5" />}
            Escalate
          </Button>
        </div>
      )}
    </div>
  );
}

function DecisionCard({
  decision,
  isLatest,
  loadingAction,
  onRestore,
  onUnlock,
  onOverride,
}: {
  decision: TribeModerationDecisionRecord;
  isLatest: boolean;
  loadingAction: string | null;
  onRestore: (decisionId: string, actionFn: DecisionActionFn, actionName: string) => void;
  onUnlock: (decisionId: string, actionFn: DecisionActionFn, actionName: string) => void;
  onOverride: (decisionId: string, actionFn: DecisionActionFn, actionName: string) => void;
}) {
  const canRestore = isLatest && (decision.action === 'hide' || decision.action === 'quarantine');
  const canUnlock = isLatest && (decision.action === 'lock' || decision.action === 'quarantine');
  const canOverride = isLatest && decision.decisionMode === 'automatic' && (canRestore || canUnlock);

  return (
    <div className="bg-card border rounded-xl p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className="rounded-full bg-primary/10 px-3 py-1 text-primary">{getActionLabel(decision.action)}</span>
            <span className="rounded-full bg-muted px-3 py-1 text-xs uppercase">{decision.decisionMode}</span>
          </div>
          <p className="mt-3 text-sm font-medium">{decision.reasonSummary}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            Content ID: {decision.sourceContentId} • AI confidence {formatConfidence(decision.aiConfidence)} • {decision.reportCount} report{decision.reportCount === 1 ? '' : 's'}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {new Date(decision.createdAt).toLocaleString()} • {decision.triggerSource === 'manual' ? 'Moderator initiated' : `Triggered by ${decision.triggerSource}`}
          </p>
        </div>
        {isLatest && (
          <span className="rounded-full border border-primary/20 px-3 py-1 text-xs font-semibold text-primary">Current state</span>
        )}
      </div>

      <div className="mt-4 rounded-lg border border-border/40 bg-muted/40 p-4">
        <p className="text-xs font-bold uppercase text-muted-foreground mb-2">Audit Snapshot</p>
        <p className="text-sm whitespace-pre-wrap">{decision.contentPreview || 'Preview unavailable.'}</p>
      </div>

      {(canRestore || canUnlock || canOverride) && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-border/30 pt-4">
          {canRestore && (
            <Button
              variant="outline"
              size="sm"
              disabled={!!loadingAction}
              onClick={() => onRestore(decision.id, restoreContentAction, 'Restore')}
            >
              {loadingAction === decision.id + 'Restore' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-1.5 h-4 w-4" />}
              Restore Content
            </Button>
          )}
          {canUnlock && (
            <Button
              variant="outline"
              size="sm"
              disabled={!!loadingAction}
              onClick={() => onUnlock(decision.id, unlockContentAction, 'Unlock')}
            >
              {loadingAction === decision.id + 'Unlock' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Unlock className="mr-1.5 h-4 w-4" />}
              Unlock Comments
            </Button>
          )}
          {canOverride && (
            <Button
              variant="secondary"
              size="sm"
              disabled={!!loadingAction}
              onClick={() => onOverride(decision.id, overrideFalsePositiveAction, 'Override')}
            >
              {loadingAction === decision.id + 'Override' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-4 w-4" />}
              Mark False Positive
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
