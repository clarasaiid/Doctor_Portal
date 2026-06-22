import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Search, User, X } from 'lucide-react-native';
import type { Patient } from '@/types/medical';
import { apiFetch } from '@/services/api';
import { PLACEHOLDER_COLOR, PH } from '@/constants/forms';

type Props = {
  value: string;
  patientId: string;
  onSelect: (patient: Patient) => void;
  onClear: () => void;
  placeholder?: string;
};

export function PatientAutocomplete({
  value,
  patientId,
  onSelect,
  onClear,
  placeholder = PH.patientSearch,
}: Props) {
  const [query, setQuery] = useState(value);
  const [suggestions, setSuggestions] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  const fetchSuggestions = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    setLoading(true);
    try {
      const rows = await apiFetch<Patient[]>(
        `/patients/?q=${encodeURIComponent(trimmed)}&limit=15`
      );
      setSuggestions(rows);
    } catch {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleChange = (text: string) => {
    setQuery(text);
    if (patientId) onClear();
    setOpen(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(text), 250);
  };

  const handleSelect = (p: Patient) => {
    setQuery(p.name);
    setSuggestions([]);
    setOpen(false);
    onSelect(p);
  };

  const handleClear = () => {
    setQuery('');
    setSuggestions([]);
    setOpen(false);
    onClear();
  };

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const showDropdown = open && (loading || suggestions.length > 0 || query.trim().length > 0);

  return (
    <View style={styles.wrap}>
      <View style={[styles.inputRow, patientId ? styles.inputRowSelected : null]}>
        <Search size={16} color="#94a3b8" />
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={handleChange}
          onFocus={() => {
            setOpen(true);
            if (query.trim()) fetchSuggestions(query);
          }}
          onBlur={() => setTimeout(() => setOpen(false), 200)}
          placeholder={placeholder}
          placeholderTextColor={PLACEHOLDER_COLOR}
          autoCapitalize="words"
          autoCorrect={false}
        />
        <View style={styles.trailingSlot}>
          {loading ? (
            <ActivityIndicator size="small" color="#2563eb" />
          ) : (
            <Pressable
              onPress={handleClear}
              hitSlop={8}
              style={[styles.clearBtn, query.length === 0 && styles.clearBtnHidden]}
              accessibilityElementsHidden={query.length === 0}
              importantForAccessibility={query.length === 0 ? 'no-hide-descendants' : 'auto'}
            >
              <X size={16} color="#94a3b8" />
            </Pressable>
          )}
        </View>
      </View>

      {patientId ? (
        <View style={styles.selectedBadge}>
          <User size={12} color="#1d4ed8" />
          <Text style={styles.selectedText}>Selected · {patientId}</Text>
        </View>
      ) : null}

      {showDropdown && !patientId ? (
        <View style={styles.dropdown}>
          {loading && suggestions.length === 0 ? (
            <Text style={styles.hint}>Searching…</Text>
          ) : suggestions.length === 0 ? (
            <Text style={styles.hint}>No patients match — register one first.</Text>
          ) : (
            suggestions.map((p) => (
              <Pressable
                key={p.id}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                onPress={() => handleSelect(p)}
              >
                <Text style={styles.rowName}>{p.name}</Text>
                <Text style={styles.rowMeta}>
                  {p.age}y · {p.phone} · {p.id}
                </Text>
              </Pressable>
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 10, zIndex: 20 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fff',
  },
  inputRowSelected: {
    borderColor: '#93c5fd',
    backgroundColor: '#f8fafc',
  },
  input: { flex: 1, fontSize: 14, color: '#0f172a', padding: 0 },
  trailingSlot: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  clearBtn: { padding: 2 },
  clearBtnHidden: { opacity: 0 },
  selectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'flex-start',
    backgroundColor: '#eff6ff',
    borderRadius: 6,
  },
  selectedText: { fontSize: 11, fontWeight: '600', color: '#1d4ed8' },
  dropdown: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    backgroundColor: '#fff',
    maxHeight: 200,
    overflow: 'hidden',
    shadowColor: '#0f172a',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  row: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  rowPressed: { backgroundColor: '#eff6ff' },
  rowName: { fontSize: 13, fontWeight: '600', color: '#0f172a' },
  rowMeta: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
  hint: { fontSize: 12, color: '#94a3b8', padding: 12, textAlign: 'center' },
});
