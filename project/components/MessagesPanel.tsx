import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Send, Users, UserRound, Wifi, WifiOff, Info } from 'lucide-react-native';
import { useMessages } from '@/contexts/messages-context';
import { theme } from '@/constants/theme';

type Tab = 'staff' | 'patients';

function formatTime(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function ChatBubble({
  body,
  time,
  mine,
  senderName,
}: {
  body: string;
  time?: string;
  mine: boolean;
  senderName?: string;
}) {
  return (
    <View style={[styles.bubbleRow, mine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
      <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
        {!mine && senderName ? <Text style={styles.senderLabel}>{senderName}</Text> : null}
        <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{body}</Text>
        <Text style={[styles.bubbleTime, mine && styles.bubbleTimeMine]}>{formatTime(time)}</Text>
      </View>
    </View>
  );
}

interface MessagesPanelProps {
  defaultTab?: Tab;
}

export default function MessagesPanel({ defaultTab = 'staff' }: MessagesPanelProps) {
  const params = useLocalSearchParams<{ tab?: string }>();
  const {
    role,
    userId,
    peer,
    connected,
    staffMessages,
    patientThreads,
    patientMessages,
    activePatientId,
    openPatientThread,
    sendStaffMessage,
    sendPatientMessage,
    markStaffConversationRead,
    loadingStaff,
  } = useMessages();

  const [tab, setTab] = useState<Tab>(defaultTab);
  const [draft, setDraft] = useState('');
  const staffScrollRef = useRef<ScrollView>(null);
  const patientScrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (params.tab === 'patients' || params.tab === 'staff') {
      setTab(params.tab);
    }
  }, [params.tab]);

  const activeThread = patientThreads.find((t) => t.patientId === activePatientId);

  useEffect(() => {
    if (tab === 'staff') markStaffConversationRead();
  }, [tab, staffMessages.length, markStaffConversationRead]);

  useEffect(() => {
    staffScrollRef.current?.scrollToEnd({ animated: true });
  }, [staffMessages.length]);

  useEffect(() => {
    patientScrollRef.current?.scrollToEnd({ animated: true });
  }, [patientMessages.length, activePatientId]);

  const onSend = () => {
    if (!draft.trim()) return;
    if (tab === 'staff') {
      sendStaffMessage(draft);
    } else if (activeThread) {
      sendPatientMessage(activeThread.patientId, activeThread.patientName, draft);
    }
    setDraft('');
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={80}
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Messages</Text>
          <View style={styles.statusRow}>
            {connected ? <Wifi size={12} color="#10b981" /> : <WifiOff size={12} color="#94a3b8" />}
            <Text style={styles.statusText}>
              {connected ? 'Live' : 'Synced every few seconds'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'staff' && styles.tabBtnActive]}
          onPress={() => setTab('staff')}
        >
          <Users size={14} color={tab === 'staff' ? '#fff' : theme.textSecondary} />
          <Text style={[styles.tabText, tab === 'staff' && styles.tabTextActive]}>Staff</Text>
        </TouchableOpacity>
        {role === 'doctor' && (
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'patients' && styles.tabBtnActive]}
            onPress={() => setTab('patients')}
          >
            <UserRound size={14} color={tab === 'patients' ? '#fff' : theme.textSecondary} />
            <Text style={[styles.tabText, tab === 'patients' && styles.tabTextActive]}>Patients</Text>
          </TouchableOpacity>
        )}
      </View>

      {tab === 'staff' ? (
        <View style={styles.chatPane}>
          <View style={styles.threadHeader}>
            <Text style={styles.threadTitle}>{peer.name}</Text>
            <Text style={styles.threadSub}>Internal staff · reception desk</Text>
          </View>
          {loadingStaff ? (
            <ActivityIndicator style={{ marginTop: 24 }} color={theme.primary} />
          ) : (
            <ScrollView
              ref={staffScrollRef}
              style={styles.messagesScroll}
              contentContainerStyle={styles.messagesContent}
              showsVerticalScrollIndicator={false}
            >
              {staffMessages.length === 0 ? (
                <Text style={styles.emptyChat}>Start a conversation with {peer.name}</Text>
              ) : (
                staffMessages.map((m) => (
                  <ChatBubble
                    key={m.id}
                    body={m.body}
                    time={m.createdAt}
                    mine={m.senderId === userId}
                    senderName={m.senderName}
                  />
                ))
              )}
            </ScrollView>
          )}
        </View>
      ) : (
        <View style={styles.splitPane}>
          <View style={styles.threadList}>
            <View style={styles.integrationBanner}>
              <Info size={14} color="#2563eb" />
              <Text style={styles.integrationText}>
                Patient replies will appear here after the patient portal is connected.
              </Text>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {patientThreads.length === 0 ? (
                <Text style={styles.emptyList}>No patient threads yet</Text>
              ) : (
                patientThreads.map((t) => (
                  <TouchableOpacity
                    key={t.patientId}
                    style={[styles.threadItem, activePatientId === t.patientId && styles.threadItemActive]}
                    onPress={() => openPatientThread(t.patientId)}
                  >
                    <View style={styles.threadItemTop}>
                      <Text style={styles.threadName}>{t.patientName}</Text>
                      {t.unreadCount > 0 && (
                        <View style={styles.unreadBadge}>
                          <Text style={styles.unreadBadgeText}>{t.unreadCount}</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.threadPreview} numberOfLines={1}>{t.lastMessage}</Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>

          <View style={styles.chatPane}>
            {activeThread ? (
              <>
                <View style={styles.threadHeader}>
                  <Text style={styles.threadTitle}>{activeThread.patientName}</Text>
                  <Text style={styles.threadSub}>Patient messages · portal integration pending</Text>
                </View>
                <ScrollView
                  ref={patientScrollRef}
                  style={styles.messagesScroll}
                  contentContainerStyle={styles.messagesContent}
                  showsVerticalScrollIndicator={false}
                >
                  {patientMessages.map((m) => (
                    <ChatBubble
                      key={m.id}
                      body={m.body}
                      time={m.createdAt}
                      mine={m.senderRole === 'doctor'}
                      senderName={m.senderRole === 'patient' ? activeThread.patientName : undefined}
                    />
                  ))}
                </ScrollView>
              </>
            ) : (
              <View style={styles.noThread}>
                <UserRound size={36} color={theme.textMuted} />
                <Text style={styles.noThreadText}>Select a patient to view messages</Text>
              </View>
            )}
          </View>
        </View>
      )}

      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          placeholder={tab === 'staff' ? `Message ${peer.name}…` : activeThread ? `Message ${activeThread.patientName}…` : 'Select a patient first…'}
          placeholderTextColor={theme.textMuted}
          value={draft}
          onChangeText={setDraft}
          editable={tab === 'staff' || !!activeThread}
          onSubmitEditing={onSend}
          multiline
        />
        <TouchableOpacity
          style={[styles.sendBtn, (!draft.trim() || (tab === 'patients' && !activeThread)) && styles.sendBtnDisabled]}
          onPress={onSend}
          disabled={!draft.trim() || (tab === 'patients' && !activeThread)}
        >
          <Send size={18} color="#fff" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.pageBg },
  headerRow: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  title: { fontSize: 22, fontWeight: '800', color: theme.text },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  statusText: { fontSize: 11, color: theme.textSecondary },
  tabs: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
  },
  tabBtnActive: { backgroundColor: theme.primary },
  tabText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
  tabTextActive: { color: '#fff' },
  splitPane: { flex: 1, flexDirection: 'row', gap: 12, paddingHorizontal: 16 },
  threadList: {
    width: 220,
    backgroundColor: theme.cardBg,
    borderRadius: theme.cardRadius,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 8,
  },
  integrationBanner: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#eff6ff',
    borderRadius: 10,
    padding: 8,
    marginBottom: 8,
  },
  integrationText: { flex: 1, fontSize: 10, color: '#1d4ed8', lineHeight: 14 },
  threadItem: {
    padding: 10,
    borderRadius: 10,
    marginBottom: 4,
  },
  threadItemActive: { backgroundColor: '#eff6ff' },
  threadItemTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  threadName: { fontSize: 12, fontWeight: '700', color: theme.text },
  threadPreview: { fontSize: 10, color: theme.textSecondary, marginTop: 2 },
  unreadBadge: {
    backgroundColor: theme.primary,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  unreadBadgeText: { fontSize: 9, fontWeight: '700', color: '#fff' },
  emptyList: { fontSize: 12, color: theme.textMuted, textAlign: 'center', padding: 16 },
  chatPane: {
    flex: 1,
    backgroundColor: theme.cardBg,
    borderRadius: theme.cardRadius,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  threadHeader: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  threadTitle: { fontSize: 14, fontWeight: '700', color: theme.text },
  threadSub: { fontSize: 10, color: theme.textMuted, marginTop: 2 },
  messagesScroll: { flex: 1 },
  messagesContent: { padding: 12, gap: 8 },
  emptyChat: { textAlign: 'center', color: theme.textMuted, fontSize: 13, marginTop: 24 },
  bubbleRow: { flexDirection: 'row' },
  bubbleRowMine: { justifyContent: 'flex-end' },
  bubbleRowTheirs: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '78%',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bubbleMine: { backgroundColor: theme.primary, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: '#f1f5f9', borderBottomLeftRadius: 4 },
  senderLabel: { fontSize: 10, fontWeight: '700', color: theme.primary, marginBottom: 2 },
  bubbleText: { fontSize: 13, color: theme.text, lineHeight: 18 },
  bubbleTextMine: { color: '#fff' },
  bubbleTime: { fontSize: 9, color: theme.textMuted, marginTop: 4, alignSelf: 'flex-end' },
  bubbleTimeMine: { color: '#dbeafe' },
  noThread: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  noThreadText: { fontSize: 13, color: theme.textMuted },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#fff',
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: theme.text,
    backgroundColor: '#f8fafc',
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.45 },
});
