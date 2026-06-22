import { StyleSheet, Text, View } from 'react-native';
import { cp } from '@/constants/carepulse-theme';

type Props = {
  compact?: boolean;
};

export default function DiabetesCareHubBrand({ compact = false }: Props) {
  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <Text style={[styles.diabetes, compact && styles.diabetesCompact]}>DIABETES</Text>
      <View style={styles.careHubRow}>
        <View style={[styles.accentLine, styles.accentBlue]} />
        <Text style={[styles.careHub, compact && styles.careHubCompact]}>CARE HUB</Text>
        <View style={[styles.accentLine, styles.accentLight]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 3,
  },
  wrapCompact: { gap: 2 },
  diabetes: {
    fontSize: 15,
    fontWeight: '800',
    color: cp.brandTitle,
    letterSpacing: 1.2,
  },
  diabetesCompact: {
    fontSize: 12,
    letterSpacing: 0.8,
  },
  careHubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 1,
  },
  accentLine: {
    height: 2,
    width: 14,
    borderRadius: 1,
  },
  accentBlue: { backgroundColor: cp.brandLine },
  accentLight: { backgroundColor: cp.brandLineAlt },
  careHub: {
    fontSize: 11,
    fontWeight: '700',
    color: cp.brandSubtitle,
    letterSpacing: 1.4,
  },
  careHubCompact: {
    fontSize: 9,
    letterSpacing: 1,
  },
});
