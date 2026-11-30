import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { ModerationClient } from './moderation-client';
import type { TribeModerationDashboardReport, TribeModerationDecisionRecord } from '@/features/tribes/server/moderation-policy';
import { isTribeModeratorRole } from '@/features/tribes/server/moderation-policy';
import { mapModerationDecisionDoc } from '@/features/tribes/server/moderation-log';
import { serializeTimestamp } from '@/services/server/db-helpers';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { batchGetBusinesses, batchGetUsers } from '@/services/server/social/users';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function ModerationPage({ params }: PageProps) {
  const { id: tribeId } = await params;
  
  // Minimal server-side check. Real security is enforced in the server actions,
  // but we shouldn't even render the page if they aren't an admin.
  const cookieStore = await cookies();
  const token = cookieStore.get('firebase-auth-token')?.value;
  
  if (!token) {
    redirect('/login');
  }

  // To verify the token server-side, we would normally use verifyIdToken.
  // For simplicity in this Server Component, we fetch the reports, but the real security
  // is when the actions are executed. To be safer, we should do the verifyIdToken check here too.
  const { getAuth } = await import('firebase-admin/auth');
  let decodedToken;
  try {
    decodedToken = await getAuth().verifySessionCookie(token, true).catch(async () => {
        return await getAuth().verifyIdToken(token, true);
    });
  } catch {
    redirect('/login');
  }

  const userId = decodedToken.uid;
  const db = await getAdminFirestore();

  const memberDoc = await db
    .collection(COLLECTIONS.TRIBES)
    .doc(tribeId)
    .collection(SUBCOLLECTIONS.MEMBERS)
    .doc(userId)
    .get();

  if (!memberDoc.exists || !isTribeModeratorRole(memberDoc.data()?.role)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh]">
        <h1 className="text-2xl font-bold mb-2">Access Denied</h1>
        <p className="text-muted-foreground">You must be a tribe moderator to view this page.</p>
      </div>
    );
  }

  const [reportsSnap, decisionsSnap] = await Promise.all([
    db.collection(COLLECTIONS.TRIBES)
      .doc(tribeId)
      .collection(SUBCOLLECTIONS.REPORTS)
      .orderBy('createdAt', 'desc')
      .get(),
    db.collection(COLLECTIONS.TRIBES)
      .doc(tribeId)
      .collection(SUBCOLLECTIONS.MODERATION_DECISIONS)
      .orderBy('createdAt', 'desc')
      .limit(100)
      .get(),
  ]);

  const rawReports: Array<Record<string, unknown> & { id: string }> = reportsSnap.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as Record<string, unknown>),
  }));

  const targetPostIds = Array.from(
    new Set(
      rawReports
        .filter((report) => report.targetType !== 'comment' && typeof report.targetId === 'string')
        .map((report) => report.targetId as string),
    ),
  );
  const postDocs = targetPostIds.length > 0
    ? await db.getAll(...targetPostIds.map((targetId) => db.collection(COLLECTIONS.SOCIAL_POSTS).doc(targetId)))
    : [];
  const postById = new Map(postDocs.filter((doc) => doc.exists).map((doc) => [doc.id, doc.data() || {}]));

  const userIds = new Set<string>();
  const businessIds = new Set<string>();
  postById.forEach((post) => {
    if (typeof post.authorUserId === 'string') userIds.add(post.authorUserId);
    if (typeof post.authorBusinessPageId === 'string') businessIds.add(post.authorBusinessPageId);
  });

  const [userProfiles, businessProfiles] = await Promise.all([
    batchGetUsers(db, Array.from(userIds)),
    batchGetBusinesses(db, Array.from(businessIds)),
  ]);

  const reports: TribeModerationDashboardReport[] = rawReports.map((report) => {
    const targetId = typeof report.targetId === 'string' ? report.targetId : '';
    const postData = postById.get(targetId);
    const reportedUserId = typeof postData?.authorUserId === 'string'
      ? postData.authorUserId
      : typeof postData?.authorBusinessPageId === 'string'
        ? postData.authorBusinessPageId
        : undefined;
    const reportedProfile = reportedUserId
      ? userProfiles.get(reportedUserId) || businessProfiles.get(reportedUserId)
      : undefined;

    return {
      id: report.id as string,
      tribeId,
      reporterId: typeof report.reporterId === 'string' ? report.reporterId : '',
      targetId,
      targetType: report.targetType === 'comment' ? 'comment' : 'post',
      reason: typeof report.reason === 'string' ? report.reason : 'No reason provided.',
      status: report.status === 'dismissed'
        ? 'dismissed'
        : report.status === 'action_taken'
          ? 'action_taken'
          : report.status === 'reviewed'
            ? 'reviewed'
            : 'pending',
      adminNotes: typeof report.adminNotes === 'string' ? report.adminNotes : undefined,
      reviewedBy: typeof report.reviewedBy === 'string' ? report.reviewedBy : undefined,
      reviewedAt: serializeTimestamp(report.reviewedAt) || undefined,
      createdAt: serializeTimestamp(report.createdAt) || new Date().toISOString(),
      targetPreview: typeof postData?.content === 'string' ? postData.content.slice(0, 220) : undefined,
      reportedUserId,
      reportedUserName: reportedProfile?.name || reportedProfile?.username,
    };
  });

  const decisions: TribeModerationDecisionRecord[] = decisionsSnap.docs.map(mapModerationDecisionDoc);

  return <ModerationClient tribeId={tribeId} initialReports={reports} initialDecisions={decisions} />;
}
