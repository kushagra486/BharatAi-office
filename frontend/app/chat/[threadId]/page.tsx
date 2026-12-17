import { ChatPage } from '@/components/chat/ChatPage';

export default function ChatThreadPage({ params }: { params: { threadId: string } }) {
  return <ChatPage threadId={params.threadId} />;
}
