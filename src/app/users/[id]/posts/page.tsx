import { getAdminFirestore } from '@/lib/firebase-server';
import { COLLECTIONS } from '@/lib/collections';
import { UserPostsClient } from './user-posts-client';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function UserPostsPage({ params }: PageProps) {
  const { id: userId } = await params;
  const db = await getAdminFirestore();

  // Fetch user name for the header
  const userDoc = await db.collection(COLLECTIONS.USERS).doc(userId).get();
  const userName = userDoc.exists
    ? (userDoc.data()?.name || userDoc.data()?.username || 'User')
    : 'User';

  return <UserPostsClient userId={userId} userName={userName} />;
}
